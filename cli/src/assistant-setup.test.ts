// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { askAssistant, askModel, signInLocally } from './assistant-setup.js';
import type { CommandAssistant } from './assistant-tools.js';
import type { ConnectIo } from './terminal.js';

/** A terminal whose answers are given in order, with everything it showed. */
function terminal(...answers: string[]): { io: ConnectIo; shown: string[]; secrets: string[] } {
  const shown: string[] = [];
  const secrets: string[] = [];
  return {
    shown,
    secrets,
    io: {
      write: (line) => {
        shown.push(line);
      },
      ask: (label, secret) => {
        shown.push(`${label}: \n`);
        if (secret) secrets.push(label);
        return Promise.resolve(answers.shift() ?? assert.fail(`nothing answers "${label}"`));
      },
      sleep: () => Promise.resolve(),
    },
  };
}

test('the question offers a coding assistant or a model API, and asks again for a number out of the list', async () => {
  const { io, shown } = terminal('0', 'claude', '1', '5', '1');
  const signed: CommandAssistant[] = [];
  const pick = await askAssistant(io, (assistant) => {
    signed.push(assistant);
    return Promise.resolve({ ok: true, detail: 'signed in' });
  });
  assert.deepEqual(pick, { assistant: 'claude-code' });
  assert.deepEqual(signed, ['claude-code']);
  const text = shown.join('');
  assert.match(
    text,
    /1 {2}Sign in to a coding assistant \(Claude Code, Codex, Antigravity, Grok Build\)/,
  );
  assert.match(
    text,
    /2 {2}Use a model API \(OpenAI, Anthropic, OpenRouter, Ollama or your own server\)/,
  );
  assert.match(text, /1 {2}Claude Code \(a Claude plan\)/);
  assert.equal(text.match(/a number from 1 to 2/g)?.length, 2);
  assert.equal(text.match(/a number from 1 to 4/g)?.length, 1);
});

test('a sign-in that failed ends the question in its own words', async () => {
  const { io } = terminal('1', '1');
  await assert.rejects(
    askAssistant(io, () =>
      Promise.resolve({ ok: false, detail: 'the claude sign-in did not complete (exit 7)' }),
    ),
    /the claude sign-in did not complete \(exit 7\)/,
  );
});

test('a hosted model asks for a model and a hidden key, never for an address', async () => {
  // Enter takes the model offered, and an empty key is asked for again.
  const { io, shown, secrets } = terminal('1', '', '', 'sk-secret');
  const choice = await askModel(io);
  assert.equal(choice.provider.id, 'openai');
  assert.equal(choice.model, choice.provider.model);
  assert.equal(choice.key, 'sk-secret');
  assert.equal(choice.address, undefined);
  assert.deepEqual(secrets, ['API key', 'API key']);
  assert.doesNotMatch(shown.join(''), /address|sk-secret/);
});

test('Ollama asks for the model alone, and a server of your own for its address and a key it may not need', async () => {
  const local = terminal('5', '', 'my-tag');
  const ollama = await askModel(local.io);
  assert.equal(ollama.provider.id, 'ollama');
  assert.equal(ollama.model, 'my-tag');
  assert.deepEqual(local.secrets, []);
  const own = terminal('6', 'my-model', 'localhost:8000', 'http://localhost:8000/v1', '');
  const server = await askModel(own.io);
  assert.equal(server.provider.id, 'openai-compatible');
  assert.equal(server.address, 'http://localhost:8000/v1');
  assert.equal(server.key, '');
  assert.deepEqual(own.secrets, ['API key (Enter for none)']);
});

test('a machine that is signed in already is not signed in again, and a missing tool says where it is from', (t) => {
  const bin = mkdtempSync(join(tmpdir(), 'sign-in test-'));
  t.after(() => {
    rmSync(bin, { recursive: true, force: true });
  });
  assert.match(
    signInLocally('codex', bin).detail,
    /Codex is not installed on this machine\. Install it.*https:\/\/developers\.openai\.com/,
  );
  const again = join(bin, 'signed-in-again');
  writeFileSync(join(bin, 'codex.cmd'), '@echo off\r\nnode "%~dp0codex" %*\r\n');
  writeFileSync(
    join(bin, 'codex'),
    `#!/usr/bin/env node
if (process.argv.slice(2).join(' ') === 'login status') console.error('Logged in');
else require('node:fs').writeFileSync(${JSON.stringify(again)}, '');
`,
    { mode: 0o755 },
  );
  assert.deepEqual(signInLocally('codex', bin), {
    ok: true,
    detail: "signed in to this machine's ChatGPT login",
  });
  assert.equal(existsSync(again), false);
});
