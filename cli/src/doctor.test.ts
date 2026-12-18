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
import { promisify } from 'node:util';

import { inspectLogin } from './assistant-tools.js';
import { checkAssistant, checkRuntime, localModel } from './dev-checks.js';
import { homeEnvironment } from './programs.js';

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

test('missing program, signed out and failed status check are different outcomes', (t) => {
  const bin = temporary(t);
  assert.equal(inspectLogin('codex', bin), 'missing');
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
  install('Connection failed');
  assert.deepEqual(inspectLogin('codex', bin), { unknown: 'Connection failed' });
});

/** A real gateway client and stream, with a controlled provider response. */
async function fixture(t: TestContext) {
  const state = {
    current: null as { assistant: string; mode: string } | null,
    event: { result: { text: 'OK' } } as unknown,
    calls: [] as { path: string; body: unknown }[],
    messages: [] as string[],
    settings: new Map<string, string>(),
    assistantError: false,
    emptyUi: false,
    emptyNotebook: false,
  };
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '').split('?')[0] ?? '');
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
    });
    req.on('end', () => {
      const input = body ? (JSON.parse(body) as { key: string }) : undefined;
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
        res.end(JSON.stringify({ present: true }));
      } else if (path === '/v1/assistant/check') {
        res.setHeader('content-type', 'text/event-stream');
        res.end('data: ' + JSON.stringify(state.event) + '\n\n');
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

test('missing tools list all five providers and login help without a selection or prompt', async (t) => {
  const { plane, state, say } = await fixture(t);
  await assert.rejects(checkAssistant(plane, say, { probe: () => 'missing' }), (error: Error) => {
    for (const words of [
      'Claude Code',
      'Codex',
      'Antigravity',
      'Grok Build',
      'OpenCode 2',
      'Ollama',
      'no subscription',
      'API keys',
    ])
      assert.ok(error.message.includes(words), words);
    assert.doesNotMatch(error.message, /connect which|ENOENT|--demo/);
    return true;
  });
  await assert.rejects(
    checkAssistant(plane, say, { assistant: 'codex', probe: () => false }),
    /codex login\n  cernanto dev --assistant codex/,
  );
  await assert.rejects(
    checkAssistant(plane, say, { probe: (name) => (name === 'antigravity' ? true : 'missing') }),
    /personal rules[\s\S]*--assistant agy/,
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

test('OpenCode discovery rejects cloud aliases and models without tools, then verifies the local tag and saves it', async (t) => {
  const { plane, state, say } = await fixture(t);
  const ollama: typeof fetch = async (url, init) => {
    assert.ok(typeof url === 'string' && url.startsWith('http://127.0.0.1:11434/api/'));
    if (url.endsWith('/tags'))
      return Response.json({ models: ['alias', 'chat', 'coding'].map((name) => ({ name })) });
    assert.ok(typeof init?.body === 'string');
    const { model } = (await new Response(init.body).json()) as { model: string };
    return Response.json({
      capabilities: model === 'chat' ? ['completion'] : ['completion', 'tools'],
      ...(model === 'alias' ? { remote_host: 'external' } : {}),
    });
  };
  await assert.rejects(localModel('ollama/chat', ollama), /unsuitable/);
  await assert.rejects(localModel('ollama/alias', ollama), /unsuitable/);
  await assert.rejects(
    localModel(undefined, () => Promise.reject(new Error('offline'))),
    /Start Ollama/,
  );
  await checkAssistant(plane, say, {
    probe: (name) => (name === 'opencode' ? true : 'missing'),
    ollama,
  });
  assert.match(state.messages.join('\n'), /Checking local model access/);
  assert.doesNotMatch(state.messages.join('\n'), /provider quota/);
  const writes = state.calls.filter((c) => c.body && c.path !== '/v1/config/get');
  assert.match(JSON.stringify(writes[0]?.body), /ollama\/coding/);
  assert.deepEqual(writes[1]?.body, {
    key: 'cernanto/assistant/opencode/model',
    value: 'ollama/coding',
  });
  assert.deepEqual(writes[2]?.body, { assistant: 'opencode', mode: 'plan' });
});
