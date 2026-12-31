// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Command } from 'commander';

import { emptyCallIdWords, registerCancel } from './cancel.js';

// The cancel verb's words: one call id, ended at its next step.

test('cancel takes one call id and says what ending it means', () => {
  const program = new Command('cernanto');
  registerCancel(program);
  const verb = program.commands.find((command) => command.name() === 'cancel');
  assert.ok(verb !== undefined, 'cancel registers');
  assert.deepEqual(
    verb.registeredArguments.map((arg) => [arg.name(), arg.required]),
    [['call-id', true]],
  );
  assert.equal(verb.description(), 'ask the running call to stop at its next runtime operation');
  assert.deepEqual(verb.options, []);
});

// The verb refuses an empty call id in words, before any request.
test('an empty call id is refused in words before any request', () => {
  assert.equal(emptyCallIdWords(''), 'a call id is needed: cernanto cancel <call-id>');
  assert.equal(emptyCallIdWords('   '), 'a call id is needed: cernanto cancel <call-id>');
  assert.equal(emptyCallIdWords('cernanto/compile:20002:c-7f16baae49321f72'), undefined);
});
