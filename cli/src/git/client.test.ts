// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';

import { GitClient } from './client.js';

// An act of git answers as a stream of its call, read as the plane
// writes it: the call's acceptance, its records, and its answer last.
// The git agent stores no traces unless they are set, so the plane says
// so on the stream before the answer, and that word is no answer.

/** The events the next stream answers, each written as JSON. */
let events: unknown[] = [];
let sends = 0;
let refuse = false;

const server = createServer((_request, response) => {
  sends += 1;
  if (refuse) {
    refuse = false;
    response.writeHead(503, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: { kind: 'retryable', message: 'no copy ready' } }));
    return;
  }
  response.writeHead(200, { 'content-type': 'text/event-stream' });
  response.write(': stream open\n\n');
  for (const event of events) response.write(`data: ${JSON.stringify(event)}\n\n`);
  response.end();
});

after(() => {
  server.closeAllConnections();
  server.close();
});

async function client(): Promise<GitClient> {
  if (!server.listening) {
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
  }
  const { port } = server.address() as AddressInfo;
  return new GitClient({ baseUrl: `http://127.0.0.1:${String(port)}`, token: undefined }, 'team');
}

test('an act told that the traces are off ends with its answer, which follows that word', async () => {
  const callId = 'cernanto_git:20001:c-1';
  const pulled = { status: { namespace: 'team', level: true } };
  events = [{ accepted: { callId } }, { traces: 'off' }, { result: pulled }];
  const accepted: string[] = [];
  const answered = await (
    await client()
  ).pull(
    {},
    {
      onAccepted: (id) => {
        accepted.push(id);
      },
    },
  );
  assert.deepEqual(answered, pulled);
  assert.deepEqual(accepted, [callId]);
});

test("an act's stream that ends after that word and before the answer is a failure that names the call", async () => {
  const callId = 'cernanto_git:20001:c-2';
  events = [{ accepted: { callId } }, { traces: 'off' }];
  await assert.rejects((await client()).pull({}), (error: unknown) => {
    const failure = error as { kind?: string; message?: string };
    assert.equal(failure.kind, 'terminal');
    assert.match(
      failure.message ?? '',
      /Check the result of call cernanto_git:20001:c-2 before retrying/,
    );
    return true;
  });
});

test('a dropped stream before acceptance does not submit the git operation twice', async () => {
  events = [];
  const before = sends;
  await assert.rejects(
    (await client()).pull({}),
    /before the plane confirmed it accepted the request\. The outcome is unknown/,
  );
  assert.equal(sends - before, 1);
});

test('a Git refusal before dispatch permits exactly one new submission', async () => {
  const before = sends;
  refuse = true;
  events = [{ assigned: { callId: 'cernanto/git:c-a' } }, { result: { done: true } }];
  assert.deepEqual(await (await client()).pull({}), { done: true });
  assert.equal(sends - before, 2);
});

test('a broken stream after assignment but before acceptance names the call and never retries', async () => {
  const before = sends;
  events = [{ assigned: { callId: 'cernanto/git:c-early' } }];
  await assert.rejects((await client()).pull({}), {
    kind: 'terminal',
    message: /cernanto\/git:c-early/,
  });
  assert.equal(sends - before, 1);
});
