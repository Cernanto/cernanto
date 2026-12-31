// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { CernantoError, registryBlobPath } from '@cernanto/package-format';

import {
  CONTRACT,
  OFFLINE_SEAMS,
  fakePlane,
  registryOf,
  treeWith,
} from './agent-package.fixture.js';
import { contractOfAgent, contractOfFile, contractOfRegistry, contractTarget } from './contract.js';
// The tables render this machine's time; the proof reads them in utc.
process.env['TZ'] = 'UTC';

test('a file contract describes the public functions and still verifies the package locally', () => {
  const { agentsRoot, file } = treeWith();
  const text = contractOfFile(file, {});
  assert.match(text, /^Greeter   ops\/greeter   task\nGreets whoever asks, by name\./);
  assert.match(text, /call it: cernanto call ops\/greeter greet name=\.\.\./);
  assert.doesNotMatch(text, /compiled by|npm|digest|license|verified live|left-pad/);
  assert.deepEqual(JSON.parse(contractOfFile(file, { output: 'json' })), {
    agentId: 'ops/greeter',
    type: 'task',
    description: 'Greets whoever asks, by name.',
    functions: ['greet'],
    contract: CONTRACT,
  });
  const edited = Buffer.from(readFileSync(file));
  const at = edited.indexOf(Buffer.from('hello ${input.name}'));
  edited.write('hullo ${input.name}', at);
  writeFileSync(join(agentsRoot, 'edited.cern'), edited);
  assert.throws(() => contractOfFile(join(agentsRoot, 'edited.cern'), {}), /corrupt or edited/);
});

test('the contract of a deployed agent shows the calling surface in both formats', async () => {
  const entry = {
    agentId: 'domains/godaddy-check',
    functions: ['check'],
    uses: ['cernanto/auth'],
    verified: { at: '2026-08-20T10:00:00Z' },
    contract: [
      'export interface CheckInput {',
      '    /** The domain to check. */',
      '    domain: string;',
      '}',
      '/** Checks whether the domain is available. */',
      'export declare function check(args: CheckInput): Promise<boolean>;',
      '',
    ].join('\n'),
  };
  const client = fakePlane({
    agentContract: () => Promise.resolve({ ...entry, type: 'service' }),
    entries: () => Promise.resolve([]),
    history: () =>
      Promise.resolve([
        {
          agentId: 'domains/godaddy-check',
          version: 2,
          status: 'active',
          digest: 'sha256:abcd',
          at: '2026-08-20T10:05:00Z',
        },
      ]),
  });
  assert.equal(
    await contractOfAgent(client, 'domains/godaddy-check', {}),
    [
      'Godaddy Check   domains/godaddy-check   service',
      '',
      '',
      'Check',
      '  Checks whether the domain is available.',
      '',
      '  takes',
      '    domain   text   The domain to check.',
      '',
      '  answers  yes or no',
      '',
      '  call it: cernanto call domains/godaddy-check check domain=...',
      '',
    ].join('\n'),
  );
  assert.equal(
    await contractOfAgent(client, 'domains/godaddy-check', { output: 'json' }),
    `${JSON.stringify({ agentId: entry.agentId, type: 'service', functions: ['check'], contract: entry.contract }, null, 2)}\n`,
  );
});

test("the contract lists the functions the agent's entry says the plane serves", async () => {
  const entry = {
    agentId: 'ops/greeter',
    uses: [],
    functions: ['greet'],
    contract: [
      'export declare function greet(input: { name: string }): Promise<string>;',
      'export declare function isName(x: unknown): x is string | Promise<string>;',
      'export declare function part(input: { name: string }): Promise<string>;',
      '',
    ].join('\n'),
  };
  const client = fakePlane({
    agentContract: () => Promise.resolve({ ...entry, type: 'service' }),
    entries: () => Promise.resolve([]),
  });
  const card = await contractOfAgent(client, 'ops/greeter', {});
  assert.match(card, /call it: cernanto call ops\/greeter greet /);
  assert.doesNotMatch(card, /call ops\/greeter (?:isName|part)\b/);
});

test('the contract explains a missing agent and an agent without a recorded contract', async () => {
  const missing = fakePlane({
    agentContract: () =>
      Promise.reject(
        new CernantoError({ kind: 'terminal', message: 'no agent "text/word-count"' }),
      ),
    entries: () => Promise.resolve([]),
  });
  await assert.rejects(
    contractOfAgent(missing, 'text/word-count', {}),
    /nothing is deployed as \"text\/word-count\" \(list what runs with: cernanto ls\)/,
  );
  const bare = fakePlane({
    agentContract: () => Promise.resolve({ agentId: 'ops/old' }),
    entries: () => Promise.resolve([]),
  });
  await assert.rejects(contractOfAgent(bare, 'ops/old', {}), /no recorded contract for "ops\/old"/);
});

test('an installed interface needs only the contract operation, even when its entry lists no callable functions', async () => {
  const plane = fakePlane({
    agentContract: () =>
      Promise.resolve({
        agentId: 'ops/greeter',
        type: 'interface',
        functions: [],
        package: { version: '1.0.0' },
        uses: ['secret'],
        implements: [],
        contract: CONTRACT,
      }),
  });
  const seams = { ...OFFLINE_SEAMS, plane: () => plane };
  const address = { plane: 'https://example.test', namespace: 'desk' };
  const card = await contractTarget('ops/greeter', {}, seams, address);
  assert.match(card, /call it: cernanto call ops\/greeter greet/);
  assert.doesNotMatch(card, /secret|installed|api |used by|implemented by/);
  assert.deepEqual(
    JSON.parse(await contractTarget('ops/greeter', { output: 'json' }, seams, address)),
    { agentId: 'ops/greeter', type: 'interface', functions: ['greet'], contract: CONTRACT },
  );
});

test('deployed contracts include access details but no dependency or deployment data', async () => {
  const plane = fakePlane({
    agentContract: () =>
      Promise.resolve({
        agentId: 'ops/greeter',
        type: 'task',
        functions: ['greet'],
        uses: ['cernanto/auth'],
        links: ['helper'],
        implements: [{ id: 'greeting' }],
        contract: CONTRACT,
      }),
  });
  const address = { plane: 'https://example.test', namespace: 'desk' };
  const text = await contractOfAgent(plane, 'ops/greeter', {}, address);
  assert.match(text, /https:\/\/example.test\/api\/desk\/ops\/greeter/);
  assert.match(text, /https:\/\/example.test\/mcp\/desk\/ops\/greeter/);
  assert.doesNotMatch(text, /cernanto\/auth|helper|implements|compiled by/);
});

test('a registry contract verifies the selected download and prints only its public contract', async () => {
  const registry = registryOf();
  const card = await contractOfRegistry(registry.client, 'ops/greeter', {});
  assert.match(card, /call it: cernanto call ops\/greeter greet/);
  assert.doesNotMatch(card, /download|license|registry|npm|digest/);
  assert.deepEqual(registry.hits, [
    'https://packages.test/index/v1/ops/greeter.json',
    `https://packages.test${registryBlobPath(registry.digest)}`,
  ]);
  const json = JSON.parse(
    await contractOfRegistry(registry.client, 'ops/greeter', { output: 'json' }),
  ) as { contract: string };
  assert.equal(json.contract, CONTRACT);
  await assert.rejects(
    contractOfRegistry(registry.client, 'ops/greeter@^9.0.0', {}),
    /no version of ops\/greeter satisfies/,
  );
  await assert.rejects(
    contractOfRegistry(registry.client, 'ops/nothing', {}),
    /no package "ops\/nothing"/,
  );
  await assert.rejects(
    contractOfRegistry(registry.client, 'not a ref', {}),
    /not a package reference/,
  );
});

test("the contract resolves one argument in the deploy's order: the plane, then the tree's package, then the registry; a version is the registry's", async () => {
  const { agentsRoot, file } = treeWith();
  const notDeployed = fakePlane({
    agentContract: () =>
      Promise.reject(new CernantoError({ kind: 'terminal', message: 'no agent "ops/greeter"' })),
    entries: () => Promise.resolve([]),
  });
  const registry = registryOf({ latest: '0.1.0' });
  const seams = {
    plane: () => notDeployed,
    registry: () => registry.client,
    agentsRoot: () => agentsRoot,
  };
  // The same contract is available through each route.
  const inTree = await contractTarget('ops/greeter', {}, seams);
  assert.match(inTree, /Greeter   ops\/greeter   task/);
  assert.deepEqual(registry.hits, []);
  // The file itself, by its path.
  const byPath = await contractTarget(file, {}, seams);
  assert.equal(byPath, inTree);
  // A version always means the registry, whatever the tree holds.
  const pinned = await contractTarget('ops/greeter@0.1.0', {}, seams);
  assert.equal(pinned, inTree);
  assert.ok(registry.hits.length > 0);
  // Neither deployed nor in the tree: the registry's latest.
  const elsewhere = {
    ...seams,
    agentsRoot: () => mkdtempSync(join(tmpdir(), 'cli-contract-empty-')),
  };
  const fromRegistry = await contractTarget('ops/greeter', {}, elsewhere);
  assert.equal(fromRegistry, inTree);
  // Nowhere: one refusal naming the three places.
  const nowhere = fakePlane({
    agentContract: () =>
      Promise.reject(new CernantoError({ kind: 'terminal', message: 'no agent "ops/nothing"' })),
    entries: () => Promise.resolve([]),
  });
  await assert.rejects(
    contractTarget('ops/nothing', {}, { ...elsewhere, plane: () => nowhere }),
    /nothing is deployed as "ops\/nothing", no package of it is in the tree, and the registry has no package by that name/,
  );
  // A plane that runs the agent answers first, and its failure of any
  // other kind is its own.
  const broken = fakePlane({
    agentContract: () =>
      Promise.reject(new CernantoError({ kind: 'retryable', message: 'the plane is rolling' })),
    entries: () => Promise.resolve([]),
  });
  await assert.rejects(
    contractTarget('ops/greeter', {}, { ...seams, plane: () => broken }),
    /the plane is rolling/,
  );
});
