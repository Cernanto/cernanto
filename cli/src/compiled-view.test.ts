// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { compiledByText, readCompiledBy } from './compiled-view.js';

test('the reader takes the known fields by name, from a provenance or an entry alike', () => {
  // provenance.json spells the doctrine as doctrineVersion; the
  // manifest and the entry spell it doctrine. Both read the same.
  assert.deepEqual(
    readCompiledBy({
      sourceHash: 'abc',
      doctrineVersion: '31.0.0',
      cernanto: '0.4.0',
      assistant: {
        name: 'cernanto/assistant/claude-code',
        cli: '2.1.250',
        model: 'claude-opus-5',
        effort: 'medium',
        transcript: 'stays behind',
      },
      costUsd: 1.5,
    }),
    {
      assistant: {
        name: 'cernanto/assistant/claude-code',
        cli: '2.1.250',
        model: 'claude-opus-5',
        effort: 'medium',
      },
      cernanto: '0.4.0',
      doctrine: '31.0.0',
    },
  );
  assert.deepEqual(
    readCompiledBy({ doctrine: '31.0.0', assistant: { name: 'cernanto/assistant/codex' } }),
    {
      assistant: { name: 'cernanto/assistant/codex' },
      doctrine: '31.0.0',
    },
  );
  // The lineage of an amended compile reads with it; a depth that is not
  // a whole number is not a depth.
  assert.deepEqual(
    readCompiledBy({
      doctrine: '34.0.0',
      assistant: { name: 'cernanto/assistant/claude-code' },
      amendedFrom: 'sha256:0123456789abcdef',
      amendDepth: 2,
    }),
    {
      assistant: { name: 'cernanto/assistant/claude-code' },
      doctrine: '34.0.0',
      amendedFrom: 'sha256:0123456789abcdef',
      amendDepth: 2,
    },
  );
  assert.deepEqual(readCompiledBy({ doctrine: '34.0.0', amendDepth: 1.5 }), { doctrine: '34.0.0' });
  // A coding assistant without a name is not a coding assistant; nothing recorded is nothing.
  assert.equal(readCompiledBy({ assistant: { model: 'claude-opus-5' } }), undefined);
  assert.equal(readCompiledBy({ sourceHash: 'abc' }), undefined);
  assert.equal(readCompiledBy(undefined), undefined);
  assert.equal(readCompiledBy('words'), undefined);
});

test('the line reads what is known and nothing more', () => {
  assert.equal(
    compiledByText({
      assistant: {
        name: 'cernanto/assistant/claude-code',
        cli: '2.1.250',
        model: 'claude-opus-5',
        effort: 'medium',
      },
      cernanto: '0.4.0',
      doctrine: '31.0.0',
    }),
    'cernanto/assistant/claude-code 2.1.250, model claude-opus-5 at medium effort, cernanto 0.4.0, doctrine 31.0.0',
  );
  assert.equal(
    compiledByText({
      assistant: { name: 'cernanto/assistant/codex', model: 'gpt-5.6-sol' },
      doctrine: '31.0.0',
    }),
    'cernanto/assistant/codex, model gpt-5.6-sol, doctrine 31.0.0',
  );
  assert.equal(
    compiledByText({ assistant: { name: 'assistant/fake', effort: 'low' } }),
    'assistant/fake, low effort',
  );
  assert.equal(compiledByText({ cernanto: '0.4.0' }), 'cernanto 0.4.0');
  assert.equal(compiledByText({}), undefined);
});

test('the line names the lineage of an amended compile and nothing of a fresh one', () => {
  assert.equal(
    compiledByText({
      assistant: { name: 'cernanto/assistant/codex', model: 'gpt-5.6-sol' },
      doctrine: '34.0.0',
      amendedFrom: 'sha256:0123456789abcdef',
      amendDepth: 1,
    }),
    'cernanto/assistant/codex, model gpt-5.6-sol, doctrine 34.0.0, amended from 0123456789, 1 amendment since the last full compile',
  );
  assert.equal(
    compiledByText({ doctrine: '34.0.0', amendedFrom: 'sha256:0123456789abcdef', amendDepth: 3 }),
    'doctrine 34.0.0, amended from 0123456789, 3 amendments since the last full compile',
  );
  // A fresh compile carries a zero depth, or none: no lineage is read.
  assert.equal(
    compiledByText({ doctrine: '34.0.0', amendedFrom: 'sha256:0123456789abcdef', amendDepth: 0 }),
    'doctrine 34.0.0',
  );
});
