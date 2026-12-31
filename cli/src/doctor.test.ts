// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

import { apiPath } from './api-path.fixture.js';
import { inspectLogin, inspectLoginAsync } from './assistant-tools.js';
import { checkAssistant, checkRuntime } from './dev-checks.js';
import { DevProgress } from './dev-progress.js';
import { homeEnvironment } from './programs.js';
import type { ConnectIo } from './terminal.js';

const execute = promisify(execFile);

function temporary(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), 'dev-check-'));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

test('doctor does not install, start or save a context, invalid startup combinations stop before installation', async (t) => {
  const home = temporary(t);
  const run = (...args: string[]) =>
    execute(
      process.execPath,
      ['--import', import.meta.resolve('tsx'), join(import.meta.dirname, 'main.ts'), ...args],
      { env: { ...process.env, ...homeEnvironment(home) }, timeout: 10000 },
    );
  await assert.rejects(run('doctor'), /local runtime is not running/);
  await assert.rejects(run('dev', '--demo'), /unknown option '--demo'/);
  assert.doesNotMatch((await run('dev', '--help')).stdout, /--demo/);
  assert.deepEqual(readdirSync(home), []);
});

test('missing program, signed out and failed status check are different outcomes', async (t) => {
  const bin = temporary(t);
  assert.equal(inspectLogin('codex', bin), 'missing');
  assert.equal(await inspectLoginAsync('codex', bin), 'missing');
  writeFileSync(join(bin, 'codex.cmd'), '@echo off\r\nnode "%~dp0codex" %*\r\n');
  const install = (status: string): void => {
    writeFileSync(
      join(bin, 'codex'),
      '#!/usr/bin/env node\nif(process.argv.slice(2).join(" ") !== "login status") process.exit(2);\nconsole.error(' +
        JSON.stringify(status) +
        ');process.exit(1)\n',
      { mode: 0o755 },
    );
  };
  install('Not logged in');
  assert.equal(inspectLogin('codex', bin), false);
  assert.equal(await inspectLoginAsync('codex', bin), false);
  install('Connection failed');
  assert.deepEqual(inspectLogin('codex', bin), { unknown: 'Connection failed' });
  assert.deepEqual(await inspectLoginAsync('codex', bin), { unknown: 'Connection failed' });
});

/** A real gateway client and stream, with a controlled provider response. */
async function fixture(t: TestContext) {
  const state = {
    current: null as { assistant: string; mode?: string } | null,
    event: { result: { text: 'OK' } } as unknown,
    calls: [] as { path: string; body: unknown }[],
    messages: [] as string[],
    settings: new Map<string, unknown>(),
    assistantError: false,
    emptyUi: false,
    emptyNotebook: false,
    /** Whether the check waits, and what lets its answer go once it was asked. */
    held: false,
    release: undefined as (() => void) | undefined,
  };
  const server = createServer((req, res) => {
    const path = apiPath(decodeURIComponent((req.url ?? '').split('?')[0] ?? ''));
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
    });
    req.on('end', () => {
      const input = body ? (JSON.parse(body) as { key: string; value?: unknown }) : undefined;
      state.calls.push({ path, body: input });
      res.setHeader('content-type', 'application/json');
      if (path === '/') {
        res.end(
          state.emptyUi
            ? 'placeholder'
            : '<div id="root"></div><script src="/ui/js/index.js"></script>',
        );
      } else if (path === '/ui/js/index.js') {
        res.end('export {}');
      } else if (path === '/v1/notebook') {
        res.end(JSON.stringify({ text: state.emptyNotebook ? '' : '# Welcome' }));
      } else if (path === '/v1/assistant' && state.assistantError) {
        res.statusCode = 503;
        res.end(
          JSON.stringify({ error: { kind: 'retryable', message: 'assistant state unavailable' } }),
        );
      } else if (path === '/v1/assistant') {
        res.end(JSON.stringify({ assistant: state.current }));
      } else if (path === '/v1/config/get') {
        res.end(JSON.stringify({ value: state.settings.get(input?.key ?? '') ?? null }));
      } else if (path === '/v1/config/set') {
        const { key = '', value = null } = input ?? {};
        if (value === null) state.settings.delete(key);
        else state.settings.set(key, value);
        res.end(JSON.stringify({ present: value !== null }));
      } else if (path === '/v1/assistant/check') {
        res.setHeader('content-type', 'text/event-stream');
        const answer = (): void => {
          res.end('data: ' + JSON.stringify(state.event) + '\n\n');
        };
        if (state.held) state.release = answer;
        else answer();
      } else {
        res.statusCode = 404;
        res.end('{}');
      }
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return {
    plane: { baseUrl: 'http://127.0.0.1:' + String(address.port), token: undefined },
    state,
    say: (line: string): void => {
      state.messages.push(line);
    },
  };
}

test('UI and the real release notebook are both required', async (t) => {
  const { plane, state, say } = await fixture(t);
  await checkRuntime(plane, say);
  assert.deepEqual(
    state.calls.map((c) => c.path),
    ['/', '/ui/js/index.js', '/v1/notebook'],
  );
  state.emptyUi = true;
  await assert.rejects(checkRuntime(plane, say), /web UI did not load/);
  state.emptyUi = false;
  state.emptyNotebook = true;
  await assert.rejects(checkRuntime(plane, say), /notebooks agent/);
});

/** A terminal whose answers are given in order. */
function terminal(shown: string[], ...answers: string[]): ConnectIo {
  return {
    write: (line) => {
      shown.push(line);
    },
    ask: (label) => {
      shown.push(label);
      return Promise.resolve(answers.shift() ?? assert.fail(`nothing answers "${label}"`));
    },
    sleep: () => Promise.resolve(),
  };
}

test('with nobody to ask, a start with nothing connected names the four tools and a model API', async (t) => {
  const { plane, state, say } = await fixture(t);
  await assert.rejects(checkAssistant(plane, say, { probe: () => 'missing' }), (error: Error) => {
    for (const words of [
      'Claude Code',
      'Codex',
      'Antigravity',
      'Grok Build',
      'a model API, with no coding assistant CLI',
      'cernanto config cernanto/assistant/opencode model=',
      'cernanto dev --assistant opencode',
      'API keys',
    ])
      assert.ok(error.message.includes(words), words);
    assert.doesNotMatch(error.message, /ENOENT|--demo|install OpenCode/i);
    return true;
  });
  await assert.rejects(
    checkAssistant(plane, say, { assistant: 'codex', probe: () => false }),
    /codex login\n {2}cernanto dev --assistant codex/,
  );
  await assert.rejects(
    checkAssistant(plane, say, {
      probe: (name) => (name === 'antigravity' ? true : 'missing'),
    }),
    /personal rules[\s\S]*--assistant agy[\s\S]*model API[\s\S]*opencode model=/,
  );
  await assert.rejects(
    checkAssistant(plane, say, { assistant: 'opencode', probe: () => 'missing' }),
    /The model API needs a model[\s\S]*cernanto config cernanto\/assistant\/opencode model=/,
  );
  state.assistantError = true;
  await assert.rejects(
    checkAssistant(plane, say, { probe: () => assert.fail('no discovery on a lost read') }),
    /assistant state unavailable/,
  );
  assert.ok(
    state.calls.every(
      (call) => call.path === '/v1/config/get' || (call.path === '/v1/assistant' && !call.body),
    ),
  );
});

test('startup tests the chosen assistant through the compiler before saving and doctor never writes', async (t) => {
  const { plane, state, say } = await fixture(t);
  await checkAssistant(plane, say, { probe: (name) => (name === 'codex' ? true : 'missing') });
  assert.deepEqual(state.messages, [
    '✓ Codex connected',
    '\nChecking model access (uses a small amount of provider quota)...\n',
    '✓ Model access verified',
  ]);
  const calls = state.calls.filter((c) => c.path !== '/v1/config/get');
  assert.deepEqual(
    calls.map((c) => c.path),
    ['/v1/assistant', '/v1/assistant/check', '/v1/assistant'],
  );
  assert.deepEqual(calls[1]?.body, { assistant: 'codex' });
  assert.deepEqual(calls[2]?.body, { assistant: 'codex', mode: 'plan' });
  state.current = { assistant: 'codex', mode: 'api-key' };
  state.settings.set('cernanto/assistant/codex/model', 'custom-model');
  state.calls.length = 0;
  await checkAssistant(plane, say, {
    doctor: true,
    probe: () => assert.fail('no machine login in key mode'),
  });
  assert.equal(state.calls.at(-1)?.path, '/v1/assistant/check');
  assert.deepEqual(state.calls.at(-1)?.body, { assistant: 'codex', model: 'custom-model' });
  assert.equal(state.calls.filter((c) => c.path === '/v1/assistant').length, 1);
  state.calls.length = 0;
  state.current = null;
  await assert.rejects(
    checkAssistant(plane, say, { doctor: true, probe: () => true }),
    /cernanto dev/,
  );
  assert.equal(state.calls.length, 1);
});

test('explicit agy and grok accept personal rules without a prompt and a saved login is checked again', async (t) => {
  const { plane, state, say } = await fixture(t);
  for (const assistant of ['antigravity', 'grok-build'] as const) {
    await checkAssistant(plane, say, { assistant, probe: () => true });
    assert.deepEqual(state.calls.at(-1)?.body, { assistant, mode: 'plan' });
  }
  state.current = { assistant: 'codex', mode: 'plan' };
  state.calls.length = 0;
  await assert.rejects(checkAssistant(plane, say, { probe: () => false }), /codex login/);
  assert.equal(state.calls.length, 1);
});

test('failed, truncated and incorrect replies never replace a working binding or print credentials', async (t) => {
  const { plane, state, say } = await fixture(t);
  state.current = { assistant: 'claude-code', mode: 'plan' };
  for (const [event, why] of [
    [{ error: { kind: 'terminal', message: 'quota exceeded. sk-private' } }, /quota/],
    [{ error: { kind: 'terminal', message: '401 unauthorized sk-private' } }, /codex login/],
    [{ error: { kind: 'terminal', message: 'network error sk-private' } }, /connectivity/],
    [{ result: { text: 'OK', truncated: true } }, /expected test answer/],
    [{ result: { text: 'sk-private' } }, /expected test answer/],
  ] as const) {
    state.event = event;
    await assert.rejects(
      checkAssistant(plane, say, { assistant: 'codex', probe: () => true }),
      (e: Error) => {
        assert.match(e.message, why);
        assert.doesNotMatch(e.message, /sk-private/);
        return true;
      },
    );
  }
  assert.ok(!state.calls.some((c) => c.path === '/v1/assistant' && c.body));
});

test('a person at the terminal is asked, and a model that answers is kept and made the default', async (t) => {
  const { plane, state, say } = await fixture(t);
  const shown: string[] = [];
  const using = await checkAssistant(plane, say, {
    probe: (name) => (name === 'codex' ? { unknown: 'offline' } : false),
    io: terminal(shown, '2', '2', '', 'sk-private'),
  });
  assert.match(using, /^Model API, anthropic\/claude-sonnet-/);
  // A login that could not be checked is told before the question.
  assert.match(
    shown.join('\n'),
    /Could not verify Codex[\s\S]*No coding assistant is connected yet/,
  );
  assert.doesNotMatch(shown.join('\n') + state.messages.join('\n'), /sk-private/);
  const model = state.settings.get('cernanto/assistant/opencode/model');
  assert.match(String(model), /^anthropic\/claude-sonnet-/);
  assert.equal(state.settings.get('cernanto/assistant/opencode/api-key'), 'sk-private');
  assert.deepEqual(
    state.calls.filter((c) => c.body && !c.path.startsWith('/v1/config/')),
    [
      { path: '/v1/assistant/check', body: { assistant: 'opencode', model } },
      { path: '/v1/assistant', body: { assistant: 'opencode' } },
    ],
  );
});

test('dev progress leaves the assistant chooser and masked key prompt alone', async (t) => {
  const { plane } = await fixture(t);
  t.mock.timers.enable({ apis: ['setInterval'] });
  const output: string[] = [];
  const progress = new DevProgress(true, {
    terminal: true,
    columns: () => 45,
    write: (text) => {
      output.push(text);
    },
    now: () => performance.now(),
  });
  const input = terminal(output, '2', '1', 'test-model', 'sk-private');
  const ask = input.ask.bind(input);
  input.ask = (label, secret) => {
    const before = output.length;
    t.mock.timers.tick(10_000);
    assert.equal(output.length, before);
    return ask(label, secret);
  };
  await checkAssistant(
    plane,
    (line) => {
      progress.line(line);
    },
    {
      probe: () => 'missing',
      io: input,
      progress,
    },
  );
  const before = output.length;
  t.mock.timers.tick(10_000);
  assert.equal(output.length, before);
  assert.doesNotMatch(output.join(''), /sk-private/);
  assert.match(output.join(''), /provider quota[\s\S]*✓ Model access verified/);
});

test('a model that does not answer is not kept, and the words of its provider are not shown', async (t) => {
  const { plane, state, say } = await fixture(t);
  const asked = '(provider openai, model m, address https://api.openai.com/v1)';
  const remedy = `. Set a valid api-key: cernanto config cernanto/assistant/opencode api-key=<key>`;
  for (const [said, reason] of [
    [`Incorrect API key sk-private ${asked}${remedy}`, 'The provider did not accept the API key.'],
    [`no such sk-private ${asked}${remedy}`, 'The provider did not accept the API key.'],
    [
      `sk-private is odd ${asked}`,
      'The provider refused the request. Check the model and the address.',
    ],
  ] as const) {
    state.settings.clear();
    state.settings.set('cernanto/assistant/opencode/model', 'ollama/before');
    state.event = { error: { kind: 'terminal', message: said } };
    await assert.rejects(
      checkAssistant(plane, say, {
        probe: () => 'missing',
        io: terminal([], '2', '1', 'm', 'sk-private'),
      }),
      (error: Error) => {
        assert.ok(
          error.message.includes(
            `Model API, openai/m failed the model access check. ${reason}\nNothing was saved`,
          ),
          error.message,
        );
        assert.doesNotMatch(error.message, /sk-private/);
        return true;
      },
    );
    assert.deepEqual([...state.settings], [['cernanto/assistant/opencode/model', 'ollama/before']]);
  }
  assert.ok(!state.calls.some((c) => c.path === '/v1/assistant' && c.body));
});

test('a check that takes long says what it waits for, and nothing once it was answered', async (t) => {
  const { plane, state, say } = await fixture(t);
  state.held = true;
  t.mock.timers.enable({ apis: ['setInterval'] });
  const checked = checkAssistant(plane, say, {
    probe: () => 'missing',
    io: terminal([], '2', '6', 'mine', 'http://localhost:9/v1', ''),
  });
  while (state.release === undefined) await delay(5);
  const before = state.messages.length;
  t.mock.timers.tick(15_000);
  assert.deepEqual(state.messages.slice(before), [
    'Waiting for http://localhost:9/v1 to answer...',
  ]);
  state.release();
  await checked;
  const after = state.messages.length;
  t.mock.timers.tick(60_000);
  assert.equal(state.messages.length, after);
});

test('a sign-in picked at the terminal is checked like any other', async (t) => {
  const { plane, state, say } = await fixture(t);
  await checkAssistant(plane, say, {
    probe: () => 'missing',
    io: terminal([], '1', '2'),
    signIn: (name) => Promise.resolve({ ok: name === 'codex', detail: 'signed in' }),
  });
  assert.deepEqual(state.calls.at(-1)?.body, { assistant: 'codex', mode: 'plan' });
  assert.equal(state.calls.at(-2)?.path, '/v1/assistant/check');
});

test('the model API starts and is checked on its configured model, with no program and no mode', async (t) => {
  const { plane, state, say } = await fixture(t);
  const probe = () => assert.fail('a model API has no program of its own');
  for (const model of ['ollama/local-tools', 'openai/hosted']) {
    state.current = null;
    state.messages.length = 0;
    state.settings.set('cernanto/assistant/opencode/model', model);
    await checkAssistant(plane, say, { assistant: 'opencode', probe });
    assert.deepEqual(state.calls.at(-1)?.body, { assistant: 'opencode' });
    assert.match(
      state.messages.join('\n'),
      model.startsWith('ollama/') ? /Checking local model access/ : /provider quota/,
    );
    state.current = { assistant: 'opencode' };
    state.calls.length = 0;
    state.messages.length = 0;
    await checkAssistant(plane, say, { doctor: true, probe });
    assert.deepEqual(
      state.calls.filter((c) => c.body && c.path !== '/v1/config/get'),
      [{ path: '/v1/assistant/check', body: { assistant: 'opencode', model } }],
    );
    assert.equal(state.messages[0], '✓ Coding assistant  Model API, ' + model);
  }
  // The agent's own words, and Ollama's, say what to do and are shown.
  for (const words of [
    'OpenCode needs the setting api-key; set it: cernanto config cernanto/assistant/opencode api-key=<key>',
    'Ollama model local-tools is absent. Run ollama pull local-tools',
    'out of memory (provider ollama, model local-tools, address http://127.0.0.1:11434/v1)',
  ]) {
    state.event = { error: { kind: 'terminal', message: words } };
    await assert.rejects(checkAssistant(plane, say, { probe }), (error: Error) =>
      error.message.includes(words.split(' (provider ')[0] ?? words),
    );
  }
});

test('a model set by hand is never turned on by itself', async (t) => {
  const { plane, state, say } = await fixture(t);
  state.settings.set('cernanto/assistant/opencode/model', 'openai/gpt-6.2-sol');
  await assert.rejects(
    checkAssistant(plane, say, { probe: () => 'missing' }),
    /No coding assistant is connected/,
  );
  assert.ok(state.calls.every((c) => !c.body || c.path === '/v1/config/get'));
});
