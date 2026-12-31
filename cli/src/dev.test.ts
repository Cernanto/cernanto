// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer as createTcpServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { promisify } from 'node:util';

import { isCernantoError } from '@cernanto/package-format';

import { saveContext } from './context.js';
import {
  detectAssistant,
  ensureCompileAssistant,
  pendingPlatform,
  planeAssistant,
  readyWords,
  releaseWorkspace,
  resetNativeDev,
  startLocalPlaneWhenNeeded,
  startNativeDev,
  stopNativeDev,
  upWords,
} from './dev.js';
import { planeFetch, whenLoopbackDown } from './gateway-client.js';
import { hasUsers } from './machine.fixture.js';
import { homeEnvironment } from './programs.js';
import type { Assistant } from './dev.js';
import type { Plane } from './gateway-client.js';
import type { AssistantView } from './gateway/types.gen.js';
import type { ConnectIo } from './terminal.js';

const execute = promisify(execFile);

/** A plane no test reaches: the chooser tests fake every gateway read. */
const elsewhere: Plane = { baseUrl: 'http://gateway', token: undefined };

const connected = (
  assistant: 'claude-code' | 'codex' | 'openai',
  mode = 'plan',
): AssistantView => ({
  assistant,
  mode,
  origin: 'connected',
});

/** Which coding assistants this machine is signed in to, for the probe seam. */
const signedIn =
  (assistants: Assistant[]) =>
  (assistant: Assistant): Promise<boolean> =>
    Promise.resolve(assistants.includes(assistant));

/** An io that records what is printed and refuses every question. */
const silentIo = (output: string[]): ConnectIo => ({
  write: (line) => {
    output.push(line);
  },
  ask: () => Promise.reject(new Error('nothing should be asked')),
  sleep: () => Promise.resolve(),
});

test("the compile guard takes this machine's login without a question, claude first", async () => {
  const output: string[] = [];
  const selected: string[] = [];
  await ensureCompileAssistant(elsewhere, silentIo(output), {
    assistantOf: () => Promise.resolve(undefined),
    probe: signedIn(['claude-code', 'codex']),
    select: (plane, pick) => {
      selected.push(`${plane.baseUrl} ${pick.assistant}`);
      return Promise.resolve();
    },
    signIn: () => Promise.reject(new Error('nothing should sign in')),
  });
  assert.deepEqual(selected, ['http://gateway claude-code']);
  assert.deepEqual(output, [
    "coding assistant: claude (this machine's Claude login); codex is available too; switch with: cernanto dev --assistant codex\n",
  ]);
  // Codex alone is codex.
  const codexOnly: string[] = [];
  await ensureCompileAssistant(elsewhere, silentIo(codexOnly), {
    assistantOf: () => Promise.resolve(undefined),
    probe: signedIn(['codex']),
    select: () => Promise.resolve(),
  });
  assert.deepEqual(codexOnly, ["coding assistant: codex (this machine's ChatGPT login)\n"]);
  // A plane with a selection passes silently and probes nothing.
  const quiet: string[] = [];
  await ensureCompileAssistant(elsewhere, silentIo(quiet), {
    assistantOf: () => Promise.resolve(connected('claude-code')),
    probe: () => Promise.reject(new Error('nothing should probe')),
  });
  assert.deepEqual(quiet, []);
  // Off a terminal with nothing signed in, the refusal names both ways.
  await assert.rejects(
    ensureCompileAssistant(elsewhere, undefined, {
      assistantOf: () => Promise.resolve(undefined),
      probe: signedIn([]),
    }),
    /no coding assistant is connected, and a compile needs one to write the code; connect one with: cernanto dev --assistant claude {3}or: .*codex.*a model API: cernanto config cernanto\/assistant\/opencode model=\S+ api-key=<key> && cernanto dev --assistant opencode/,
  );
});

test("a login that carries the person's own setup is bound only on their yes", async () => {
  // Antigravity's and Grok Build's machine logins carry the person's own
  // rules into the plane's judgments: the guard asks first, binds on a
  // yes, binds nothing on a no, and never binds one off a terminal.
  const asked = (answer: string, output: string[]): ConnectIo => ({
    write: (line) => {
      output.push(line);
    },
    ask: (label) => {
      output.push(`${label}?`);
      return Promise.resolve(answer);
    },
    sleep: () => Promise.resolve(),
  });
  const yes: string[] = [];
  const boundOnYes: Assistant[] = [];
  await ensureCompileAssistant(elsewhere, asked('y', yes), {
    assistantOf: () => Promise.resolve(undefined),
    probe: signedIn(['antigravity']),
    select: (_plane, { assistant }) => {
      boundOnYes.push(assistant);
      return Promise.resolve();
    },
  });
  assert.deepEqual(boundOnYes, ['antigravity']);
  assert.match(
    yes.join(''),
    /the plane's judgments and searches will run on this machine's Google login \(Antigravity\) too, with your own rules for agy/,
  );
  const boundOnNo: Assistant[] = [];
  await assert.rejects(
    ensureCompileAssistant(elsewhere, asked('n', []), {
      assistantOf: () => Promise.resolve(undefined),
      probe: signedIn(['grok-build']),
      select: (_plane, { assistant }) => {
        boundOnNo.push(assistant);
        return Promise.resolve();
      },
    }),
    /coding assistant: grok is not bound: its login carries your own rules into the plane's judgments; bind it at a terminal with: cernanto dev --assistant grok/,
  );
  assert.deepEqual(boundOnNo, []);
  await assert.rejects(
    ensureCompileAssistant(elsewhere, undefined, {
      assistantOf: () => Promise.resolve(undefined),
      probe: signedIn(['grok-build']),
      select: () => Promise.reject(new Error('nothing should be bound')),
    }),
    /grok is not bound/,
  );
  // Claude and codex come first and ask nothing.
  const first: string[] = [];
  await ensureCompileAssistant(elsewhere, silentIo(first), {
    assistantOf: () => Promise.resolve(undefined),
    probe: signedIn(['grok-build', 'codex']),
    select: () => Promise.resolve(),
  });
  assert.deepEqual(first, [
    "coding assistant: codex (this machine's ChatGPT login); grok is available too; switch with: cernanto dev --assistant grok\n",
  ]);
});

test('a login check that could not tell starts no sign-in, and a declined binding stops the compile', async () => {
  // A check that could not tell after a signed-in one changes nothing.
  const first: string[] = [];
  await ensureCompileAssistant(elsewhere, silentIo(first), {
    assistantOf: () => Promise.resolve(undefined),
    probe: (assistant) =>
      Promise.resolve(assistant === 'antigravity' ? { unknown: 'offline' } : assistant === 'codex'),
    select: () => Promise.resolve(),
  });
  assert.deepEqual(first, ["coding assistant: codex (this machine's ChatGPT login)\n"]);
  // One ahead of every signed-in one ends the detection: nothing is
  // bound, no sign-in starts, and the words name the check.
  const behind = {
    assistantOf: () => Promise.resolve(undefined),
    probe: (assistant: Assistant) =>
      Promise.resolve(
        assistant === 'antigravity' ? { unknown: 'offline' } : assistant === 'grok-build',
      ),
    signIn: () => Promise.reject(new Error('nothing should sign in')),
    select: () => Promise.reject(new Error('nothing should be bound')),
  };
  const unknownLine =
    "coding assistant: could not check this machine's Google login (Antigravity) (offline); nothing was signed in or bound; try again with: cernanto dev --assistant agy";
  await assert.rejects(ensureCompileAssistant(elsewhere, silentIo([]), behind), {
    message: unknownLine,
  });
  // Nothing signed in: the question signs in to Antigravity, its binding
  // is declined, and the guard stops the compile before anything is
  // submitted.
  const answers = ['1', '3', 'n'];
  const screen: string[] = [];
  await assert.rejects(
    ensureCompileAssistant(
      elsewhere,
      {
        write: (line) => {
          screen.push(line);
        },
        ask: () => Promise.resolve(answers.shift() ?? ''),
        sleep: () => Promise.resolve(),
      },
      {
        assistantOf: () => Promise.resolve(undefined),
        probe: signedIn([]),
        signIn: () => Promise.resolve({ ok: true, detail: 'signed in' }),
        select: () => Promise.reject(new Error('nothing should be bound')),
      },
    ),
    /agy is not bound: its login carries your own rules/,
  );
  assert.match(screen.join(''), /with your own rules for agy/);
});

test('the question before a compile signs in to the coding assistant picked and binds it', async () => {
  const output: string[] = [];
  const answers = ['1', '2'];
  const signed: Assistant[] = [];
  const selected: Assistant[] = [];
  const connected = await ensureCompileAssistant(
    elsewhere,
    {
      write: (line) => {
        output.push(line);
      },
      ask: () => Promise.resolve(answers.shift() ?? assert.fail('nothing more is asked')),
      sleep: () => Promise.resolve(),
    },
    {
      assistantOf: () => Promise.resolve(undefined),
      probe: signedIn([]),
      signIn: (assistant) => {
        signed.push(assistant);
        return Promise.resolve({ ok: true, detail: "signed in to this machine's ChatGPT login" });
      },
      select: (_plane, pick) => {
        selected.push(pick.assistant);
        assert.equal(pick.model, undefined);
        return Promise.resolve();
      },
    },
  );
  assert.equal(connected, 'codex');
  assert.deepEqual(signed, ['codex']);
  assert.deepEqual(selected, ['codex']);
  assert.match(
    output.join(''),
    /signed in to this machine's ChatGPT login\nthe plane compiles and judges on codex\n/,
  );
});

test('the question before a compile takes a model API, and says the model it compiles on', async () => {
  const output: string[] = [];
  const answers = ['2', '2', '', 'the-key'];
  const connected = await ensureCompileAssistant(
    elsewhere,
    {
      write: (line) => {
        output.push(line);
      },
      ask: () => Promise.resolve(answers.shift() ?? assert.fail('nothing more is asked')),
      sleep: () => Promise.resolve(),
    },
    {
      assistantOf: () => Promise.resolve(undefined),
      probe: signedIn([]),
      signIn: () => assert.fail('a model API has no sign-in'),
      select: (_plane, { assistant, model }, say) => {
        assert.equal(assistant, 'opencode');
        assert.equal(model?.provider.id, 'anthropic');
        assert.equal(model.key, 'the-key');
        say('tried');
        return Promise.resolve();
      },
    },
  );
  assert.equal(connected, 'opencode');
  assert.match(
    output.join(''),
    /tried\nthe plane compiles and judges on anthropic\/claude-sonnet-/,
  );
  assert.doesNotMatch(output.join(''), /the-key/);
});

test('detection prefers claude', async () => {
  assert.deepEqual(await detectAssistant(signedIn(['codex', 'claude-code'])), {
    assistant: 'claude-code',
    also: 'codex',
  });
  assert.deepEqual(await detectAssistant(signedIn(['codex'])), { assistant: 'codex' });
  assert.deepEqual(await detectAssistant(signedIn([])), {});
});

/** A loopback port nothing listens on: taken from the kernel and given
 * back, so the connection is refused at once (port 1 is a "bad port"
 * fetch refuses on its own, before any connection). */
async function closedLoopbackPort(): Promise<number> {
  const { createServer } = await import('node:net');
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      server.close(() => {
        resolve(port);
      });
    });
  });
}

test('dev reports a port conflict on a new plane before installing or recording anything', async (t) => {
  const server = createTcpServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const root = mkdtempSync(join(tmpdir(), 'dev-port-'));
  t.after(() => {
    server.close();
    rmSync(root, { recursive: true, force: true });
  });
  const port = (server.address() as AddressInfo).port;
  await assert.rejects(
    startNativeDev({
      dataDir: root,
      gatewayPort: port,
      installRuntime: true,
      say: () => assert.fail('nothing started'),
    }),
    /Local port \d+ is in use/,
  );
  assert.equal(existsSync(join(root, 'dev.json')), false);
});

test('a dark gateway answers the remedy, never a raw fetch failure', async () => {
  // The deploy verb's first call is the coding assistant probe: against a parked
  // plane it answers in the plain words every other gateway path speaks,
  // in place of undici's bare "fetch failed". Nothing listens on the
  // port, so the refusal is instant and deterministic.
  const port = await closedLoopbackPort();
  await assert.rejects(
    planeAssistant({ baseUrl: `http://127.0.0.1:${String(port)}`, token: undefined }),
    (error: unknown) => {
      assert.ok(isCernantoError(error));
      assert.ok(error.message.includes('cernanto dev'), error.message);
      return true;
    },
  );
});

test(
  'native startup reports an exited supervisor without waiting for the readiness deadline',
  { timeout: 15000 },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'cern-startup-'));
    t.after(() => {
      rmSync(root, { recursive: true, force: true });
    });
    const release = join(root, 'release');
    layReleaseLayout(release);
    mkdirSync(join(release, 'runtime/materialize/dist/agent'), { recursive: true });
    mkdirSync(join(release, 'cernanto/.cern'), { recursive: true });
    mkdirSync(join(root, 'logs'));
    writeFileSync(join(root, 'logs/host.log'), 'failure of an older host\n');
    writeFileSync(join(release, 'runtime/materialize/dist/agent/bin.js'), 'process.exit(7);');
    // A saved plane with no host behind it: the cli starts one, and
    // that one exits at once.
    writeFileSync(
      join(root, 'dev.json'),
      JSON.stringify({
        version: 8,
        id: 'startup-test',
        release,
        ports: { gateway: 17434 },
      }),
    );
    const env = { ...process.env };
    delete env['NODE_TEST_CONTEXT'];
    delete env['NODE_OPTIONS'];
    const failure: unknown = await execute(
      process.execPath,
      [
        '--import',
        import.meta.resolve('tsx'),
        '--input-type=module',
        '-e',
        `const {startNativeDev} = await import(${JSON.stringify(new URL('./dev.ts', import.meta.url).href)});
     await startNativeDev({dataDir: ${JSON.stringify(root)}, releaseDir: ${JSON.stringify(release)}, say: console.log});`,
      ],
      { env, timeout: 5000 },
    ).catch((error: unknown) => error);
    assert.ok(failure instanceof Error);
    assert.equal(
      Reflect.get(failure, 'code'),
      1,
      'startup should report failure before the test kills it',
    );
    assert.match(String(Reflect.get(failure, 'stderr')), /local plane's host exited \(code 7\)/);
    assert.doesNotMatch(String(Reflect.get(failure, 'stderr')), /failure of an older host/);
    // The command held the host by its handle and saw it end: its
    // record names the host no more, so a pid the system hands to
    // another program later is nobody's.
    const record = JSON.parse(readFileSync(join(root, 'dev.json'), 'utf8')) as {
      pids?: { host?: number };
    };
    assert.equal(record.pids?.host, undefined, 'the record names no host that ended');
  },
);

/** The release layout a real release carries: the materializer package's
 * `release-layout.js` with the bring-up set the dev verb reads. */
function layReleaseLayout(release: string): void {
  mkdirSync(join(release, 'runtime/materialize/dist'), { recursive: true });
  writeFileSync(join(release, 'runtime/materialize/package.json'), '{ "type": "module" }\n');
  writeFileSync(
    join(release, 'runtime/materialize/dist/release-layout.js'),
    `export const BRING_UP_SET = ${JSON.stringify([
      { agentId: 'cernanto/packages', port: 19990 },
      { agentId: 'cernanto/config', port: 19991 },
      { agentId: 'cernanto/trace', port: 19992 },
      { agentId: 'cernanto/controller', port: 19993 },
      { agentId: 'cernanto/api', port: 19994 },
    ])};\n`,
  );
}

/** A plane's folder with `cernanto-agent` standing in: its stop mode ends
 * with the code a stop ends with, and says what went wrong the way
 * `cernanto-agent` says it. A host pid named is the plane's host as the record
 * knows it. */
function standInPlane(words: string | undefined, code: number, hostPid?: number): string {
  const root = mkdtempSync(join(tmpdir(), 'cernanto-reset-'));
  layReleaseLayout(root);
  const data = join(root, 'plane');
  mkdirSync(join(data, 'journals'), { recursive: true });
  writeFileSync(join(data, 'journals/journal'), 'what the plane holds');
  writeFileSync(
    join(data, 'dev.json'),
    JSON.stringify({
      version: 8,
      id: 'plane-under-reset',
      release: root,
      ports: { gateway: 7434 },
      ...(hostPid === undefined ? {} : { pids: { host: hostPid } }),
    }),
  );
  mkdirSync(join(root, 'runtime/materialize/dist/agent'), { recursive: true });
  writeFileSync(
    join(root, 'runtime/materialize/dist/agent/bin.js'),
    `const words = ${JSON.stringify(words ?? null)};
if (!process.argv.includes('--stop')) process.exit(3);
if (words !== null) process.stderr.write('cernanto-agent: ' + words + '\\n');
process.exit(${String(code)});
`,
  );
  return data;
}

test('dev reset removes no data over a stop cernanto-agent could not say, and removes it after one that stopped everything', async () => {
  // The host runs (a stand-in process whose command line carries the
  // host's marker) and `cernanto-agent`'s stop mode fails: the word was not
  // taken, so something of the plane may still run, and the data stays.
  const host = spawn(
    process.execPath,
    ['-e', 'setInterval(() => {}, 1000)', 'bin.js', 'cernanto/host'],
    { stdio: 'ignore' },
  );
  await once(host, 'spawn');
  try {
    const failed = standInPlane(
      'the stop could not be said on the plane: the plane did not take the word within 15 s; the copies leave by their lease',
      1,
      host.pid,
    );
    const said: string[] = [];
    await assert.rejects(
      resetNativeDev({ say: (line) => said.push(line), dataDir: failed }, false),
      /the local plane did not stop: the stop could not be said on the plane: the plane did not take the word within 15 s; the copies leave by their lease; its data is kept as it is$/,
    );
    assert.ok(existsSync(join(failed, 'journals/journal')), "the plane's data stays");
    assert.ok(!said.includes('the local plane data was removed'));
    rmSync(join(failed, '..'), { recursive: true, force: true });
  } finally {
    host.kill('SIGKILL');
  }

  // Numbers of an earlier start that the system tells nothing about: a
  // second try would fail the same way, and what clears them is said.
  const untold = standInPlane(
    'could not be verified and were sent no signal: copies/20019/0 (pid 368932)',
    1,
  );
  await assert.rejects(
    resetNativeDev({ say: () => undefined, dataDir: untold }, false),
    /the local plane did not stop: could not be verified and were sent no signal: copies\/20019\/0 \(pid 368932\); its data is kept as it is\. Restart the computer, then run the command again$/,
  );
  assert.ok(existsSync(join(untold, 'journals/journal')), "the plane's data stays");
  rmSync(join(untold, '..'), { recursive: true, force: true });

  // Nothing of the plane runs: there is no word to say, and the data leaves.
  const stopped = standInPlane(undefined, 0);
  const words: string[] = [];
  await resetNativeDev({ say: (line) => words.push(line), dataDir: stopped }, false);
  assert.ok(words.includes('the local plane data was removed'));
  assert.equal(existsSync(stopped), false);
  rmSync(join(stopped, '..'), { recursive: true, force: true });
});

/** A plane's file of records as the store lays it out: the records'
 * table, with the records given, and the receipts' table beside it. */
function layPlaneFile(data: string, records: Record<string, string>): void {
  const db = new DatabaseSync(join(data, 'plane.sqlite'));
  try {
    db.exec(
      'CREATE TABLE documents(key TEXT PRIMARY KEY, value TEXT, revision INTEGER NOT NULL, expires INTEGER); CREATE TABLE document_writes(operation TEXT PRIMARY KEY)',
    );
    const write = db.prepare(
      'INSERT INTO documents(key, value, revision, expires) VALUES (?, ?, 1, NULL)',
    );
    for (const [key, value] of Object.entries(records)) write.run(key, value);
    db.prepare('INSERT INTO document_writes(operation) VALUES (?)').run('an-operation');
  } finally {
    db.close();
  }
}

/** The tables of a file of records, and its records by key. */
function readPlaneFile(file: string): { tables: string[]; records: Record<string, string> } {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const tables = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as {
        name: string;
      }[]
    ).map((row) => row.name);
    const records = Object.fromEntries(
      (
        db.prepare('SELECT key, value FROM documents ORDER BY key').all() as {
          key: string;
          value: string;
        }[]
      ).map((row) => [row.key, row.value]),
    );
    return { tables, records };
  } finally {
    db.close();
  }
}

test('dev reset keeps the settings and the logins of the plane it removes, the next start lays them in the fresh plane before its host starts, and --purge removes them too', async () => {
  const settingsAndLogins = {
    'auth/account/default/desk#mail': '{"kind":"api-key","value":"sealed"}',
    'auth/key': '"the sealing key"',
    'config/setting/cernanto/decision/default': '"cernanto/decision/model"',
    'config/setting/default/desk/channel': '"#desk"',
  };
  const data = standInPlane(undefined, 0);
  const release = join(data, '..');
  layPlaneFile(data, {
    ...settingsAndLogins,
    'agents/default/desk': '{"agentId":"desk"}',
    // Keys that begin as the two families' prefixes do, and are no record of theirs.
    'authors/one': '{}',
    'configs/one': '{}',
    'controller/agents': '{"agents":[]}',
    'plane/format': '{"format":7}',
  });
  const kept = `${data}.kept.sqlite`;
  const words: string[] = [];
  await resetNativeDev({ say: (line) => words.push(line), dataDir: data }, false);
  assert.ok(
    words.includes(
      'the local plane data was removed; its settings and logins are kept (cernanto dev reset --purge removes them too)',
    ),
    words.join('\n'),
  );
  assert.equal(existsSync(data), false, "the plane's folder is removed");
  // The records' table alone, with the settings and the logins as they stood.
  assert.deepEqual(readPlaneFile(kept), { tables: ['documents'], records: settingsAndLogins });

  // The next start lays them in the fresh plane's folder before its host
  // starts; the host here ends at once.
  mkdirSync(join(release, 'cernanto/.cern'), { recursive: true });
  const started: string[] = [];
  await assert.rejects(
    startNativeDev({
      say: (line) => started.push(line),
      dataDir: data,
      releaseDir: release,
      gatewayPort: 0,
    }),
    /the local plane's host exited \(code 3\)/,
  );
  assert.ok(
    started.includes('the settings and logins the reset kept are put back'),
    started.join('\n'),
  );
  assert.equal(existsSync(kept), false, 'the kept file is laid in the plane');
  assert.deepEqual(readPlaneFile(join(data, 'plane.sqlite')), {
    tables: ['documents'],
    records: settingsAndLogins,
  });

  // A reset that purges keeps nothing, and takes a file an earlier reset kept with it.
  writeFileSync(kept, 'what an earlier reset kept');
  const purged: string[] = [];
  await resetNativeDev({ say: (line) => purged.push(line), dataDir: data }, false, {
    purge: true,
  });
  assert.ok(
    purged.includes('the local plane data was removed, its settings and logins with it'),
    purged.join('\n'),
  );
  assert.equal(existsSync(kept), false);
  assert.equal(existsSync(data), false);
  rmSync(release, { recursive: true, force: true });
});

test('a reset whose settings and logins cannot be kept removes nothing, and one that purges removes the plane', async () => {
  const data = standInPlane(undefined, 0);
  writeFileSync(join(data, 'plane.sqlite'), 'no file of records');
  const words: string[] = [];
  await assert.rejects(
    resetNativeDev({ say: (line) => words.push(line), dataDir: data }, false),
    /^Error: the settings and logins of the local plane could not be kept \(.+\); nothing was removed: cernanto dev reset --purge removes them with the rest$/,
  );
  assert.ok(existsSync(join(data, 'journals/journal')), "the plane's data stays");
  assert.equal(existsSync(`${data}.kept.sqlite`), false, 'nothing is kept by halves');
  assert.ok(
    !words.some((line) => line.startsWith('the local plane data was removed')),
    words.join('\n'),
  );
  await resetNativeDev({ say: () => undefined, dataDir: data }, false, { purge: true });
  assert.equal(existsSync(data), false);
  rmSync(join(data, '..'), { recursive: true, force: true });
});

/** A plane's folder whose block stands in and writes down every word
 * it is said: its stop succeeds, its measure answers the word given
 * for the host this verb recorded, and its end of that host succeeds
 * or fails in the words given. `untold`: the record has the host's pid
 * and no start, as a start cut short between the two leaves it.
 * `runtime`: the folder of the release that holds `cernanto-agent`. */
function recordedHostPlane(
  hostPid: number,
  measure: 'same' | 'unknown',
  endWords: string | undefined,
  untold = false,
  runtime = 'runtime/materialize',
): { data: string; said: () => string[][] } {
  const root = mkdtempSync(join(tmpdir(), 'cernanto-host-end-'));
  layReleaseLayout(root);
  const data = join(root, 'plane');
  mkdirSync(join(data, 'journals'), { recursive: true });
  writeFileSync(join(data, 'journals/journal'), 'what the plane holds');
  writeFileSync(
    join(data, 'dev.json'),
    JSON.stringify({
      version: 8,
      id: 'plane-with-a-recorded-host',
      release: root,
      ports: { gateway: 7434 },
      pids: { host: hostPid },
      ...(untold ? {} : { host: { started: 'the-start', boot: 'boot-1' } }),
    }),
  );
  const log = join(root, 'said.log');
  mkdirSync(join(root, runtime, 'dist/agent'), { recursive: true });
  writeFileSync(join(root, runtime, 'package.json'), '{ "type": "module" }\n');
  writeFileSync(
    join(root, runtime, 'dist/agent/bin.js'),
    `import { appendFileSync } from 'node:fs';
const words = process.argv.slice(2);
appendFileSync(${JSON.stringify(log)}, JSON.stringify(words) + '\\n');
const endWords = ${JSON.stringify(endWords ?? null)};
if (words.includes('--stop')) process.exit(0);
else if (words.includes('--measure')) {
  let input = '';
  process.stdin.on('data', (chunk) => (input += chunk));
  process.stdin.on('end', () => {
    const asked = JSON.parse(input);
    process.stdout.write(JSON.stringify({
      boot: 'boot-1',
      processes: asked.map((one) => ({ pid: one.pid, answer: ${JSON.stringify(measure)}, started: 'the-start' })),
    }));
  });
} else if (words.includes('--end')) {
  if (endWords !== null) process.stderr.write('cernanto-agent: ' + endWords + '\\n');
  process.exitCode = endWords === null ? 0 : 1;
} else process.exit(3);
`,
  );
  return {
    data,
    said: () =>
      readFileSync(log, 'utf8')
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => JSON.parse(line) as string[]),
  };
}

test("the host this command recorded, still there after cernanto-agent's stop, is ended by cernanto-agent's word, at once under a reset and a term first under a plain stop, and cernanto-agent's stop is asked again after it; a host cernanto-agent cannot vouch for keeps the plane's data", async () => {
  const host = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  await once(host, 'spawn');
  const pid = String(host.pid);
  try {
    // A plain stop: `cernanto-agent`'s end with no word before the pid. A
    // host that lived through `cernanto-agent`'s stop may have started copies
    // after it, so `cernanto-agent`'s stop is asked once more after its end:
    // copies are stopped by their records only once their host is dead.
    const down = recordedHostPlane(host.pid ?? 0, 'same', undefined);
    const stopped: string[] = [];
    await stopNativeDev({ say: (line) => stopped.push(line), dataDir: down.data });
    assert.deepEqual(down.said(), [
      ['--stop'],
      ['--measure'],
      ['--end', pid, 'the-start', 'boot-1'],
      ['--stop'],
    ]);
    // A stop that keeps the data is the one that says so.
    assert.equal(stopped.at(-1), 'the local plane is stopped; its data is retained');
    rmSync(join(down.data, '..'), { recursive: true, force: true });

    // A reset has no grace: the end is asked at once, and the data leaves.
    const reset = recordedHostPlane(host.pid ?? 0, 'same', undefined);
    const words: string[] = [];
    await resetNativeDev({ say: (line) => words.push(line), dataDir: reset.data }, false);
    assert.deepEqual(reset.said(), [
      ['--stop', '--grace', '0'],
      ['--measure'],
      ['--end', '--at-once', pid, 'the-start', 'boot-1'],
      ['--stop', '--grace', '0'],
    ]);
    // The reset's stop says that the plane is stopped and nothing of
    // its data, which the reset then says was removed.
    assert.ok(words.includes('the local plane is stopped'), words.join('\n'));
    assert.ok(!words.some((line) => /retained/.test(line)), words.join('\n'));
    assert.ok(words.includes('the local plane data was removed'));
    rmSync(join(reset.data, '..'), { recursive: true, force: true });

    // `cernanto-agent` cannot vouch for the host: its end sends nothing and
    // fails in its own words, the reset fails with them, and nothing
    // of the plane's data is removed over a host that may still run.
    const unvouched = recordedHostPlane(
      host.pid ?? 0,
      'unknown',
      `the process ${pid} is there and no read tells whether it is the record's: nothing was sent`,
    );
    const kept: string[] = [];
    await assert.rejects(
      resetNativeDev({ say: (line) => kept.push(line), dataDir: unvouched.data }, false),
      new RegExp(
        `^Error: the local plane's host \\(pid ${pid}\\) could not be ended: the process ${pid} is there and no read tells whether it is the record's: nothing was sent; the plane's data is kept as it is$`,
      ),
    );
    assert.ok(existsSync(join(unvouched.data, 'journals/journal')), "the plane's data stays");
    assert.ok(!kept.includes('the local plane data was removed'));
    rmSync(join(unvouched.data, '..'), { recursive: true, force: true });
  } finally {
    host.kill('SIGKILL');
  }
});

test("a plane that still runs from a folder of 0.9.8 is measured and stopped by that folder's own cernanto-agent: the cli alone was upgraded, and dev down and dev reset both take it", async () => {
  const host = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  await once(host, 'spawn');
  const pid = String(host.pid);
  try {
    const down = recordedHostPlane(host.pid ?? 0, 'same', undefined, false, 'runtime/process');
    const stopped: string[] = [];
    await stopNativeDev({ say: (line) => stopped.push(line), dataDir: down.data });
    assert.deepEqual(down.said(), [
      ['--stop'],
      ['--measure'],
      ['--end', pid, 'the-start', 'boot-1'],
      ['--stop'],
    ]);
    assert.equal(stopped.at(-1), 'the local plane is stopped; its data is retained');
    rmSync(join(down.data, '..'), { recursive: true, force: true });

    const reset = recordedHostPlane(host.pid ?? 0, 'same', undefined, false, 'runtime/process');
    const words: string[] = [];
    await resetNativeDev({ say: (line) => words.push(line), dataDir: reset.data }, false);
    assert.deepEqual(reset.said(), [
      ['--stop', '--grace', '0'],
      ['--measure'],
      ['--end', '--at-once', pid, 'the-start', 'boot-1'],
      ['--stop', '--grace', '0'],
    ]);
    assert.ok(words.includes('the local plane data was removed'), words.join('\n'));
    rmSync(join(reset.data, '..'), { recursive: true, force: true });
  } finally {
    host.kill('SIGKILL');
  }
});

test("a record that names the host's pid and no start decides nothing here: cernanto-agent is asked, and while a process is at the pid the stop fails, the record goes on naming it and a reset removes nothing; once the pid is free the reset goes on", async () => {
  const host = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  await once(host, 'spawn');
  const pid = String(host.pid);
  const recorded = (data: string): unknown =>
    (JSON.parse(readFileSync(join(data, 'dev.json'), 'utf8')) as { pids?: { host?: number } }).pids
      ?.host;
  // What `cernanto-agent` says of a process it is handed with no start.
  const blockWords = `the process ${pid} is there and no read tells whether it is the record's: nothing was sent`;
  const refusal = new RegExp(
    `^Error: the local plane's host \\(pid ${pid}\\) could not be ended: ${blockWords} \\(this command's record of the host has no start to know it by: the stop goes on once no process is at the pid ${pid}\\); the plane's data is kept as it is$`,
  );
  const plane = recordedHostPlane(host.pid ?? 0, 'unknown', blockWords, true);
  try {
    // The reset: `cernanto-agent`'s stop found nothing of the plane, a process
    // is at the recorded pid, and nothing tells whose it is.
    const said: string[] = [];
    await assert.rejects(
      resetNativeDev({ say: (line) => said.push(line), dataDir: plane.data }, false),
      refusal,
    );
    assert.ok(existsSync(join(plane.data, 'journals/journal')), "the plane's data stays");
    assert.ok(!said.includes('the local plane data was removed'));
    assert.ok(!said.some((line) => line.includes('is stopped')), 'and nothing is called stopped');
    assert.equal(recorded(plane.data), host.pid, 'the record goes on naming the host');
    assert.doesNotThrow(() => process.kill(host.pid ?? 0, 0), 'the process was sent nothing');
    // The pid went to `cernanto-agent` with the start and the boot the record
    // has, which is none: `cernanto-agent`'s answer is the stop's.
    assert.deepEqual(
      plane.said().filter((words) => words.includes('--end')),
      [['--end', '--at-once', pid, '', '']],
    );

    // A plain stop the same.
    await assert.rejects(stopNativeDev({ say: () => undefined, dataDir: plane.data }), refusal);
    assert.equal(recorded(plane.data), host.pid);
    assert.deepEqual(
      plane
        .said()
        .filter((words) => words.includes('--end'))
        .at(-1),
      ['--end', pid, '', ''],
    );
  } finally {
    host.kill('SIGKILL');
    await once(host, 'exit');
  }

  // No process is at the pid any more: there is nothing to ask
  // `cernanto-agent` about, and the reset goes on.
  const asked = plane.said().filter((words) => words.includes('--end')).length;
  const words: string[] = [];
  await resetNativeDev({ say: (line) => words.push(line), dataDir: plane.data }, false);
  assert.ok(words.includes('the local plane data was removed'));
  assert.equal(existsSync(plane.data), false);
  assert.equal(plane.said().filter((line) => line.includes('--end')).length, asked);
  rmSync(join(plane.data, '..'), { recursive: true, force: true });
});

test('a plane another version of cernanto made is said as one and pointed at the reset: dev starts nothing over it, dev down keeps its data, dev reset removes it', async () => {
  const root = mkdtempSync(join(tmpdir(), 'cernanto-unread-'));
  const data = join(root, 'plane');
  const held = join(data, 'earlier/record');
  const lay = (record: string): void => {
    mkdirSync(join(data, 'earlier'), { recursive: true });
    writeFileSync(held, 'what the earlier plane held');
    writeFileSync(join(data, 'dev.json'), record);
  };
  // The record an earlier version wrote: its own version, its own fields.
  lay(JSON.stringify({ version: 2, id: 'an-earlier-plane', store: { port: 4222 } }));
  const fact =
    /^the local plane at .* was made by another version of cernanto \(its record is version 2; this one writes version 8\) and cannot be carried over/;
  const pointer = /; run cernanto dev reset to start the plane afresh$/;
  await assert.rejects(
    startNativeDev({ say: () => undefined, dataDir: data, releaseDir: root }),
    (error: Error) => fact.test(error.message) && pointer.test(error.message),
  );
  assert.ok(existsSync(held), 'a start touches nothing of it');
  // The stop says what stands and where to go, ends nothing of a plane
  // whose processes this version does not know, and keeps the data.
  const down: string[] = [];
  await stopNativeDev({ say: (line) => down.push(line), dataDir: data });
  assert.match(down[0] ?? '', fact);
  assert.match(down[0] ?? '', pointer);
  assert.equal(
    down.at(-1),
    'what of that plane still runs is not known to this version and is left as it is; its data is retained',
  );
  assert.ok(existsSync(held), 'a stop keeps its data');
  // The reset says what stands, without being pointed at itself, and
  // the data leaves.
  const reset: string[] = [];
  await resetNativeDev({ say: (line) => reset.push(line), dataDir: data }, false);
  assert.match(reset[0] ?? '', fact);
  assert.ok(!reset.some((line) => /run cernanto dev reset/.test(line)), reset.join('\n'));
  // What becomes of the data is said once, by the reset that removes it.
  assert.ok(
    reset.includes(
      'what of that plane still runs is not known to this version and is left as it is',
    ),
    reset.join('\n'),
  );
  assert.ok(!reset.some((line) => /retained/.test(line)), reset.join('\n'));
  assert.ok(reset.includes('the local plane data was removed'));
  assert.equal(existsSync(data), false);

  // A record that does not read as one goes the same road.
  lay('{ "version": 8, "id": ');
  await assert.rejects(
    startNativeDev({ say: () => undefined, dataDir: data, releaseDir: root }),
    (error: Error) =>
      /^the record of the local plane at .* cannot be read \(dev\.json\); run cernanto dev reset to start the plane afresh$/.test(
        error.message,
      ),
  );
  await resetNativeDev({ say: () => undefined, dataDir: data }, false);
  assert.equal(existsSync(data), false);
  rmSync(root, { recursive: true, force: true });
});

test('a reset asks the release that made a plane this cli does not read to stop it first: where the record still names a release that holds a cernanto-agent, that program is run with a stop of no grace before the data leaves; one that fails is said in its words, and a plain stop asks nothing of it', async () => {
  const root = mkdtempSync(join(tmpdir(), 'cernanto-maker-'));
  const data = join(root, 'plane');
  const asked = join(root, 'asked');
  // The plane of the release before: its own record, which names the
  // release folder its `cernanto-agent` stands in. The program notes what
  // it was asked and ends with the code a stop ends with.
  const lay = (code: number): void => {
    mkdirSync(join(data, 'earlier'), { recursive: true });
    writeFileSync(join(data, 'earlier/record'), 'what the earlier plane held');
    writeFileSync(
      join(data, 'dev.json'),
      JSON.stringify({
        version: 7,
        id: 'an-earlier-plane',
        release: root,
        ports: { gateway: 7434 },
      }),
    );
    mkdirSync(join(root, 'runtime/materialize/dist/agent'), { recursive: true });
    writeFileSync(
      join(root, 'runtime/materialize/dist/agent/bin.js'),
      `require('node:fs').appendFileSync(${JSON.stringify(asked)}, JSON.stringify(process.argv.slice(2)) + '\\n');
if (${String(code)} !== 0) process.stderr.write('cernanto-agent: the stop could not be said on the plane\\n');
process.exit(${String(code)});
`,
    );
  };
  const askedWords = (): string[][] =>
    existsSync(asked)
      ? readFileSync(asked, 'utf8')
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line) as string[])
      : [];

  // The release that made it stops it, and then the data leaves.
  lay(0);
  const stopped: string[] = [];
  await resetNativeDev({ say: (line) => stopped.push(line), dataDir: data }, false);
  assert.deepEqual(askedWords(), [['--stop', '--grace', '0']]);
  assert.ok(
    stopped.includes('the release that made that plane stopped what of it still ran'),
    stopped.join('\n'),
  );
  assert.ok(!stopped.some((line) => /is not known to this version/.test(line)), stopped.join('\n'));
  assert.equal(existsSync(data), false);

  // A stop that release could not make is said in its words, and the
  // reset goes on as it does where no such program stands: what still
  // runs is not known here, and the move of the folder tells the rest.
  rmSync(asked, { force: true });
  lay(1);
  const failed: string[] = [];
  await resetNativeDev({ say: (line) => failed.push(line), dataDir: data }, false);
  assert.deepEqual(askedWords(), [['--stop', '--grace', '0']]);
  assert.ok(
    failed.includes(
      'the release that made that plane could not stop it: the stop could not be said on the plane',
    ),
    failed.join('\n'),
  );
  assert.ok(
    failed.includes(
      'what of that plane still runs is not known to this version and is left as it is',
    ),
    failed.join('\n'),
  );
  assert.equal(existsSync(data), false);

  // A plain stop keeps that plane's data and asks nothing of its
  // release: the reset is the one verb that takes such a plane away.
  rmSync(asked, { force: true });
  lay(0);
  const down: string[] = [];
  await stopNativeDev({ say: (line) => down.push(line), dataDir: data });
  assert.deepEqual(askedWords(), []);
  assert.equal(
    down.at(-1),
    'what of that plane still runs is not known to this version and is left as it is; its data is retained',
  );
  assert.ok(existsSync(join(data, 'earlier/record')));
  rmSync(root, { recursive: true, force: true });
});

/** Makes a folder one the system will not let be moved, by the
 * machine's own answer: where files have no modes a live process that
 * stands in a folder under it holds it, as a copy of a plane stands in
 * its version's folder, and elsewhere the folder it stands in is
 * closed to changes. Answers the word that lets it go. */
async function unmovable(folder: string, under: string): Promise<() => Promise<void>> {
  if (hasUsers) {
    const parent = join(folder, '..');
    chmodSync(parent, 0o555);
    return () => {
      chmodSync(parent, 0o755);
      return Promise.resolve();
    };
  }
  // The process holds the folder it stands in once it runs, which is
  // later than its start: its own word says that it does.
  const holder = spawn(
    process.execPath,
    ['-e', "process.stdout.write('stands\\n'); setInterval(() => {}, 1000)"],
    { cwd: under, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true },
  );
  await once(holder.stdout, 'data');
  return async () => {
    const left = once(holder, 'exit');
    holder.kill();
    await left;
  };
}

test("a reset that cannot move the plane's folder says so in words and removes nothing: the system's answer is named with what most likely holds the folder and the way out, and the same reset removes the plane once nothing holds it", async (t) => {
  // An account that may change any folder is refused no move.
  if (process.getuid?.() === 0) {
    t.skip('root moves a folder whatever its mode');
    return;
  }
  const root = mkdtempSync(join(tmpdir(), 'cernanto-held-'));
  const data = join(root, 'plane');
  const held = join(data, 'versions/one/held');
  mkdirSync(join(data, 'versions/one'), { recursive: true });
  writeFileSync(held, 'what the earlier plane held');
  // A plane another version made: this cli stops nothing of it, so a
  // process of it may still run from its folder when the reset comes.
  writeFileSync(join(data, 'dev.json'), JSON.stringify({ version: 2, id: 'an-earlier-plane' }));
  // What an earlier reset kept beside the plane: a purge removes it too,
  // and only once the plane itself has left.
  const kept = `${data}.kept.sqlite`;
  writeFileSync(kept, 'the settings and logins an earlier reset kept');
  const letGo = await unmovable(data, join(data, 'versions/one'));
  const words: string[] = [];
  try {
    await assert.rejects(
      resetNativeDev({ say: (line) => words.push(line), dataDir: data }, false, { purge: true }),
      (error: Error) => {
        assert.match(
          error.message,
          /^the folder of the local plane at .* could not be moved away to be removed \(the system answered E(PERM|ACCES|BUSY)\): /,
        );
        assert.match(error.message, /a copy that plane left running/);
        assert.match(
          error.message,
          /; nothing was removed: end what still runs from that folder \(or restart the machine\), then run cernanto dev reset again$/,
        );
        return true;
      },
    );
    assert.ok(existsSync(held), "the plane's data stays");
    assert.ok(existsSync(kept), 'and so does what an earlier reset kept: nothing was removed');
    assert.ok(
      !words.some((line) => line.startsWith('the local plane data was removed')),
      words.join('\n'),
    );
  } finally {
    await letGo();
  }
  await resetNativeDev({ say: () => undefined, dataDir: data }, false, { purge: true });
  assert.equal(existsSync(data), false);
  assert.equal(existsSync(kept), false, 'the purge removed what was kept, with the plane');
  rmSync(root, { recursive: true, force: true });
});

test('the local plane starts for the local context alone: under a named context a refused loopback plane is the answer, and no plane comes up beside it', async () => {
  // A port nothing listens on, and a home of the test's own for the contexts.
  const port = await new Promise<number>((resolve) => {
    const probe = createTcpServer();
    probe.listen(0, '127.0.0.1', () => {
      const { port: free } = probe.address() as AddressInfo;
      probe.close(() => {
        resolve(free);
      });
    });
  });
  const home = mkdtempSync(join(tmpdir(), 'cern-plane-start-'));
  const previous = { HOME: process.env['HOME'], USERPROFILE: process.env['USERPROFILE'] };
  Object.assign(process.env, homeEnvironment(home));
  const baseUrl = `http://127.0.0.1:${String(port)}`;
  try {
    // A server's cli: logged in to its own plane under a name of its own.
    saveContext('plane', { server: baseUrl, token: 'operator' });
    startLocalPlaneWhenNeeded();
    await assert.rejects(
      planeFetch({ baseUrl, token: 'operator' }, `${baseUrl}/healthz`),
      /not running/,
    );
    assert.equal(existsSync(join(home, '.cernanto', 'dev')), false, 'no plane was started');
  } finally {
    whenLoopbackDown(undefined);
    if (previous.HOME === undefined) delete process.env.HOME;
    else process.env.HOME = previous.HOME;
    if (previous.USERPROFILE === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = previous.USERPROFILE;
    rmSync(home, { recursive: true, force: true });
  }
});

test("the release's packages land from the real folder behind a view's linked tree", () => {
  const root = mkdtempSync(join(tmpdir(), 'cernanto-release-view-'));
  try {
    // The installed runtime's platform package: the marker beside the
    // agent tree, as a pack of a release lays it.
    const platform = join(root, 'platform');
    mkdirSync(join(platform, 'cernanto'), { recursive: true });
    writeFileSync(join(platform, 'cernanto.json'), '{"folders":["cernanto"]}\n');
    // The view the dev verb lays: one link per part.
    const view = join(root, 'view');
    mkdirSync(view);
    symlinkSync(join(platform, 'cernanto'), join(view, 'cernanto'), 'junction');
    assert.equal(releaseWorkspace(view), realpathSync(platform));
    // The tree is its own workspace, and a release without the tree
    // answers its root.
    assert.equal(releaseWorkspace(platform), realpathSync(platform));
    assert.equal(releaseWorkspace(join(root, 'nowhere')), join(root, 'nowhere'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the platform is up once each agent's newest version is active and runs what the plane holds of it: an agent being replaced is waited for, by its package and by its modules', and no composition is waited for while the plane says a pin is stale", () => {
  const entry = (agentId: string, digest: string, more: Record<string, unknown> = {}) => ({
    namespace: 'cernanto',
    agentId,
    digest,
    functions: [],
    uses: [],
    type: 'task' as const,
    ...more,
  });
  const version = (
    agentId: string,
    number: number,
    digest: string,
    status: 'pending' | 'active' | 'draining',
    composition?: Record<string, string>,
  ) => ({
    namespace: 'cernanto',
    agentId,
    version: number,
    port: 20000 + number,
    digest,
    status,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...(composition === undefined ? {} : { composition }),
  });
  const agents = [
    entry('cernanto/api', 'sha256:api-2'),
    entry('cernanto/controller', 'sha256:controller-1'),
    entry('cernanto/controller/state', 'sha256:state-1', { type: 'module' }),
    entry('cernanto/assistant', 'sha256:assistant-1', { type: 'interface' }),
    entry('cernanto/host', 'sha256:host-2', { type: 'job' }),
    entry('cernanto/naming-standalone', 'sha256:naming-1', { form: 'standalone' }),
  ];
  const settled = [
    version('cernanto/api', 2, 'sha256:api-2', 'active'),
    version('cernanto/controller', 1, 'sha256:controller-1', 'active', {
      'cernanto/controller/state': 'sha256:state-1',
    }),
    // The host job runs the package it was started from: no landing
    // replaces it, so an entry that moved under it is not waited for.
    version('cernanto/host', 1, 'sha256:host-1', 'active'),
    version('cernanto/naming-standalone', 1, 'sha256:naming-0', 'active'),
  ];
  // The plane's judgment of the pins, as its view carries it: every
  // pin matches the contract the plane holds.
  const conditions = [
    {
      type: 'ContractsCompatible',
      status: 'True' as const,
      reason: 'Compatible',
      message: 'every dependency pin matches',
    },
  ];
  assert.deepEqual(pendingPlatform({ agents, versions: settled, conditions }), []);

  // A landing just replaced the API's package and the pass that plans
  // its version has not run: the one version there is active, on the
  // package of before.
  const landed = settled.map((one) =>
    one.agentId === 'cernanto/api' ? version('cernanto/api', 1, 'sha256:api-1', 'active') : one,
  );
  assert.deepEqual(pendingPlatform({ agents, versions: landed, conditions }), ['cernanto/api']);

  // The version of the new package is on its way beside the one being
  // replaced, which still answers: the agent is waited for.
  const rolling = [...landed, version('cernanto/api', 2, 'sha256:api-2', 'pending')];
  assert.deepEqual(pendingPlatform({ agents, versions: rolling, conditions }), ['cernanto/api']);
  // It took the old one's place, which is leaving.
  const rolled = [...settled, version('cernanto/api', 1, 'sha256:api-1', 'draining')];
  assert.deepEqual(pendingPlatform({ agents, versions: rolled, conditions }), []);

  // A module's package moved: the agent that composes it is waited for
  // until its newest version composes the module the plane holds now.
  const moved = agents.map((one) =>
    one.agentId === 'cernanto/controller/state'
      ? entry('cernanto/controller/state', 'sha256:state-2', { type: 'module' })
      : one,
  );
  assert.deepEqual(pendingPlatform({ agents: moved, versions: settled, conditions }), [
    'cernanto/controller',
  ]);
  const recomposed = [
    ...settled,
    version('cernanto/controller', 2, 'sha256:controller-1', 'active', {
      'cernanto/controller/state': 'sha256:state-2',
    }),
  ];
  assert.deepEqual(pendingPlatform({ agents: moved, versions: recomposed, conditions }), []);

  // An agent with no version, and the host job with none active, are
  // waited for; a module and an interface run nothing and never are.
  assert.deepEqual(pendingPlatform({ agents, versions: [], conditions }), [
    'cernanto/api',
    'cernanto/controller',
    'cernanto/host',
    'cernanto/naming-standalone',
  ]);

  // The module moved its contract under an agent that still pins the
  // old one: the plane gives that agent no new version and says a pin
  // is stale, so the start waits for no composition, which would never
  // come. A package that a landing replaced is waited for all the same.
  const stale = [
    {
      type: 'ContractsCompatible',
      status: 'False' as const,
      reason: 'StalePins',
      message:
        '1 stale: cernanto/controller pins cernanto/controller/state at 11111111; deployed is 22222222: recompile cernanto/controller, or promote cernanto/controller/state first',
    },
  ];
  assert.deepEqual(pendingPlatform({ agents: moved, versions: settled, conditions: stale }), []);
  assert.deepEqual(pendingPlatform({ agents: moved, versions: landed, conditions: stale }), [
    'cernanto/api',
  ]);
});

test('a plane that is up is told with its address, its UI and how it is parked', () => {
  assert.deepEqual(upWords({ baseUrl: 'http://127.0.0.1:7434', token: undefined }), [
    'the local plane is up: http://127.0.0.1:7434',
    'open its UI in a browser: http://127.0.0.1:7434/ (or: cernanto ui)',
    'park it with: cernanto dev down',
  ]);
  // A plane on another port names that port in both lines.
  const [up, ui] = upWords({ baseUrl: 'http://127.0.0.1:8123', token: 'cern_op_token' });
  assert.equal(up, 'the local plane is up: http://127.0.0.1:8123');
  assert.equal(ui, 'open its UI in a browser: http://127.0.0.1:8123/ (or: cernanto ui)');
  // A script that waits for the plane reads the first line by these words.
  assert.match(up, /^the local plane is up: /);
});

test('first dev introduces CLI commands and the UI, later starts identify the live gateway and assistant', () => {
  const url = 'http://127.0.0.1:8123';
  assert.deepEqual(readyWords('1.2.3', url, 'Claude Code', true).split('\n'), [
    '',
    'Cernanto is ready!',
    '',
    '  Compile an agent    cernanto compile <agent>',
    '  Deploy an agent     cernanto deploy <agent>',
    '  Call an agent       cernanto call <agent> <function>',
    '  Open the web UI     cernanto ui',
    '  Stop the runtime    cernanto dev down',
    '',
    '  Gateway             http://127.0.0.1:8123',
  ]);
  assert.deepEqual(readyWords('1.2.3', url, 'Claude Code', false).split('\n'), [
    'Cernanto 1.2.3 is ready.',
    'Gateway    http://127.0.0.1:8123',
    'Assistant  Claude Code (verified)',
  ]);
});
