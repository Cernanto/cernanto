// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { composePackageManifest, writeCernPackage } from '@cernanto/package-format';

import {
  CODE,
  CONTRACT,
  fakePlane,
  OFFLINE_SEAMS,
  registryOf,
  treeWith,
} from './agent-package.fixture.js';
import { mapTarget } from './map.js';

test('the map shows callers and interface providers without requiring a callable contract', async () => {
  const node = {
    namespace: 'desk',
    agentId: 'email/client',
    type: 'interface',
    digest: 'interface',
    uses: [],
    links: [],
    usedBy: ['text/chaser'],
    implements: [],
    implementedBy: ['email/gmail'],
    composedInto: [],
  };
  const queries: unknown[] = [];
  const graph = { agent: node.agentId, namespace: 'desk', prefixes: [], agents: [node], edges: [] };
  const plane = fakePlane({
    agentMap: (selection: unknown) => {
      queries.push(selection);
      return Promise.resolve(graph);
    },
  });
  const seams = { ...OFFLINE_SEAMS, plane: () => plane };
  const map = await mapTarget(['email/client'], {}, seams);
  assert.match(map, /implemented by\s+email\/gmail/);
  assert.match(map, /used by\s+text\/chaser/);
  assert.doesNotMatch(map, /call it/);
  assert.deepEqual(JSON.parse(await mapTarget(['email/client'], { output: 'json' }, seams)), graph);
  assert.deepEqual(queries, [
    { agent: 'email/client', prefixes: [] },
    { agent: 'email/client', prefixes: [] },
  ]);
});

test('bare and repeated prefix maps print every returned agent, with no client discovery', async () => {
  const queries: unknown[] = [];
  const plane = fakePlane({
    agentMap: (selection: { prefixes: string[] }) => {
      queries.push(selection);
      return Promise.resolve({
        namespace: 'desk',
        prefixes: selection.prefixes,
        agents: ['a/one', 'b/two'].map((agentId) => ({
          agentId,
          type: 'task',
          uses: ['lib'],
          usedBy: [],
          links: [],
          implements: [],
          implementedBy: [],
          composedInto: [],
        })),
        edges: [],
      });
    },
  });
  const seams = { ...OFFLINE_SEAMS, plane: () => plane };
  for (const prefixes of [[], ['a', 'b', 'a']]) {
    const text = await mapTarget(
      prefixes.map((prefix) => prefix + '/'),
      {},
      seams,
    );
    assert.match(text, /2 agents/);
    assert.ok(text.includes('a/one') && text.includes('b/two'));
  }
  await assert.rejects(mapTarget(['a/one', 'a/'], {}, seams), /Choose one agent/);
  await assert.rejects(mapTarget(['/'], {}, seams), /Give a prefix/);
  assert.deepEqual(queries, [{ prefixes: [] }, { prefixes: ['a', 'b'] }]);
});

test('a local map reads the agent’s grants and the reverse links from nearby packages', async () => {
  const { agentsRoot, file } = treeWith();
  writeFileSync(join(agentsRoot, 'cernanto.json'), '{}\n');
  const source = '# Caller\n\nUses: ops/greeter\n\nGreet.\n';
  const caller = join(agentsRoot, 'ops', '.cern', 'caller.cern');
  writeFileSync(join(agentsRoot, 'ops', 'caller.cern.md'), source);
  writeFileSync(
    caller,
    writeCernPackage({
      manifest: composePackageManifest({
        name: 'ops/caller',
        version: '0.0.0',
        type: 'task',
        source,
        contract: CONTRACT,
        functions: ['greet'],
        uses: { 'ops/greeter': {} },
        provenance: {},
      }),
      source,
      contract: CONTRACT,
      code: { 'index.ts': CODE },
      tests: {},
    }),
  );
  const greeter = await mapTarget([file], {}, OFFLINE_SEAMS);
  assert.match(greeter, /^used by\s+ops\/caller$/m);
  assert.match(greeter, /^uses\s+npm:left-pad$/m);
  assert.match(await mapTarget([caller], {}, OFFLINE_SEAMS), /^uses\s+ops\/greeter$/m);
  const registry = registryOf();
  assert.match(
    await mapTarget(
      ['ops/greeter@0.0.0'],
      {},
      { ...OFFLINE_SEAMS, registry: () => registry.client },
    ),
    /npm:left-pad/,
  );
});
