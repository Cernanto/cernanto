// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import type { ServerResponse } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { CernantoError } from '@cernanto/package-format';

import { saveContext } from './context.js';
import { homeEnvironment } from './programs.js';
import {
  accepted,
  gatewayClients,
  planeFetch,
  unreachable,
  unread,
  unwrap,
  whenLoopbackDown,
} from './gateway-client.js';
import type { Plane } from './gateway-client.js';
import * as gateway from './gateway/sdk.gen.js';
import { ServerClient } from './server-client.js';

// The words for a local plane that did not answer: "not running" only
// when nothing listens on the port; any other failure names its cause,
// so a connection the gateway reset mid-request is told from a parked
// plane.

const local = { baseUrl: 'http://127.0.0.1:7434' } as unknown as Parameters<typeof unreachable>[0];

function fetchFailed(code: string, message: string): Error {
  return Object.assign(new TypeError('fetch failed'), {
    cause: Object.assign(new Error(message), { code }),
  });
}

test('a refused connection to the local plane says the plane is not running', () => {
  const words = unreachable(
    local,
    fetchFailed('ECONNREFUSED', 'connect ECONNREFUSED 127.0.0.1:7434'),
  ).message;
  assert.equal(words, 'the local plane is not running; start it with: cernanto dev');
});

test('any other failure of the local plane carries its cause', () => {
  const words = unreachable(local, fetchFailed('ECONNRESET', 'socket hang up')).message;
  assert.match(words, /^the local plane did not answer: socket hang up/);
  assert.doesNotMatch(words, /is not running/);
});

/** The error a refusal of the plane becomes. */
function refusalOf(status: number, body: unknown): CernantoError {
  try {
    unwrap({ response: new Response('', { status }), error: body }, '/v1/packages/land');
  } catch (error) {
    assert.ok(error instanceof CernantoError);
    return error;
  }
  throw new Error('the refusal was accepted');
}

test("a refusal keeps the plane's own kind, so a caller that retries reads the plane's word", () => {
  const rolling = refusalOf(503, { error: { kind: 'retryable', message: 'the store is rolling' } });
  assert.equal(rolling.kind, 'retryable');
  assert.equal(rolling.message, 'the store is rolling');
  assert.equal(
    refusalOf(503, { error: { kind: 'target-unavailable', message: 'not deployed yet' } }).kind,
    'target-unavailable',
  );
  // A kind the platform does not know, and an answer with none, are terminal.
  assert.equal(refusalOf(400, { error: { kind: 'odd', message: 'no' } }).kind, 'terminal');
  assert.equal(refusalOf(404, {}).kind, 'terminal');
  assert.equal(refusalOf(404, {}).message, 'the plane answered 404 for /v1/packages/land');
});

test("a front's answer in the plane's place is no refusal of the plane's: a 5xx that carries no word of the plane's is the plane being away", () => {
  // A proxy's timeout: the plane may have carried the request out, so
  // whoever asked must not read it as the plane having said no.
  for (const status of [502, 503, 504]) {
    const away = refusalOf(status, {});
    assert.equal(away.kind, 'target-unavailable', String(status));
    assert.equal(away.message, `the plane answered ${String(status)} for /v1/packages/land`);
    // A body that is not the plane's envelope, a proxy's page parsed as an object among them.
    assert.equal(refusalOf(status, { message: 'Gateway Timeout' }).kind, 'target-unavailable');
  }
  // The plane's own word stands under any status, a refusal for good among them.
  assert.equal(
    refusalOf(500, { error: { kind: 'terminal', message: 'the record is not JSON' } }).kind,
    'terminal',
  );
});

/** A loopback port nothing listens on: taken from the kernel and given
 * back, so a connection to it is refused at once. */
async function closedPort(): Promise<number> {
  const probe = createTcpServer();
  await new Promise<void>((resolve) => {
    probe.listen(0, '127.0.0.1', resolve);
  });
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((resolve) => {
    probe.close(() => {
      resolve();
    });
  });
  return port;
}

test('the request that started the local plane goes again with the token the start saved', async () => {
  // The first try is refused: nothing listens on the port yet.
  const port = await closedPort();
  // The contexts of this test live under a home of its own.
  Object.assign(process.env, homeEnvironment(mkdtempSync(join(tmpdir(), 'gateway-client-home-'))));
  const baseUrl = `http://127.0.0.1:${String(port)}`;
  const bearers: (string | undefined)[] = [];
  const server = createServer((request, response) => {
    bearers.push(request.headers.authorization);
    response.end('ok');
  });
  whenLoopbackDown(async () => {
    // The start brings the plane up and saves its context, as `cernanto dev` does.
    await new Promise<void>((resolve) => {
      server.listen(port, '127.0.0.1', resolve);
    });
    saveContext('local', { server: baseUrl, token: 'minted-at-start' });
    return true;
  });
  try {
    const plane: Plane = { baseUrl, token: undefined };
    const answer = await planeFetch(plane, `${baseUrl}/healthz`);
    assert.equal(answer.status, 200);
    assert.deepEqual(bearers, ['Bearer minted-at-start']);
    // The requests after it carry the same token.
    assert.equal(plane.token, 'minted-at-start');
    await planeFetch(plane, `${baseUrl}/v1/status`);
    assert.deepEqual(bearers, ['Bearer minted-at-start', 'Bearer minted-at-start']);
  } finally {
    whenLoopbackDown(undefined);
    server.close();
  }
});

/** A plane that is parked on a port of its own: nothing listens there
 * until `comesUp` is called, and from then on every request is answered. */
async function parkedPlane(): Promise<{
  baseUrl: string;
  comesUp: () => Promise<void>;
  asked: string[];
  close: () => void;
}> {
  const port = await closedPort();
  // The contexts of these tests live under a home of their own.
  Object.assign(process.env, homeEnvironment(mkdtempSync(join(tmpdir(), 'gateway-client-home-'))));
  const asked: string[] = [];
  const server = createServer((request, response) => {
    asked.push(request.url ?? '');
    response.setHeader('content-type', 'application/json');
    response.end('{}');
  });
  // A start that ends after its test did opens no port that holds the run.
  server.unref();
  return {
    baseUrl: `http://127.0.0.1:${String(port)}`,
    comesUp: () =>
      new Promise<void>((resolve) => {
        server.listen(port, '127.0.0.1', resolve);
      }),
    asked,
    close: () => {
      server.close();
    },
  };
}

test('requests refused together wait for the one start of the local plane, and each goes again', async () => {
  const parked = await parkedPlane();
  let starts = 0;
  whenLoopbackDown(async () => {
    starts += 1;
    // A start takes far longer than a refused connection does to come back.
    await new Promise((resolve) => setTimeout(resolve, 200));
    await parked.comesUp();
    return true;
  });
  try {
    const plane: Plane = { baseUrl: parked.baseUrl, token: undefined };
    const answers = await Promise.all(
      ['/a', '/b', '/c'].map((path) => planeFetch(plane, `${parked.baseUrl}${path}`)),
    );
    assert.deepEqual(
      answers.map((answer) => answer.status),
      [200, 200, 200],
    );
    assert.deepEqual([...parked.asked].sort(), ['/a', '/b', '/c']);
    assert.equal(starts, 1);
  } finally {
    whenLoopbackDown(undefined);
    parked.close();
  }
});

// Under a time limit: a start that waited for itself would wait for good.
test(
  'what the start itself asks of the plane is refused at once: a start never waits for its own end',
  { timeout: 10_000 },
  async () => {
    const parked = await parkedPlane();
    let starts = 0;
    let within = '';
    whenLoopbackDown(async () => {
      starts += 1;
      // The wait for the platform's agents reads the plane while it comes up.
      const reading = gatewayClients({ baseUrl: parked.baseUrl, token: undefined });
      within = await planeFetch(reading.plane, `${parked.baseUrl}/v1/agents`).then(
        () => 'answered',
        (error: unknown) => (error instanceof Error ? error.message : String(error)),
      );
      const read = await gateway.agents({ client: reading.client });
      assert.equal(accepted(read), false);
      await parked.comesUp();
      return true;
    });
    try {
      const plane: Plane = { baseUrl: parked.baseUrl, token: undefined };
      const answer = await planeFetch(plane, `${parked.baseUrl}/healthz`);
      assert.equal(answer.status, 200);
      assert.equal(within, 'the local plane is not running; start it with: cernanto dev');
      assert.equal(starts, 1);
    } finally {
      whenLoopbackDown(undefined);
      parked.close();
    }
  },
);

test('a start that failed is tried once, and every request that waited for it says the plane is not running', async () => {
  const parked = await parkedPlane();
  let starts = 0;
  whenLoopbackDown(async () => {
    starts += 1;
    await new Promise((resolve) => setTimeout(resolve, 50));
    throw new Error('the release is not complete');
  });
  try {
    const plane: Plane = { baseUrl: parked.baseUrl, token: undefined };
    const read = (): Promise<Response> => planeFetch(plane, `${parked.baseUrl}/healthz`);
    await Promise.all([
      assert.rejects(read(), /the local plane is not running/),
      assert.rejects(read(), /the local plane is not running/),
    ]);
    // Nor does a later request start it again.
    await assert.rejects(read(), /the local plane is not running/);
    assert.equal(starts, 1);
  } finally {
    whenLoopbackDown(undefined);
  }
});

test('the clients of a command that needs no plane ask one that runs and start none', async () => {
  const parked = await parkedPlane();
  let starts = 0;
  whenLoopbackDown(() => {
    starts += 1;
    return Promise.resolve(false);
  });
  try {
    const plane: Plane = { baseUrl: parked.baseUrl, token: undefined };
    const gateways = gatewayClients(plane, { startsPlane: false });
    for (const client of [gateways.client, gateways.longHaul, gateways.within(5000)]) {
      const refused = await gateway.healthz({ client });
      assert.throws(() => unwrap(refused, '/healthz'), /the local plane is not running/);
    }
    assert.equal(starts, 0);
    await parked.comesUp();
    assert.equal(accepted(await gateway.healthz({ client: gateways.client })), true);
  } finally {
    whenLoopbackDown(undefined);
    parked.close();
  }
});

test('a time limit runs from each issue: the request that started the local plane has the whole of it', async () => {
  const port = await closedPort();
  Object.assign(process.env, homeEnvironment(mkdtempSync(join(tmpdir(), 'gateway-client-home-'))));
  const baseUrl = `http://127.0.0.1:${String(port)}`;
  const server = createServer((_request, response) => {
    response.setHeader('content-type', 'application/json');
    response.end('{}');
  });
  whenLoopbackDown(async () => {
    // The start takes longer than the request's own limit.
    await new Promise((resolve) => setTimeout(resolve, 400));
    await new Promise<void>((resolve) => {
      server.listen(port, '127.0.0.1', resolve);
    });
    return true;
  });
  try {
    const gateways = gatewayClients({ baseUrl, token: undefined });
    const health = await gateway.healthz({ client: gateways.within(200) });
    assert.equal(accepted(health), true);
  } finally {
    whenLoopbackDown(undefined);
    server.close();
  }
});

test('a request held past its time limit ends in words', async () => {
  const silent = createServer(() => {
    // The plane takes the request and answers nothing.
  });
  await new Promise<void>((resolve) => {
    silent.listen(0, '127.0.0.1', resolve);
  });
  try {
    const { port } = silent.address() as AddressInfo;
    const gateways = gatewayClients({
      baseUrl: `http://127.0.0.1:${String(port)}`,
      token: undefined,
    });
    const held = await gateway.healthz({ client: gateways.within(150) });
    assert.equal(accepted(held), false);
    assert.throws(() => unwrap(held, '/healthz'), /the local plane did not answer: timed out/);
  } finally {
    silent.closeAllConnections();
    silent.close();
  }
});

/** A plane on a loopback port answering every request the way given,
 * until closed. */
async function planeAnswering(
  answer: (response: ServerResponse) => void,
): Promise<{ baseUrl: string; close: () => void }> {
  const server = createServer((_request, response) => {
    answer(response);
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${String(port)}`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

/** What reading a result as an accepted answer throws. */
function refusedRead(result: Parameters<typeof unwrap>[0], path: string): CernantoError {
  try {
    unwrap(result, path);
  } catch (error) {
    assert.ok(error instanceof CernantoError, String(error));
    return error;
  }
  throw new Error('the answer was read');
}

test('an answer the plane gave that cannot be read is a failure in words, never an empty answer: a body that is not what the route answers', async () => {
  const plane = await planeAnswering((response) => {
    response.setHeader('content-type', 'application/json');
    response.end('{"asks": [');
  });
  try {
    const gateways = gatewayClients({ baseUrl: plane.baseUrl, token: undefined });
    const result = await gateway.authList({ client: gateways.client });
    assert.equal(result.response?.status, 200, 'the plane said ok');
    assert.equal(result.data, undefined);
    assert.equal(accepted(result), false);
    const failure = refusedRead(result, '/v1/auth/accounts');
    assert.equal(failure.kind, 'retryable', 'the same request may go again');
    assert.match(
      failure.message,
      /^the plane's answer for \/v1\/auth\/accounts could not be read: /,
    );
    assert.deepEqual(unread(result, '/v1/auth/accounts')?.message, failure.message);
  } finally {
    plane.close();
  }
});

test('an answer cut on the way is the same failure, for a document and for the bytes of a package', async () => {
  const plane = await planeAnswering((response) => {
    // The plane says ok and promises more than it sends.
    response.writeHead(200, { 'content-type': 'application/json', 'content-length': '4096' });
    response.write('{"assistant": ');
    setTimeout(() => {
      response.destroy();
    }, 50);
  });
  try {
    const gateways = gatewayClients({ baseUrl: plane.baseUrl, token: undefined });
    const view = await gateway.assistantView({ client: gateways.client });
    assert.equal(view.response?.ok, true);
    assert.equal(accepted(view), false);
    assert.equal(refusedRead(view, '/v1/assistant').kind, 'retryable');
    const bytes = await gateway.packageGet({
      client: gateways.client,
      path: { digest: 'sha256:0' },
      parseAs: 'arrayBuffer',
    });
    assert.equal(bytes.response?.ok, true);
    assert.equal(accepted(bytes), false);
    assert.match(
      unread(bytes, '/v1/packages/sha256:0')?.message ?? '',
      /^the plane's answer for \/v1\/packages\/sha256:0 could not be read/,
    );
  } finally {
    plane.close();
  }
});

test("the plane's client fails in the same words where a command needs the answer: a document, a package's bytes, a put", async () => {
  const plane = await planeAnswering((response) => {
    response.setHeader('content-type', 'application/json');
    response.end('{"cut": ');
  });
  try {
    const client = new ServerClient({ baseUrl: plane.baseUrl, token: undefined });
    const unreadAnswer = (path: string): RegExp =>
      new RegExp(`the plane's answer for ${path.replaceAll('/', '\\/')} could not be read`);
    await assert.rejects(client.agents(), unreadAnswer('/v1/agents'));
    await assert.rejects(
      client.packagePut('sha256:0', Buffer.from('bytes')),
      unreadAnswer('/v1/packages/sha256%3A0'),
    );
    const cut = await planeAnswering((response) => {
      response.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': '4096',
      });
      response.write('half');
      setTimeout(() => {
        response.destroy();
      }, 50);
    });
    try {
      const reader = new ServerClient({ baseUrl: cut.baseUrl, token: undefined });
      await assert.rejects(reader.packageGet('sha256:0'), (error: unknown) => {
        assert.ok(error instanceof CernantoError, String(error));
        assert.equal(error.kind, 'retryable');
        assert.match(error.message, unreadAnswer('/v1/packages/sha256%3A0'));
        return true;
      });
    } finally {
      cut.close();
    }
  } finally {
    plane.close();
  }
});

test('a read answer and a refusal are no unread answer', () => {
  assert.equal(
    unread({ response: new Response('{}', { status: 200 }), data: {} }, '/x'),
    undefined,
  );
  assert.equal(
    unread({ response: new Response('', { status: 404 }), error: { error: {} } }, '/x'),
    undefined,
  );
  assert.equal(unread({ error: new Error('fetch failed') }, '/x'), undefined);
  assert.equal(accepted({ response: new Response('{}', { status: 200 }), data: {} }), true);
});

test('a read whose connection the plane closed before it answered goes again; a request that changes the plane does not', async () => {
  // A plane whose gateway copy is leaving: the first connections are
  // dropped once the request is in, as a listener that closes drops
  // what it had not answered; the ones after are served.
  const serve = async (
    drops: (method: string, dropped: number) => boolean,
  ): Promise<{ baseUrl: string; seen: string[]; close: () => void }> => {
    const seen: string[] = [];
    let dropped = 0;
    const server = createTcpServer((socket) => {
      socket.once('data', (bytes) => {
        const method = bytes.toString('utf8').split(' ')[0] ?? '';
        seen.push(method);
        if (drops(method, dropped)) {
          dropped += 1;
          socket.destroy();
          return;
        }
        socket.end(
          'HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: 13\r\nconnection: close\r\n\r\n{"agents":[]}',
        );
      });
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address() as AddressInfo;
    return {
      baseUrl: `http://127.0.0.1:${String(port)}`,
      seen,
      close: () => {
        server.close();
      },
    };
  };
  // Dropped twice, answered the third time: the read arrives.
  const leaving = await serve((_method, dropped) => dropped < 2);
  try {
    const answer = await planeFetch(
      { baseUrl: leaving.baseUrl, token: undefined },
      `${leaving.baseUrl}/v1/ls`,
    );
    assert.equal(answer.status, 200);
    assert.deepEqual(leaving.seen, ['GET', 'GET', 'GET']);
  } finally {
    leaving.close();
  }
  // A plane that keeps closing is said in the same words as before,
  // after the read went again its few times.
  const gone = await serve(() => true);
  try {
    await assert.rejects(
      planeFetch({ baseUrl: gone.baseUrl, token: undefined }, `${gone.baseUrl}/v1/ls`),
      (error: unknown) => {
        assert.ok(error instanceof CernantoError, String(error));
        assert.equal(error.kind, 'retryable');
        assert.match(error.message, /^the local plane did not answer: /);
        return true;
      },
    );
    assert.equal(gone.seen.length, 4, 'the first try and three more');
  } finally {
    gone.close();
  }
  // A put is sent once: the plane may have taken it.
  const once = await serve((method) => method === 'PUT');
  try {
    const client = new ServerClient({ baseUrl: once.baseUrl, token: undefined });
    await assert.rejects(client.packagePut('sha256:0', Buffer.from('bytes')));
    assert.deepEqual(
      once.seen.filter((method) => method === 'PUT'),
      ['PUT'],
      'the put went once',
    );
  } finally {
    once.close();
  }
});
