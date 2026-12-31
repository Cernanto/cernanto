// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import {
  readdirSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  CernantoError,
  composePackageManifest,
  readCernPackage,
  writeCernPackage,
} from '@cernanto/package-format';

import type { ShipEntryWire, TraceRecord } from '../gateway/types.gen.js';
import { asHome } from '../home.fixture.js';
import { classifyTarget, deployAction, fetchIntoTree } from './deploy.js';
import type { DeployPlane } from './deploy.js';
import { fakeCompileClient, responseOf } from './plane.fixture.js';
import type { FakePlane } from './plane.fixture.js';
// The tables render this machine's time; the proof reads them in utc.
process.env['TZ'] = 'UTC';

const sourceOf = (name: string): string => `# ${name}\n\n\nDoes its thing.\n`;

function packageOf(name: string, type: 'task' | 'worker' = 'task', verifiedAt?: string): Buffer {
  const source = sourceOf(name);
  const contract = 'export declare function run(): Promise<void>;\n';
  return writeCernPackage({
    manifest: composePackageManifest({
      name,
      version: '1.2.0',
      type,
      source,
      contract,
      functions: ['run'],
      provenance: verifiedAt === undefined ? {} : { verified: { at: verifiedAt } },
    }),
    source,
    contract,
    code: { 'index.ts': Buffer.from('export async function run() {}\n') },
    tests: {},
    files: {},
    openapi: {},
    mcp: {},
  });
}

/** The plane a deploy asks, over the compile fixture: the plane's entries
 * and a call's read beside it. */
function planeOf(script: Parameters<typeof fakeCompileClient>[0]): DeployPlane {
  return {
    ...fakeCompileClient(script),
    entries: () => Promise.resolve([]),
    call: (callId: string) => Promise.resolve({ call: { callId }, records: [], calls: [] }),
  } as unknown as DeployPlane;
}

/** The plane a deploy asks, with the plane's agents a landing leaves: an entry
 * per landed package, composed from its manifest as the plane composes
 * it. */
function landingPlaneOf(script: Parameters<typeof fakeCompileClient>[0]): {
  plane: DeployPlane;
  fake: FakePlane;
} {
  const fake = fakeCompileClient(script);
  const entries = (): Promise<ShipEntryWire[]> =>
    Promise.resolve(
      fake.landings.flatMap(({ body }) => {
        const targets = body.targets ?? (body.target === undefined ? [] : [body.target]);
        return targets.flatMap((target) => {
          const bytes = fake.store.get(target);
          if (bytes === undefined) return [];
          const { manifest, contract } = readCernPackage(bytes);
          const verified = manifest.provenance.verified;
          return [
            {
              agentId: manifest.name,
              digest: target,
              functions: manifest.functions,
              uses: Object.keys(manifest.uses),
              type: manifest.type,
              ...(contract === undefined ? {} : { contract }),
              ...(verified === undefined ? {} : { verified: { at: verified.at } }),
            },
          ];
        });
      }),
    );
  const plane = {
    ...fake,
    entries,
    call: (callId: string) => Promise.resolve({ call: { callId }, records: [], calls: [] }),
  } as unknown as DeployPlane;
  return { plane, fake };
}

/** A workspace with one agent whose verified package is current for
 * its source, so a deploy lands it as it is. */
function workspaceWithCurrent(agentId: string): string {
  const root = mkdtempSync(join(tmpdir(), 'deploy-landed-'));
  const [folder, name] = agentId.split('/') as [string, string];
  mkdirSync(join(root, folder, '.cern'), { recursive: true });
  writeFileSync(join(root, folder, `${name}.cern.md`), sourceOf(agentId));
  writeFileSync(
    join(root, folder, '.cern', `${name}.cern`),
    packageOf(agentId, 'task', '2026-08-21T10:00:00Z'),
  );
  return root;
}

test("a deploy target is the workspace's own agent, a registry reference, or a package file", () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-target-'));
  mkdirSync(join(root, 'ops'), { recursive: true });
  writeFileSync(join(root, 'ops', 'greeter.cern.md'), '# Greeter\n');
  assert.deepEqual(classifyTarget('ops/greeter', root), { kind: 'own', agentId: 'ops/greeter' });
  assert.deepEqual(classifyTarget('ops/greeter.cern.md', root), {
    kind: 'own',
    agentId: 'ops/greeter',
  });
  // A version makes a registry reference; a plain id with no source here
  // is looked up in the registry too (local first, then the registry).
  assert.deepEqual(classifyTarget('acme/mailer@^2', root), {
    kind: 'registry',
    ref: 'acme/mailer@^2',
  });
  assert.deepEqual(classifyTarget('acme/mailer', root), { kind: 'registry', ref: 'acme/mailer' });
  assert.deepEqual(classifyTarget('../shared/mailer.cern', root), {
    kind: 'file',
    path: '../shared/mailer.cern',
  });
});

test("a package file is kept in the workspace root's .cern folder and named; one of your own agent is refused", async () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-file-'));
  const shared = mkdtempSync(join(tmpdir(), 'deploy-shared-'));
  const file = join(shared, 'mailer.cern');
  writeFileSync(file, packageOf('acme/mailer'));
  const lines: string[] = [];
  const agentId = await fetchIntoTree({ kind: 'file', path: file }, root, (line) =>
    lines.push(line),
  );
  assert.equal(agentId, 'acme/mailer');
  const kept = join(root, '.cern', 'acme--mailer.cern');
  assert.ok(existsSync(kept));
  assert.equal(readFileSync(kept).toString('hex'), readFileSync(file).toString('hex'));
  assert.match(lines.join(''), /^acme\/mailer 1\.2\.0 from .*mailer\.cern, kept at /);
  // An id with a source in this workspace has one road, its source.
  mkdirSync(join(root, 'acme'), { recursive: true });
  writeFileSync(join(root, 'acme', 'mailer.cern.md'), '# Mailer\n');
  await assert.rejects(
    fetchIntoTree({ kind: 'file', path: file }, root, () => undefined),
    /acme\/mailer already exists here as your local agent \(its source is in this workspace\); deploy it from the source: cernanto deploy acme\/mailer/,
  );
});

test("a foreign package has a file of its own: two agents never share one, and a local agent's package stands", async () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-foreign-'));
  const shared = mkdtempSync(join(tmpdir(), 'deploy-shared-'));
  // A local agent at the root, whose package lives in the root's .cern
  // folder beside the foreign ones.
  mkdirSync(join(root, '.cern'), { recursive: true });
  writeFileSync(join(root, 'acme-tool.cern.md'), sourceOf('acme-tool'));
  const local = packageOf('acme-tool');
  writeFileSync(join(root, '.cern', 'acme-tool.cern'), local);
  for (const name of ['acme/tool', 'a/b-c', 'a-b/c']) {
    const file = join(shared, `${name.replaceAll('/', '_')}.cern`);
    writeFileSync(file, packageOf(name));
    assert.equal(await fetchIntoTree({ kind: 'file', path: file }, root, () => undefined), name);
  }
  assert.equal(
    readFileSync(join(root, '.cern', 'acme-tool.cern')).toString('hex'),
    local.toString('hex'),
    "the local agent's package is as it was",
  );
  for (const kept of ['acme--tool.cern', 'a--b-c.cern', 'a-b--c.cern']) {
    assert.ok(existsSync(join(root, '.cern', kept)), kept);
  }
  // A source at the root that owns the very file is told so, in words.
  writeFileSync(join(root, 'acme--mailer.cern.md'), '# Mailer\n');
  const mailer = join(shared, 'mailer.cern');
  writeFileSync(mailer, packageOf('acme/mailer'));
  await assert.rejects(
    fetchIntoTree({ kind: 'file', path: mailer }, root, () => undefined),
    /acme\/mailer would be kept at .*acme--mailer\.cern, where the package of your local agent .*acme--mailer\.cern\.md lives/,
  );
});

test('a deploy from a home folder is refused before the plane is asked or a file is kept', async () => {
  const home = mkdtempSync(join(tmpdir(), 'deploy-home-'));
  mkdirSync(join(home, 'examples', '.cern'), { recursive: true });
  writeFileSync(join(home, 'examples', 'counter.cern.md'), sourceOf('counter'));
  writeFileSync(join(home, 'examples', '.cern', 'counter.cern'), packageOf('examples/counter'));
  const shared = mkdtempSync(join(tmpdir(), 'deploy-shared-'));
  const file = join(shared, 'mailer.cern');
  writeFileSync(file, packageOf('acme/mailer'));
  // A plane that fails the proof at its first word.
  const asked: string[] = [];
  const client = new Proxy(
    {},
    {
      get: (_target, word) => {
        asked.push(String(word));
        throw new Error(`the plane was asked: ${String(word)}`);
      },
    },
  ) as unknown as DeployPlane;
  const seams = { agentsRoot: home, client };
  await asHome(home, async () => {
    // An agent of the folder by its id, a source run again from nothing,
    // the folder whole, and a package to keep: none is read or kept.
    for (const [targets, flags] of [
      [['examples/counter'], {}],
      [['examples/counter'], { recompile: true }],
      [[], {}],
      [[file], {}],
    ] as const) {
      await assert.rejects(
        deployAction([...targets], flags, seams),
        /is your home folder\. Cernanto reads the entire workspace, so it cannot use this folder without a workspace marker\. Create a folder for your agents and run the command there\./,
        JSON.stringify(targets),
      );
    }
  });
  assert.deepEqual(asked, []);
  assert.ok(!existsSync(join(home, '.cern')), 'nothing is kept in the home folder');
});

test('a flag for the compiler is refused on a package before anything is fetched or written', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-dry-'));
  const shared = mkdtempSync(join(tmpdir(), 'deploy-shared-'));
  const file = join(shared, 'external.cern');
  writeFileSync(file, packageOf('acme/external'));
  await assert.rejects(
    deployAction([file], { recompile: true }, { agentsRoot: root }),
    /--recompile applies to an agent compiled from its source; .*external\.cern is a package and lands as it is: deploy it without --recompile/,
  );
  await assert.rejects(
    deployAction(['acme/mailer@^2'], { recompile: true, newContract: true }, { agentsRoot: root }),
    /--recompile, --new-contract apply to an agent compiled from its source; acme\/mailer@\^2 is a package/,
  );
  assert.ok(!existsSync(join(root, '.cern')), 'the workspace is as it was');
});

test("under -o json the output is the one document, and the deploy's lines ride the error stream", async () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-json-'));
  mkdirSync(join(root, 'ops'), { recursive: true });
  writeFileSync(join(root, 'ops', 'greeter.cern.md'), sourceOf('ops/greeter'));
  const run = async (output: string | undefined): Promise<{ out: string; err: string }> => {
    const out: string[] = [];
    const err: string[] = [];
    await deployAction(
      ['ops/greeter'],
      { ...(output === undefined ? {} : { output }) },
      {
        client: planeOf({ callId: 'inv-json', doneAfter: 1, response: responseOf() }),
        agentsRoot: root,
        stdout: (text) => out.push(text),
        stderr: (text) => err.push(text),
        assistant: () => Promise.resolve(),
        asks: {},
      },
    );
    return { out: out.join(''), err: err.join('') };
  };
  const json = await run('json');
  const report = JSON.parse(json.out) as { status: string; entries: { agentId: string }[] };
  assert.equal(report.status, 'ok');
  assert.equal(report.entries[0]?.agentId, 'ops/greeter');
  assert.match(json.err, /ops\/greeter: no package in the tree; compiling it/);
  assert.match(json.err, /deployed ops\/greeter: sha256:abc/);
  // A person's deploy reads the same lines on the output.
  const spoken = await run(undefined);
  assert.match(spoken.out, /deployed ops\/greeter: sha256:abc/);
  assert.equal(spoken.err, '');
});

test('a package that lands as it is ends as a compiled one does: its deployed line and its card', async () => {
  const root = workspaceWithCurrent('ops/echo');
  const run = async (output: string | undefined): Promise<{ out: string; err: string }> => {
    const { plane, fake } = landingPlaneOf({ callId: 'inv-landed', doneAfter: 1 });
    const out: string[] = [];
    const err: string[] = [];
    await deployAction(['ops/echo'], output === undefined ? {} : { output }, {
      client: plane,
      agentsRoot: root,
      stdout: (text) => out.push(text),
      stderr: (text) => err.push(text),
      assistant: () => Promise.resolve(),
      asks: {},
    });
    assert.equal(fake.submitted.length, 0, 'a landing compiles nothing');
    return { out: out.join(''), err: err.join('') };
  };
  const spoken = await run(undefined);
  assert.match(
    spoken.out,
    /^landed ops\/echo 1\.2\.0 \(sha256:[0-9a-f]+\.\.\.\)\nlanded 1 package; nothing to compile\ndeployed ops\/echo: sha256:[0-9a-f]{64}\n\n/,
  );
  assert.match(
    spoken.out,
    / {3}ops\/echo {3}.* {3}deployed {3}verified live 2026-08-21 10:00:00\n/,
  );
  assert.match(spoken.out, /\n {2}call it: cernanto call ops\/echo run\n/);
  assert.equal(spoken.err, '');
  // Under -o json the output is the one document; the deployed line
  // rides the error stream and the card stays off, as after a compile.
  const json = await run('json');
  const document = JSON.parse(json.out) as { status: string; landed: { agentId: string }[] };
  assert.equal(document.status, 'ok');
  assert.deepEqual(
    document.landed.map((one) => one.agentId),
    ['ops/echo'],
  );
  assert.match(json.err, /\ndeployed ops\/echo: sha256:[0-9a-f]{64}\n$/);
  assert.doesNotMatch(json.err, /call it:/);
});

test('a deploy that names no agent lands the workspace and ends on its landed lines', async () => {
  const root = workspaceWithCurrent('ops/echo');
  const { plane, fake } = landingPlaneOf({ callId: 'inv-workspace', doneAfter: 1 });
  const out: string[] = [];
  await deployAction(
    [],
    {},
    {
      client: plane,
      agentsRoot: root,
      stdout: (text) => out.push(text),
      stderr: () => undefined,
      assistant: () => Promise.resolve(),
      asks: {},
    },
  );
  assert.equal(fake.submitted.length, 0);
  assert.match(
    out.join(''),
    /^landed ops\/echo 1\.2\.0 \(sha256:[0-9a-f]+\.\.\.\)\nlanded 1 package; nothing to compile\n$/,
  );
});

test("a namespace the plane does not have is the plane's to refuse before anything lands or compiles: the deploy ends in the plane's own words", async () => {
  // The plane refuses the read of a namespace it does not list, and a
  // landing into it too. A refused landing is otherwise handed to the
  // compile, which would compile the agent and be refused at its ship.
  const refusal = new CernantoError({
    kind: 'terminal',
    message: 'no namespace "staging" on this plane: cernanto namespace create staging',
  });
  const root = workspaceWithCurrent('ops/echo');
  const { plane, fake } = landingPlaneOf({ callId: 'inv-refused', doneAfter: 1 });
  const landed: unknown[] = [];
  const refusing = {
    ...plane,
    entries: () => Promise.reject(refusal),
    land: (body: unknown) => {
      landed.push(body);
      return Promise.reject(refusal);
    },
  } as unknown as DeployPlane;
  const out: string[] = [];
  await assert.rejects(
    deployAction(
      ['ops/echo'],
      {},
      {
        client: refusing,
        agentsRoot: root,
        stdout: (text) => out.push(text),
        stderr: () => undefined,
        assistant: () => Promise.resolve(),
        asks: {},
      },
    ),
    /^CernantoError: no namespace "staging" on this plane: cernanto namespace create staging$/,
  );
  assert.deepEqual(landed, [], 'nothing was landed');
  assert.equal(fake.submitted.length, 0, 'no compile was submitted');
  assert.doesNotMatch(out.join(''), /compiling it/);
  // A plane that could not be read just now refuses nothing here: the
  // deploy goes on, and its landing meets the plane.
  const away = {
    ...plane,
    entries: () =>
      Promise.reject(
        new CernantoError({ kind: 'target-unavailable', message: 'the plane answered 504' }),
      ),
  } as unknown as DeployPlane;
  const lines: string[] = [];
  await deployAction(
    ['ops/echo'],
    {},
    {
      client: away,
      agentsRoot: root,
      stdout: (text) => lines.push(text),
      stderr: () => undefined,
      assistant: () => Promise.resolve(),
      asks: {},
    },
  );
  assert.match(lines.join(''), /landed 1 package; nothing to compile/);
});

test('one deploy ends once for everything it shipped: the landed agent, then the compiled one', async () => {
  const root = workspaceWithCurrent('ops/echo');
  writeFileSync(join(root, 'ops', 'greeter.cern.md'), sourceOf('ops/greeter'));
  const { plane, fake } = landingPlaneOf({
    callId: 'inv-mixed',
    doneAfter: 1,
    response: responseOf(),
  });
  const out: string[] = [];
  await deployAction(
    ['ops/greeter', 'ops/echo'],
    {},
    {
      client: plane,
      agentsRoot: root,
      stdout: (text) => out.push(text),
      stderr: () => undefined,
      assistant: () => Promise.resolve(),
      asks: {},
    },
  );
  const said = out.join('');
  assert.equal(fake.submitted.length, 1, 'the compile takes the agent with no package');
  // The log names the landed package by its version and digest once,
  // and explains the first compile once.
  assert.equal(said.match(/landed ops\/echo 1\.2\.0 /g)?.length, 1, said);
  assert.equal(said.match(/no package in the tree/g)?.length, 1, said);
  // The landed agent ends on its card, the compiled one, which the fake
  // plane cannot describe, on its deployed line alone.
  const ending = said.slice(said.indexOf('\n\n') + 2);
  assert.match(
    ending,
    /^[\s\S]*\n {2}call it: cernanto call ops\/echo run\n\ndeployed ops\/greeter: sha256:abc\S*\n$/,
  );
});

test('--follow follows a worker whose current package lands with no compile', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-follow-'));
  mkdirSync(join(root, 'jobs', '.cern'), { recursive: true });
  writeFileSync(join(root, 'jobs', 'tick.cern.md'), sourceOf('jobs/tick'));
  writeFileSync(join(root, 'jobs', '.cern', 'tick.cern'), packageOf('jobs/tick', 'worker'));
  // The run the landing starts: its begin and its end, as the stream
  // delivers them.
  const at = new Date().toISOString();
  const base = { agentId: 'jobs/tick', callId: 'jobs_tick:20002:k-run', at };
  const stream = [
    { ...base, seq: 0, kind: 'begin', of: 'function', function: 'run' },
    { ...base, seq: 0, kind: 'function', function: 'run', durationMs: 5 },
  ] as unknown as TraceRecord[];
  const client = planeOf({ callId: 'inv-follow', doneAfter: 1, stream });
  const out: string[] = [];
  const exits: number[] = [];
  await deployAction(
    ['jobs/tick'],
    { follow: true },
    {
      client,
      agentsRoot: root,
      stdout: (text) => out.push(text),
      stderr: () => undefined,
      assistant: () => Promise.resolve(),
      asks: {},
      exit: (code) => exits.push(code),
    },
  );
  const said = out.join('');
  assert.match(said, /landed 1 package; nothing to compile/);
  // The followed run ended well: the deploy ends the process, 0.
  assert.deepEqual(exits, [0]);
  assert.match(said, /following jobs\/tick live/);
  assert.match(said, /jobs\/tick finished {3}trace: cernanto trace jobs_tick:20002:k-run/);
  assert.equal((client as unknown as { submitted: unknown[] }).submitted.length, 0);
});

test('--follow of a worker whose traces are off says so and waits for no run it cannot see', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-follow-'));
  mkdirSync(join(root, 'jobs', '.cern'), { recursive: true });
  writeFileSync(join(root, 'jobs', 'tick.cern.md'), sourceOf('jobs/tick'));
  writeFileSync(join(root, 'jobs', '.cern', 'tick.cern'), packageOf('jobs/tick', 'worker'));
  // The plane tells no record of the worker: its traces are off.
  const client = {
    ...planeOf({ callId: 'inv-follow-off', doneAfter: 1, stream: [] }),
    ls: () =>
      Promise.resolve({ agents: [{ agentId: 'jobs/tick', type: 'worker', traces: 'off' }] }),
  } as unknown as DeployPlane;
  const out: string[] = [];
  const exits: number[] = [];
  await deployAction(
    ['jobs/tick'],
    { follow: true },
    {
      client,
      agentsRoot: root,
      stdout: (text) => out.push(text),
      stderr: () => undefined,
      assistant: () => Promise.resolve(),
      asks: {},
      exit: (code) => exits.push(code),
    },
  );
  const said = out.join('');
  assert.match(said, /landed 1 package; nothing to compile/);
  assert.match(
    said,
    /not followed: the traces of jobs\/tick are off, so nothing of its calls is stored; turn them on with: cernanto traces jobs\/tick on\n/,
  );
  assert.doesNotMatch(said, /following jobs\/tick live|nothing to follow/);
  assert.deepEqual(exits, [], 'no followed run ended the process: the deploy ends by itself');
});

test("a named worker's deploy runs its program again when its agent did not roll, and --follow follows that run", async () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-follow-'));
  mkdirSync(join(root, 'jobs', '.cern'), { recursive: true });
  writeFileSync(join(root, 'jobs', 'tick.cern.md'), sourceOf('jobs/tick'));
  writeFileSync(join(root, 'jobs', '.cern', 'tick.cern'), packageOf('jobs/tick', 'worker'));
  const at = new Date().toISOString();
  const base = { agentId: 'jobs/tick', callId: 'jobs_tick:20003:k-run', at };
  const stream = [
    { ...base, seq: 0, kind: 'begin', of: 'function', function: 'run' },
    { ...base, seq: 0, kind: 'function', function: 'run', durationMs: 5 },
  ] as unknown as TraceRecord[];
  const started: string[] = [];
  const client = {
    ...planeOf({ callId: 'inv-follow-2', doneAfter: 1, stream }),
    // The plane's agents do not move: the package landed as it was, and the
    // worker's program had ended.
    versions: () => Promise.resolve([{ agentId: 'jobs/tick', version: 1 }]),
    agentStart: (agentId: string) => {
      started.push(agentId);
      return Promise.resolve({});
    },
  } as unknown as DeployPlane;
  const out: string[] = [];
  const exits: number[] = [];
  await deployAction(
    ['jobs/tick'],
    { follow: true },
    {
      client,
      agentsRoot: root,
      stdout: (text) => out.push(text),
      stderr: () => undefined,
      assistant: () => Promise.resolve(),
      asks: {},
      exit: (code) => exits.push(code),
    },
  );
  const said = out.join('');
  assert.match(said, /jobs\/tick is unchanged; running its program again/);
  assert.deepEqual(started, ['jobs/tick']);
  assert.deepEqual(exits, [0]);
});

test('URL-only deploy compiles the imported source without uploading or changing the local workspace', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-url-'));
  writeFileSync(join(root, 'private.txt'), 'must stay local');
  const { fake, plane } = landingPlaneOf({
    callId: 'import-source',
    doneAfter: 1,
    response: responseOf({
      entries: [{ agentId: 'demo', digest: 'sha256:abc', functions: ['run'], uses: [] }],
      agents: [{ agentId: 'demo', status: 'compiled', attempts: 1, triageCount: 0, costUsd: 0 }],
    }),
  });
  const text = sourceOf('demo');
  const url = 'http://files.example.org/demo.cern.md?rev=1';
  plane.importFile = (link, target) => {
    assert.equal(link, url);
    assert.equal(target, 'agent');
    return Promise.resolve({ kind: 'source', file: 'demo.cern.md', text });
  };
  await deployAction(
    [url],
    {},
    {
      client: plane,
      agentsRoot: root,
      assistant: () => Promise.resolve(),
      stdout: () => undefined,
      asks: {},
    },
  );
  const [sent] = fake.submitted;
  assert.deepEqual((sent as { files: unknown }).files, {
    'demo.cern.md': Buffer.from(text).toString('base64'),
  });
  assert.deepEqual((sent as { targets: unknown }).targets, ['demo']);
  assert.deepEqual(readdirSync(root), ['private.txt']);
  assert.equal(fake.landings.length, 0);
});

test('a package URL installs the staged digest without a second transfer, and rejects HTTP and compiler options', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-archive-url-'));
  const { plane, fake } = landingPlaneOf({ callId: 'unused', doneAfter: 1 });
  const url = 'https://example.org/tool.cern?rev=2';
  const digest = 'sha256:' + 'a'.repeat(64);
  fake.store.set(digest, packageOf('tools/agent'));
  const imports: string[] = [];
  plane.importFile = (link, target) => {
    imports.push(link);
    assert.equal(target, 'agent');
    return Promise.resolve({
      kind: 'package',
      file: 'tool.cern',
      manifest: { name: 'tools/agent', type: 'task' },
      digest,
    });
  };
  plane.packagePut = () => Promise.reject(new Error('must not upload again'));
  plane.packageGet = () => Promise.reject(new Error('must not download again'));
  const seams = { client: plane, agentsRoot: root, stdout: () => undefined, asks: {} };
  await assert.rejects(deployAction([url.replace('https', 'http')], {}, seams), /HTTPS/);
  await assert.rejects(deployAction([url], { recompile: true }, seams), /compiler|compiled/);
  assert.deepEqual(imports, []);
  await deployAction([url], {}, seams);
  assert.deepEqual(imports, [url]);
  assert.deepEqual(
    fake.landings.map((item) => item.body),
    [{ targets: [digest], installed: true }],
  );
  assert.deepEqual(readdirSync(root), []);
  assert.equal(fake.submitted.length, 0);
});

test('an inline deploy sends only the new source and the files it grants, without changing the workspace', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-inline-'));
  mkdirSync(join(root, 'demo', 'inputs'), { recursive: true });
  writeFileSync(join(root, 'demo', 'inputs', 'prices.txt'), '10');
  writeFileSync(join(root, 'demo', 'private.txt'), 'secret');
  writeFileSync(join(root, 'demo', 'stock.cern.md'), 'Old source');
  writeFileSync(join(root, 'sample.txt'), '12');
  const { fake, plane } = landingPlaneOf({
    callId: 'inline',
    doneAfter: 1,
    response: responseOf({
      entries: [{ agentId: 'demo/stock', digest: 'sha256:abc', functions: ['run'], uses: [] }],
      agents: [
        { agentId: 'demo/stock', status: 'compiled', attempts: 1, triageCount: 0, costUsd: 0 },
      ],
    }),
  });
  const seams = {
    client: plane,
    agentsRoot: root,
    assistant: () => Promise.resolve(),
    stdout: () => undefined,
    asks: {},
  };
  const options = {
    instructions: 'List the prices.',
    uses: ['file:inputs/'],
    testUses: ['file:/sample.txt'],
  };
  await deployAction(['demo/stock'], options, seams);
  const [sent] = fake.submitted;
  assert.deepEqual((sent as { files: unknown }).files, {
    'demo/stock.cern.md': Buffer.from(
      'Uses: file:inputs/\n\nList the prices.\n\n## Tests\n\nUses: file:/sample.txt\n',
    ).toString('base64'),
    'demo/inputs/prices.txt': Buffer.from('10').toString('base64'),
    'sample.txt': Buffer.from('12').toString('base64'),
  });
  assert.equal(readFileSync(join(root, 'demo', 'stock.cern.md'), 'utf8'), 'Old source');
  assert.equal(existsSync(join(root, 'demo', '.cern')), false);
  assert.equal(fake.landings.length, 0);
  await assert.rejects(
    deployAction(['demo/stock'], { ...options, uses: ['file:../../outside'] }, seams),
    /workspace/,
  );
  await assert.rejects(
    deployAction(['demo/stock'], { ...options, uses: ['file:missing'] }, seams),
    /No workspace files/,
  );
  assert.equal(fake.submitted.length, 1);
});
