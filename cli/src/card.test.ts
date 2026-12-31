// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { cardOnPlane, workspaceRootOf } from './card.js';
import type { CardPlane } from './card.js';

// The card's facts are gathered once for every road that prints a
// card: what the plane is asked and when, and where a file's workspace
// is looked for. The rendering is the card view's own proof.

const CONTRACT = 'export declare function greet(input: { name: string }): Promise<string>;\n';

test('a card off the plane asks for a description only for what is missing, and reads the relations off the plane', async () => {
  const asked: string[] = [];
  const entry = {
    agentId: 'ops/greeter',
    digest: 'sha256:g',
    functions: ['greet'],
    uses: [],
    contract: CONTRACT,
    compiled: { doctrine: '42.7.0', assistant: { name: 'cernanto/assistant/codex' } },
  };
  const plane: CardPlane = {
    entries: () =>
      Promise.resolve([
        entry,
        { agentId: 'ops/kiosk', digest: 'sha256:k', functions: ['serve'], uses: ['ops/greeter'] },
        {
          agentId: 'ops/greeter-tester-bld7-r1',
          digest: 'sha256:t',
          functions: [],
          uses: ['ops/greeter'],
        },
      ]),
    agentContract: (agentId) => {
      asked.push(agentId);
      return Promise.resolve({ agent: entry, contract: CONTRACT });
    },
    history: () => Promise.resolve([{ at: '2026-08-20T10:05:00Z', status: 'active' }]),
  };
  // The entry carries its contract: nothing is asked. The plane says
  // who uses the agent, its own tester left out; the history says when
  // the running version started.
  const known = await cardOnPlane(plane, 'ops/greeter', { known: { entry } });
  assert.deepEqual(asked, []);
  assert.deepEqual(known?.usedBy, ['ops/kiosk']);
  assert.deepEqual(known.functions, ['greet']);
  assert.equal(known.deployedAt, '2026-08-20T10:05:00Z');
  assert.equal(known.compiled?.doctrine, '42.7.0');
  // After a deploy the history is left unread, the deploy being the
  // start, and the compiled-by line stays the contract verb's; the
  // relations are the card's on every road.
  const after = await cardOnPlane(plane, 'ops/greeter', { known: { entry }, afterDeploy: true });
  assert.equal(after?.deployedAt, undefined);
  assert.equal(after?.compiled, undefined);
  assert.deepEqual(after?.usedBy, ['ops/kiosk']);
  // No entry known: the plane describes the agent.
  const described = await cardOnPlane(plane, 'ops/greeter');
  assert.deepEqual(asked, ['ops/greeter']);
  assert.equal(described?.contract, CONTRACT);
  // A webhook consumer with its contract in hand asks nothing either.
  const consumer = { ...entry, uses: ['cernanto/webhook'] };
  await cardOnPlane(plane, 'ops/greeter', { known: { entry: consumer } });
  assert.deepEqual(asked, ['ops/greeter']);
  // A contract nobody can say is no card; a plane that cannot answer
  // the plane leaves the relations off rather than failing.
  const bare = { agentId: 'ops/greeter', digest: 'sha256:g', functions: ['greet'], uses: [] };
  const silent: CardPlane = { entries: () => Promise.reject(new Error('no')) };
  assert.equal(await cardOnPlane(silent, 'ops/greeter', { known: { entry: bare } }), undefined);
  const unlisted = await cardOnPlane(silent, 'ops/greeter', { known: { entry } });
  assert.equal(unlisted?.contract, CONTRACT);
  assert.equal(unlisted.usedBy, undefined);
});

test('a card off the plane says the two addresses the agent answers at, where the plane is named, and none for an interface', async () => {
  const entry = {
    agentId: 'ops/greeter',
    digest: 'sha256:g',
    functions: ['greet'],
    uses: [],
    contract: CONTRACT,
  };
  const plane: CardPlane = { entries: () => Promise.resolve([entry]) };
  const address = { plane: 'http://127.0.0.1:7434', namespace: 'staging' };
  const card = await cardOnPlane(plane, 'ops/greeter', { known: { entry }, address });
  assert.deepEqual(card?.addresses, {
    api: 'http://127.0.0.1:7434/api/staging/ops/greeter',
    mcp: 'http://127.0.0.1:7434/mcp/staging/ops/greeter',
  });
  // An agent of the platform stands in the platform's namespace, whatever
  // namespace the command acts in.
  const platform = { ...entry, agentId: 'cernanto/config' };
  const ofPlatform = await cardOnPlane(plane, 'cernanto/config', {
    known: { entry: platform },
    address,
  });
  assert.equal(ofPlatform?.addresses?.mcp, 'http://127.0.0.1:7434/mcp/cernanto/config');
  // Nothing reaches an interface by an address: an implementor serves it.
  const contractAlone = { ...entry, type: 'interface' as const };
  const ofInterface = await cardOnPlane(plane, 'ops/greeter', {
    known: { entry: contractAlone },
    address,
  });
  assert.equal(ofInterface?.addresses, undefined);
  for (const form of ['test', 'tester', 'standalone'] as const) {
    const internal = await cardOnPlane(plane, 'ops/greeter', {
      known: { entry: { ...entry, form } },
      address,
    });
    assert.equal(internal?.addresses, undefined);
  }
  // With no plane named the card says none, as before.
  assert.equal(
    (await cardOnPlane(plane, 'ops/greeter', { known: { entry } }))?.addresses,
    undefined,
  );
});

test("a file's workspace is the nearest marker above it; none outside a workspace", () => {
  const root = mkdtempSync(join(tmpdir(), 'card-root-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  const file = join(root, 'ops', '.cern', 'greeter.cern');
  writeFileSync(file, '');
  assert.equal(workspaceRootOf(file), undefined);
  writeFileSync(join(root, 'cernanto.json'), '{}\n');
  assert.equal(workspaceRootOf(file), root);
});
