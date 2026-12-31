// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, parse } from 'node:path';
import { test } from 'node:test';

import {
  CernantoError,
  composePackageManifest,
  platformFolderEntries,
  platformReleaseBodyOf,
  platformReleaseBytes,
  readCernPackage,
  stampCernPackage,
  writeCernPackage,
} from '@cernanto/package-format';

import { asHome } from '../home.fixture.js';
import { hasUsers, makesLinks } from '../machine.fixture.js';
import {
  WORKSPACE_MARKER,
  agentsRootOf,
  assertWorkspace,
  entriesOf,
  expandFolders,
  folderSelection,
  isBareFileTarget,
  isPlatformAgent,
  keepPulledPackages,
  landPackages,
  landPlatformFolder,
  packageCurrency,
  readPlatformFolder,
  sha256Of,
  resolveAgentSelector,
  treePackages,
  unfitWorkspace,
  workspaceAgentIds,
  workspaceDefaults,
  workspaceFolders,
  workspaceRootHint,
  workspaceSourceOf,
} from './landing.js';
import { noticeOf } from './landing.js';
import { fakeCompileClient } from './plane.fixture.js';
import { packWorkspace } from './upload.js';

test('a workspace can select only an implementor declared for its local interface', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'initial-providers-'));
  t.after(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  const marker = join(folder, WORKSPACE_MARKER);
  writeFileSync(join(folder, 'mail.cern.md'), '# Mail\n\nType: interface\n\nSend a message.\n');
  writeFileSync(
    join(folder, 'inbox.cern.md'),
    '# Mailbox\n\nImplements: mail\n\nRecord the message.\n',
  );
  writeFileSync(join(folder, 'other.cern.md'), '# Other\n\nCalculate a balance.\n');
  const read = () => workspaceDefaults(folder, ['mail', 'inbox', 'other']);
  writeFileSync(marker, '{"version":1}');
  assert.deepEqual(read(), {});
  writeFileSync(marker, '{"version":1,"defaultImplementors":{"mail":"inbox"}}');
  assert.deepEqual(read(), { mail: 'inbox' });
  for (const invalid of [
    null,
    [],
    'inbox',
    { mail: 1 },
    { mail: 'missing' },
    { mail: 'other' },
    { other: 'inbox' },
    { mail: 'cernanto/config' },
    { 'cernanto/decision': 'inbox' },
    { '../outside': 'inbox' },
    { 'mail/tests': 'inbox' },
  ]) {
    writeFileSync(marker, JSON.stringify({ version: 1, defaultImplementors: invalid }));
    assert.throws(read, /defaultImplementors|invalid default implementor/);
  }
});

const sourceOf = (title: string): string => `# ${title}\n\n\n${title}.\n`;

function packageOf(name: string, source: string, uses: Record<string, string>): Buffer {
  const contract = `export declare function run(): Promise<{ ${name.replace('/', '_')}: number }>;\n`;
  return writeCernPackage({
    manifest: composePackageManifest({
      name,
      version: '1.0.0',
      type: 'task',
      source,
      contract,
      functions: ['run'],
      uses: Object.fromEntries(
        Object.entries(uses).map(([id, contractHash]) => [id, { contractHash }]),
      ),
      provenance: {},
    }),
    source,
    contract,
    code: { 'index.ts': Buffer.from('export async function run() { return {}; }\n') },
    tests: {},
    files: {},
    openapi: {},
    mcp: {},
  });
}

test('a changed interface suite invalidates its implementor even with the same contract', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'cern-inherited-tests-'));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
  });
  mkdirSync(join(root, '.cern'));
  const source = '# Mail\n\nImplements: primary, secondary\n\nSend a letter.\n';
  const contract = 'export declare function send(): Promise<string>;\n';
  const first = '# Primary\n\nType: interface\n\nSend.\n';
  const second = '# Secondary\n\nType: interface\n\nSend.\n';
  const suite = '## Tests\n\nUses: npm:@org/tool@1, file:private.txt\n\nCheck delivery.\n';
  const digest = (text: string) => createHash('sha256').update(text).digest('hex');
  const baseline =
    'npm:@org/tool\nThe interface primary this agent implements states, for every implementor: Check delivery.';
  const manifest = composePackageManifest({
    name: 'mail',
    type: 'task',
    version: '1.0.0',
    source,
    contract,
    functions: ['send'],
    implements: ['primary', 'secondary'].map((id) => ({ id, contractHash: digest(contract) })),
    tests: { testsSectionHash: digest(baseline), uses: [], npm: {} },
    provenance: { verified: { at: '2026-01-01T00:00:00.000Z' } },
  });
  writeFileSync(join(root, 'mail.cern.md'), source);
  writeFileSync(
    join(root, '.cern/mail.cern'),
    writeCernPackage({
      manifest,
      source,
      contract,
      code: { 'index.ts': 'export async function send(){return "ok";}' },
      tests: { 'mail.test.ts': 'export {};' },
    }),
  );
  const check = (left: string, right: string) => {
    writeFileSync(join(root, 'primary.cern.md'), first + left);
    writeFileSync(join(root, 'secondary.cern.md'), second + right);
    return packageCurrency(root, 'mail', treePackages(root)).current;
  };
  assert.equal(check(suite, ''), true);
  assert.equal(check(suite.replace('Check delivery', 'Check   delivery'), ''), true);
  assert.equal(check(suite.replace('delivery', 'failure'), ''), false);
  assert.equal(check(suite.replace('tool@1', 'other@1'), ''), false);
  assert.equal(check(suite, suite), false);
  assert.equal(check('', ''), false);
  const putInterface = (id: string, text: string) => {
    writeFileSync(
      join(root, '.cern', id + '.cern'),
      writeCernPackage({
        manifest: composePackageManifest({
          name: id,
          type: 'interface',
          version: '1.0.0',
          source: text,
          contract,
          functions: [],
          provenance: {},
        }),
        source: text,
        contract,
        code: {},
      }),
    );
  };
  const changed = suite.replace('delivery', 'failure');
  const queued = async (id: string) => {
    const client = fakeCompileClient({ callId: 'suite', stream: [], doneAfter: 1 });
    const result = await landPackages(client, [id], { agentsRoot: root, verify: true });
    return result.toCompile.map((item) => item.agentId);
  };
  putInterface('primary', first + suite);
  putInterface('secondary', second);
  check(changed, '');
  assert.deepEqual(await queued('primary'), ['primary', 'mail']);
  check(suite.replace('Check delivery', 'Check   delivery'), '');
  assert.deepEqual(await queued('primary'), ['primary']);
  // A draft test on another interface must not be deployed indirectly.
  check(suite, suite);
  writeFileSync(join(root, 'primary.cern.md'), first.replace('Send.', 'Send mail.') + suite);
  assert.deepEqual(await queued('primary'), ['primary']);
  rmSync(join(root, '.cern/secondary.cern'));
  assert.deepEqual(await queued('primary'), ['primary']);
  putInterface('secondary', second);
  // Imported interfaces have only their packages in the workspace.
  rmSync(join(root, 'primary.cern.md'));
  rmSync(join(root, 'secondary.cern.md'));
  assert.equal(packageCurrency(root, 'mail', treePackages(root)).current, true);
  putInterface('primary', first + changed);
  assert.deepEqual(await queued('mail'), ['mail']);
  // A downloaded subset can have no local interfaces at all. In that
  // case the workspace contains no change to the inherited tests.
  rmSync(join(root, '.cern/primary.cern'));
  assert.equal(packageCurrency(root, 'mail', treePackages(root)).current, false);
  rmSync(join(root, '.cern/secondary.cern'));
  assert.equal(packageCurrency(root, 'mail', treePackages(root)).current, true);
});

test('a package cannot depend on an explicitly granted file omitted from the upload', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'excluded-grant-'));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
  });
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  for (const folder of ['node_modules', '.private', 'node_modules_data']) {
    mkdirSync(join(root, 'ops', folder));
    writeFileSync(join(root, 'ops', folder, 'input.txt'), 'fixture');
  }
  const files = packWorkspace(root);
  assert.deepEqual(Object.keys(files), ['ops/node_modules_data/input.txt']);
  for (const grant of ['node_modules/input.txt', './node_modules/', '/ops/.private/input.txt']) {
    const source = `# Read\n\nUses: file:${grant}\n\nRead the text.\n`;
    writeFileSync(join(root, 'ops/read.cern.md'), source);
    writeFileSync(join(root, 'ops/.cern/read.cern'), packageOf('ops/read', source, {}));
    assert.deepEqual(packageCurrency(root, 'ops/read', treePackages(root)), {
      current: false,
      reason: `the granted path ${grant} is excluded from workspace uploads`,
    });
  }
});

test('a package is current for the source it was compiled from, by its hash, and for the files the source grants', () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-source-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  mkdirSync(join(root, 'ops', 'notes'), { recursive: true });
  const source =
    '# Notes\n\nUses:\n\n- file:notes/team.md\n\nAnswer a question from the file notes/team.md.\n';
  const contract = 'export declare function run(): Promise<string>;\n';
  const write = (team: string): void => {
    writeFileSync(
      join(root, 'ops', '.cern', 'notes.cern'),
      writeCernPackage({
        manifest: composePackageManifest({
          name: 'ops/notes',
          version: '1.0.0',
          type: 'task',
          source,
          contract,
          functions: ['run'],
          files: ['notes/team.md'],
          provenance: {},
        }),
        source,
        contract,
        code: { 'index.ts': Buffer.from('export async function run() { return ""; }\n') },
        tests: {},
        files: { 'team.md': Buffer.from(team) },
        openapi: {},
        mcp: {},
      }),
    );
  };
  writeFileSync(join(root, 'ops', 'notes.cern.md'), source);
  writeFileSync(join(root, 'ops', 'notes', 'team.md'), 'the team\n');
  write('the team\n');
  assert.equal(packageCurrency(root, 'ops/notes', treePackages(root)).current, true);
  // The granted file is found through the label the source writes.
  writeFileSync(join(root, 'ops', 'notes', 'team.md'), 'the team, edited\n');
  assert.deepEqual(packageCurrency(root, 'ops/notes', treePackages(root)), {
    current: false,
    reason: 'the granted file team.md moved since the package was compiled',
  });
  // An edit of its text is a source that moved.
  writeFileSync(join(root, 'ops', 'notes', 'team.md'), 'the team\n');
  writeFileSync(join(root, 'ops', 'notes.cern.md'), `${source}\nSay so when it is not there.\n`);
  assert.deepEqual(packageCurrency(root, 'ops/notes', treePackages(root)), {
    current: false,
    reason: 'its source moved since the package was compiled',
  });
});

test('the tree road: a current package lands with its current dependencies, a stale one goes to the compile', async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-land-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  const hex = (text: string): string => createHash('sha256').update(text).digest('hex');
  // util: current; app uses util at util's contract: current; stale:
  // its source moved after its package was written.
  writeFileSync(join(root, 'ops', 'util.cern.md'), sourceOf('Util'));
  const util = packageOf('ops/util', sourceOf('Util'), {});
  writeFileSync(join(root, 'ops', '.cern', 'util.cern'), util);
  const utilContract = readCernPackage(util).manifest.contractHash;
  assert.ok(utilContract);
  writeFileSync(join(root, 'ops', 'app.cern.md'), sourceOf('App'));
  writeFileSync(
    join(root, 'ops', '.cern', 'app.cern'),
    packageOf('ops/app', sourceOf('App'), { 'ops/util': utilContract }),
  );
  writeFileSync(join(root, 'ops', 'stale.cern.md'), sourceOf('Stale, moved'));
  writeFileSync(
    join(root, 'ops', '.cern', 'stale.cern'),
    packageOf('ops/stale', sourceOf('Stale'), {}),
  );
  const client = fakeCompileClient({ callId: 'inv-l', stream: [], doneAfter: 1 });
  const lines: string[] = [];
  const landing = await landPackages(client, ['ops/app', 'ops/stale'], {
    agentsRoot: root,
    onLine: (line) => lines.push(line),
  });
  // util lands before app, the one target that needs it; stale goes to
  // the compile with why.
  assert.deepEqual(
    landing.landed.map((one) => one.agentId),
    ['ops/util', 'ops/app'],
  );
  assert.deepEqual(landing.toCompile, [
    { agentId: 'ops/stale', reason: 'its source moved since the package was compiled' },
  ]);
  assert.deepEqual(
    client.landings.map((one) => [one.body.targets, one.body.installed]),
    [[client.landings[0]?.body.targets, undefined]],
    "the author's own packages land unmarked, in one landing",
  );
  assert.equal(client.landings[0]?.body.targets?.length, 2, 'util and app in one landing');
  assert.ok(lines.some((line) => line.startsWith('landed ops/util 1.0.0 (sha256:')));
  assert.ok(lines.some((line) => line.startsWith('landed ops/app 1.0.0 (sha256:')));
  assert.ok(
    lines.some(
      (line) =>
        line === 'ops/stale: its source moved since the package was compiled; compiling it\n',
    ),
  );
  assert.equal(client.submitted.length, 0, 'the landing submits no compile');
  // The bytes the store lacked were uploaded by digest.
  assert.equal(client.store.size, 2);
  assert.equal(hex(sourceOf('Util')), readCernPackage(util).manifest.sourceHash);
  // A dependency whose contract moved makes its consumer stale.
  writeFileSync(
    join(root, 'ops', '.cern', 'util.cern'),
    writeCernPackage({
      manifest: composePackageManifest({
        name: 'ops/util',
        version: '1.0.1',
        type: 'task',
        source: sourceOf('Util'),
        contract: 'export declare function run(): Promise<{ moved: true }>;\n',
        functions: ['run'],
        provenance: {},
      }),
      source: sourceOf('Util'),
      contract: 'export declare function run(): Promise<{ moved: true }>;\n',
      code: { 'index.ts': Buffer.from('export async function run() { return {}; }\n') },
      tests: {},
      files: {},
      openapi: {},
      mcp: {},
    }),
  );
  const moved = await landPackages(client, ['ops/app'], { agentsRoot: root });
  assert.deepEqual(moved.landed, []);
  assert.deepEqual(moved.toCompile, [
    {
      agentId: 'ops/app',
      reason: 'ops/util moved: the package was compiled against another contract of it',
    },
  ]);
});

test('an interface lands before its implementors, and both before the package that uses it', async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-land-iface-'));
  mkdirSync(join(root, 'x', '.cern'), { recursive: true });
  const contract = 'export declare function serve(): Promise<{ ok: true }>;\n';
  const contractHash = createHash('sha256').update(contract).digest('hex');
  const write = (name: string, bytes: Buffer): void => {
    writeFileSync(join(root, 'x', `${name.split('/')[1] ?? name}.cern.md`), sourceOf(name));
    writeFileSync(join(root, 'x', '.cern', `${name.split('/')[1] ?? name}.cern`), bytes);
  };
  const packageWith = (
    name: string,
    type: 'interface' | 'module' | 'task',
    extra: { uses?: Record<string, string>; implements?: { id: string; contractHash: string }[] },
  ): Buffer =>
    writeCernPackage({
      manifest: composePackageManifest({
        name,
        version: '1.0.0',
        type,
        source: sourceOf(name),
        contract,
        functions: type === 'interface' ? [] : ['serve'],
        uses: Object.fromEntries(
          Object.entries(extra.uses ?? {}).map(([id, contractHash]) => [
            id,
            { type: 'interface', contractHash },
          ]),
        ),
        ...(extra.implements === undefined ? {} : { implements: extra.implements }),
        provenance: {},
      }),
      source: sourceOf(name),
      contract,
      code:
        type === 'interface'
          ? {}
          : { 'index.ts': Buffer.from('export async function serve() { return { ok: true }; }\n') },
      tests: {},
      files: {},
      openapi: {},
      mcp: {},
    });
  write('x/backend', packageWith('x/backend', 'interface', {}));
  const backendContract = readCernPackage(readFileSync(join(root, 'x', '.cern', 'backend.cern')))
    .manifest.contractHash;
  assert.ok(backendContract);
  write(
    'x/native',
    packageWith('x/native', 'module', {
      implements: [{ id: 'x/backend', contractHash: contractHash }],
    }),
  );
  write('x/user', packageWith('x/user', 'task', { uses: { 'x/backend': backendContract } }));
  const client = fakeCompileClient({ callId: 'inv-i', stream: [], doneAfter: 1 });
  const landing = await landPackages(client, ['x/user'], { agentsRoot: root });
  assert.deepEqual(
    landing.landed.map((one) => one.agentId),
    ['x/backend', 'x/native', 'x/user'],
  );
});

test('a landing refused for the bytes the plane lacks uploads them and asks once more', async () => {
  // The plane holds the package's record and not its bytes (a removal
  // of the same digest landed between the existence read and the
  // ship) and names its cure: the landing uploads the bytes and lands.
  const root = mkdtempSync(join(tmpdir(), 'plane-land-retry-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  writeFileSync(join(root, 'ops', 'util.cern.md'), sourceOf('Util'));
  const util = packageOf('ops/util', sourceOf('Util'), {});
  writeFileSync(join(root, 'ops', '.cern', 'util.cern'), util);
  const base = fakeCompileClient({ callId: 'inv-r', stream: [], doneAfter: 1 });
  const digest = `sha256:${createHash('sha256').update(util).digest('hex')}`;
  base.store.set(digest, util);
  let refusals = 1;
  let puts = 0;
  const client = {
    ...base,
    packagePut: (wanted: string, bytes: Buffer) => {
      puts += 1;
      return base.packagePut(wanted, bytes);
    },
    land: (body: { target?: string; targets?: string[]; installed?: boolean }) => {
      if (refusals > 0) {
        refusals -= 1;
        return Promise.reject(
          new Error(
            'ops/util: the package catalog holds no tester package for ops/util; upload its complete .cern package',
          ),
        );
      }
      return base.land(body);
    },
  };
  const landing = await landPackages(client, ['ops/util'], {
    agentsRoot: root,
  });
  assert.deepEqual(
    landing.landed.map((one) => one.agentId),
    ['ops/util'],
  );
  assert.equal(puts, 1, "the bytes were uploaded on the plane's word");
  assert.deepEqual(landing.toCompile, []);
});

test("a package whose bytes left between the existence read and the landing is uploaded on the plane's other word", async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-cure-gone-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  writeFileSync(join(root, 'ops', 'util.cern.md'), sourceOf('Util'));
  const util = packageOf('ops/util', sourceOf('Util'), {});
  writeFileSync(join(root, 'ops', '.cern', 'util.cern'), util);
  const base = fakeCompileClient({ callId: 'inv-r', stream: [], doneAfter: 1 });
  const digest = `sha256:${createHash('sha256').update(util).digest('hex')}`;
  base.store.set(digest, util);
  let refusals = 1;
  let puts = 0;
  const client = {
    ...base,
    packagePut: (wanted: string, bytes: Buffer) => {
      puts += 1;
      return base.packagePut(wanted, bytes);
    },
    land: (body: { target?: string; targets?: string[]; installed?: boolean }) => {
      if (refusals > 0) {
        refusals -= 1;
        return Promise.reject(
          new Error(`ops/util: ${digest} is not a package the plane holds; upload it first`),
        );
      }
      return base.land(body);
    },
  };
  const landing = await landPackages(client, ['ops/util'], {
    agentsRoot: root,
  });
  assert.deepEqual(
    landing.landed.map((one) => one.agentId),
    ['ops/util'],
  );
  assert.equal(puts, 1, "the bytes were uploaded on the plane's word");
  assert.deepEqual(landing.toCompile, []);
});

test("a package whose bytes left before the admission's catalog read is uploaded on the admission's word; another package's absence is no cure", async () => {
  // A delete's retirement removes the package between the landing's
  // read of it and the admission's catalog read, which names the
  // landed package by its first nineteen characters.
  const root = mkdtempSync(join(tmpdir(), 'plane-cure-catalog-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  writeFileSync(join(root, 'ops', 'util.cern.md'), sourceOf('Util'));
  const util = packageOf('ops/util', sourceOf('Util'), {});
  writeFileSync(join(root, 'ops', '.cern', 'util.cern'), util);
  const digest = `sha256:${createHash('sha256').update(util).digest('hex')}`;
  const landedWith = async (refusal: string): Promise<{ landed: string[]; puts: number }> => {
    const base = fakeCompileClient({ callId: 'inv-c', stream: [], doneAfter: 1 });
    base.store.set(digest, util);
    let refusals = 1;
    let puts = 0;
    const client = {
      ...base,
      packagePut: (wanted: string, bytes: Buffer) => {
        puts += 1;
        return base.packagePut(wanted, bytes);
      },
      land: (body: { target?: string; targets?: string[]; installed?: boolean }) => {
        if (refusals > 0) {
          refusals -= 1;
          return Promise.reject(new Error(refusal));
        }
        return base.land(body);
      },
    };
    const landing = await landPackages(client, ['ops/util'], { agentsRoot: root });
    return { landed: landing.landed.map((one) => one.agentId), puts };
  };
  const cured = await landedWith(
    `ops/util: the package ${digest.slice(0, 19)} is not among the packages the plane holds; redeploy it with: cernanto deploy ops/util`,
  );
  assert.deepEqual(cured.landed, ['ops/util']);
  assert.equal(cured.puts, 1, "the bytes were uploaded on the admission's word");
  const other = await landedWith(
    "ops/util: the tester's package sha256:0123456789ab is not among the packages the plane holds; redeploy it with: cernanto deploy ops/util",
  );
  assert.deepEqual(other.landed, [], "another package's absence is the landing's own refusal");
  assert.equal(other.puts, 0);
});

test('a landing the plane refuses hands the target to the compile; a verified deploy takes an unstamped agent on', async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-refuse-'));
  mkdirSync(join(root, 'a', '.cern'), { recursive: true });
  writeFileSync(join(root, 'a', 'a.cern.md'), sourceOf('A'));
  writeFileSync(join(root, 'a', '.cern', 'a.cern'), packageOf('a/a', sourceOf('A'), {}));
  const client = fakeCompileClient({ callId: 'inv-r', stream: [], doneAfter: 1 });
  client.refusals.set('a/a', 'the plane says no');
  const lines: string[] = [];
  const refused = await landPackages(client, ['a/a'], {
    agentsRoot: root,
    onLine: (line) => lines.push(line),
  });
  assert.deepEqual(refused.toCompile, [{ agentId: 'a/a', reason: 'the plane says no' }]);
  assert.ok(lines.includes('a/a: the plane says no; compiling it\n'));
  // A verified deploy: a landed target whose entry carries no verified
  // stamp goes on to the compile, where the plane re-gates the held
  // package and runs its tests.
  client.refusals.clear();
  client.entries = () =>
    Promise.resolve([{ agentId: 'a/a', digest: 'sha256:x', functions: ['run'], uses: [] }]);
  const verified = await landPackages(client, ['a/a'], {
    agentsRoot: root,
    verify: true,
  });
  assert.deepEqual(
    verified.landed.map((one) => one.agentId),
    ['a/a'],
  );
  assert.deepEqual(verified.toCompile, [{ agentId: 'a/a', reason: 'deployed, not verified' }]);
  // A worker or an interface never carries a stamp (a worker's run is
  // its proof, an interface runs nothing), so a verified deploy leaves
  // such an entry as it landed instead of recompiling it every time.
  for (const type of ['worker', 'interface'] as const) {
    client.entries = () =>
      Promise.resolve([{ agentId: 'a/a', digest: 'sha256:x', functions: [], uses: [], type }]);
    const proven = await landPackages(client, ['a/a'], {
      agentsRoot: root,
      verify: true,
    });
    assert.deepEqual(proven.toCompile, [], `a ${type} without a stamp stays landed`);
  }
});

test("a foreign package in the root's .cern folder lands as a third party's, and a command above the workspace root is refused with where to run", async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-foreign-'));
  mkdirSync(join(root, '.cern'), { recursive: true });
  // A registry package, kept in the root's .cern/ with no source beside it.
  writeFileSync(
    join(root, '.cern', 'acme-greeter.cern'),
    packageOf('acme/greeter', sourceOf('G'), {}),
  );
  const tree = treePackages(root);
  assert.equal(tree.packages['acme/greeter']?.foreign, true);
  const currency = packageCurrency(root, 'acme/greeter', tree);
  assert.ok(currency.current && currency.foreign === true);
  const client = fakeCompileClient({ callId: 'inv-f', stream: [], doneAfter: 1 });
  const landing = await landPackages(client, ['acme/greeter'], {
    agentsRoot: root,
  });
  assert.deepEqual(
    landing.landed.map((one) => one.agentId),
    ['acme/greeter'],
  );
  assert.deepEqual(
    client.landings.map((one) => one.body.installed),
    [true],
  );
  // The repository above a workspace: the id the directory gives is
  // longer than the one the package names, and the command says where
  // to run instead of compiling everything under wrong ids.
  const above = mkdtempSync(join(tmpdir(), 'plane-above-'));
  mkdirSync(join(above, 'platform', 'ops', '.cern'), { recursive: true });
  writeFileSync(join(above, 'platform', 'ops', 'x.cern.md'), sourceOf('X'));
  writeFileSync(
    join(above, 'platform', 'ops', '.cern', 'x.cern'),
    packageOf('ops/x', sourceOf('X'), {}),
  );
  assert.equal(workspaceRootHint('platform/ops/x', 'ops/x'), 'platform');
  assert.equal(workspaceRootHint('ops/x', 'ops/x'), undefined);
  const judged = packageCurrency(above, 'platform/ops/x', treePackages(above));
  assert.ok(!judged.current);
  assert.match(judged.reason, /run cernanto from platform\//);
  await assert.rejects(
    landPackages(client, ['platform/ops/x'], { agentsRoot: above }),
    /platform\/ops\/x: its package names ops\/x: this directory is above the workspace; run cernanto from platform\//,
  );
});

test('the workspace is the nearest folder above the command that holds the marker, else the directory the command runs from', () => {
  const flat = mkdtempSync(join(tmpdir(), 'root-flat-'));
  assert.equal(agentsRootOf(flat), flat);
  mkdirSync(join(flat, 'agents'));
  assert.equal(agentsRootOf(flat), flat, 'a folder named agents is a folder like any other');
  // A marker above: the ids are the paths from it, wherever the command runs.
  const repo = mkdtempSync(join(tmpdir(), 'root-marked-'));
  writeFileSync(join(repo, WORKSPACE_MARKER), '{"version": 1, "folders": ["cernanto"]}\n');
  mkdirSync(join(repo, 'cernanto', 'compile'), { recursive: true });
  writeFileSync(join(repo, 'cernanto', 'decision.cern.md'), sourceOf('Decision'));
  writeFileSync(join(repo, 'cernanto', 'compile.cern.md'), sourceOf('Compile'));
  writeFileSync(join(repo, 'cernanto', 'compile', 'plan.cern.md'), sourceOf('Plan'));
  mkdirSync(join(repo, 'tests', 'fixtures'), { recursive: true });
  writeFileSync(join(repo, 'tests', 'fixtures', 'echo.cern.md'), sourceOf('Echo'));
  mkdirSync(join(repo, 'agents', 'examples', 'basics'), { recursive: true });
  writeFileSync(join(repo, 'agents', WORKSPACE_MARKER), '{"version": 1}\n');
  writeFileSync(join(repo, 'agents', 'examples', 'basics', 'counter.cern.md'), sourceOf('Counter'));
  assert.equal(agentsRootOf(repo), repo);
  assert.equal(agentsRootOf(join(repo, 'cernanto', 'compile')), repo);
  assert.equal(agentsRootOf(join(repo, 'tests')), repo);
  // The listed folders are the workspace: a source elsewhere under the
  // root is not an agent of it, and a nested workspace is its own.
  assert.deepEqual(workspaceAgentIds(repo), [
    'cernanto/compile',
    'cernanto/compile/plan',
    'cernanto/decision',
  ]);
  assert.deepEqual(workspaceFolders(repo), [join(repo, 'cernanto')]);
  assert.equal(agentsRootOf(join(repo, 'agents', 'examples', 'basics')), join(repo, 'agents'));
  assert.deepEqual(workspaceAgentIds(join(repo, 'agents')), ['examples/basics/counter']);
  // A marker without folders: the whole folder, minus nested workspaces.
  const whole = mkdtempSync(join(tmpdir(), 'root-whole-'));
  writeFileSync(join(whole, WORKSPACE_MARKER), '{"version": 1}\n');
  mkdirSync(join(whole, 'ops', 'inner'), { recursive: true });
  writeFileSync(join(whole, 'ops', 'x.cern.md'), sourceOf('X'));
  writeFileSync(join(whole, 'ops', 'inner', WORKSPACE_MARKER), '{"version": 1}\n');
  writeFileSync(join(whole, 'ops', 'inner', 'y.cern.md'), sourceOf('Y'));
  assert.deepEqual(workspaceAgentIds(whole), ['ops/x']);
  assert.deepEqual(workspaceAgentIds(join(whole, 'ops', 'inner')), ['y']);
  // A marker that does not read is named, not guessed around.
  const broken = mkdtempSync(join(tmpdir(), 'root-broken-'));
  writeFileSync(join(broken, WORKSPACE_MARKER), '{"folders": "cernanto"}\n');
  assert.throws(
    () => workspaceAgentIds(broken),
    /"folders" lists the workspace's folders as strings/,
  );
});

test('a folder argument selects every source under it; an agent beside its own folder stays an agent', () => {
  const repo = mkdtempSync(join(tmpdir(), 'folder-select-'));
  writeFileSync(join(repo, WORKSPACE_MARKER), '{"version": 1, "folders": ["cernanto"]}\n');
  mkdirSync(join(repo, 'cernanto', 'compile'), { recursive: true });
  mkdirSync(join(repo, 'cernanto', 'decision', 'prompts'), { recursive: true });
  writeFileSync(join(repo, 'cernanto', 'decision.cern.md'), sourceOf('Decision'));
  writeFileSync(join(repo, 'cernanto', 'compile.cern.md'), sourceOf('Compile'));
  writeFileSync(join(repo, 'cernanto', 'compile', 'plan.cern.md'), sourceOf('Plan'));
  writeFileSync(join(repo, 'cernanto', 'compile', 'gates.cern.md'), sourceOf('Gates'));
  mkdirSync(join(repo, 'cli'));
  // The folder, with or without its slash, from the root or from below it.
  assert.deepEqual(folderSelection('cernanto/', repo), [
    'cernanto/compile',
    'cernanto/compile/gates',
    'cernanto/compile/plan',
    'cernanto/decision',
  ]);
  assert.deepEqual(folderSelection('cernanto', repo), folderSelection('cernanto/', repo));
  assert.deepEqual(
    folderSelection('cernanto/', join(repo, 'cli')),
    folderSelection('cernanto/', repo),
  );
  assert.deepEqual(folderSelection('./', join(repo, 'cernanto', 'compile')), [
    'cernanto/compile/gates',
    'cernanto/compile/plan',
  ]);
  // An agent's own folder names the agent; its slash form names the folder.
  assert.equal(folderSelection('cernanto/decision', repo), undefined);
  assert.deepEqual(folderSelection('cernanto/decision/', repo), []);
  assert.equal(folderSelection('cernanto/compile', repo), undefined);
  assert.deepEqual(folderSelection('cernanto/compile/', repo), [
    'cernanto/compile/gates',
    'cernanto/compile/plan',
  ]);
  // An id, a file and a registry reference are not folders.
  assert.equal(folderSelection('cernanto/compile/plan', repo), undefined);
  assert.equal(folderSelection('cernanto/decision.cern.md', repo), undefined);
  assert.equal(folderSelection('acme/mailer@^2', repo), undefined);
  assert.equal(folderSelection('missing', repo), undefined);
  assert.deepEqual(expandFolders(['cernanto/compile/', 'cernanto/decision'], repo), [
    'cernanto/compile/gates',
    'cernanto/compile/plan',
    'cernanto/decision',
  ]);
  assert.throws(
    () => expandFolders(['cernanto/decision/'], repo),
    /no sources under cernanto\/decision\//,
  );
  assert.throws(() => expandFolders(['missing/'], repo), /no sources under missing\//);
});

test('resolveAgentSelector reads a tab-completed source file as its agent id', () => {
  const root = mkdtempSync(join(tmpdir(), 'selector-'));
  mkdirSync(join(root, 'domains'), { recursive: true });
  writeFileSync(join(root, 'domains', 'godaddy-check.cern.md'), '# source\n');
  mkdirSync(join(root, 'ops', 'mailer'), { recursive: true });
  writeFileSync(join(root, 'ops', 'mailer', 'agent.cern.md'), '# source\n');
  // The tab-completed file form, at the workspace root.
  assert.equal(
    resolveAgentSelector('domains/godaddy-check.cern.md', root),
    'domains/godaddy-check',
  );
  // A source named agent is an agent named agent: there is no directory layout.
  assert.equal(resolveAgentSelector('ops/mailer/agent.cern.md', root), 'ops/mailer/agent');
  // A source path that is not on disk still strips the extension.
  assert.equal(resolveAgentSelector('ops/other.cern.md', root), 'ops/other');
  // A plain markdown file is not a source: the argument passes through untouched.
  assert.equal(resolveAgentSelector('ops/other.md', root), 'ops/other.md');
  // An id passes through untouched.
  assert.equal(resolveAgentSelector('domains/godaddy-check', root), 'domains/godaddy-check');
  // The bare file form: an existing source or package file, never a word.
  assert.equal(isBareFileTarget('domains/godaddy-check.cern.md', root), true);
  assert.equal(isBareFileTarget('domains/missing.cern.md', root), false);
  assert.equal(isBareFileTarget('domains/godaddy-check', root), false);
  assert.equal(isBareFileTarget('status', root), false);
  writeFileSync(join(root, 'x.cern'), 'not really');
  assert.equal(isBareFileTarget('x.cern', root), true);
});

test("a stale dependency is the compile's own target; its current consumer lands as it is", async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-land-dep-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  // util's package was written for an earlier source; app is current and
  // pins util at the contract the tree's package still carries.
  writeFileSync(join(root, 'ops', 'util.cern.md'), sourceOf('Util, reworded'));
  const util = packageOf('ops/util', sourceOf('Util'), {});
  writeFileSync(join(root, 'ops', '.cern', 'util.cern'), util);
  const utilContract = readCernPackage(util).manifest.contractHash;
  assert.ok(utilContract);
  writeFileSync(join(root, 'ops', 'app.cern.md'), sourceOf('App'));
  writeFileSync(
    join(root, 'ops', '.cern', 'app.cern'),
    packageOf('ops/app', sourceOf('App'), { 'ops/util': utilContract }),
  );
  const client = fakeCompileClient({ callId: 'inv-d', stream: [], doneAfter: 1 });
  const lines: string[] = [];
  const landing = await landPackages(client, ['ops/app'], {
    agentsRoot: root,
    onLine: (line) => lines.push(line),
  });
  // The stale leaf goes to the compile under its own name, never under
  // its consumer's: the compiler compiles what it is given.
  assert.deepEqual(landing.toCompile, [
    { agentId: 'ops/util', reason: 'its source moved since the package was compiled' },
  ]);
  assert.deepEqual(
    landing.landed.map((one) => one.agentId),
    ['ops/app'],
  );
  assert.ok(
    lines.some(
      (line) =>
        line === 'ops/util: its source moved since the package was compiled; compiling it\n',
    ),
  );
});

test("a stale implementor of a landed interface goes to the compile with the consumer's deploy", async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-land-impl-'));
  mkdirSync(join(root, 'x', '.cern'), { recursive: true });
  const contract = 'export declare function serve(): Promise<{ ok: true }>;\n';
  const contractHash = createHash('sha256').update(contract).digest('hex');
  const packageWith = (
    name: string,
    type: 'interface' | 'module' | 'task',
    source: string,
    extra: { uses?: Record<string, string>; implements?: { id: string; contractHash: string }[] },
  ): Buffer =>
    writeCernPackage({
      manifest: composePackageManifest({
        name,
        version: '1.0.0',
        type,
        source,
        contract,
        functions: type === 'interface' ? [] : ['serve'],
        uses: Object.fromEntries(
          Object.entries(extra.uses ?? {}).map(([id, contractHash]) => [
            id,
            { type: 'interface', contractHash },
          ]),
        ),
        ...(extra.implements === undefined ? {} : { implements: extra.implements }),
        provenance: {},
      }),
      source,
      contract,
      code:
        type === 'interface'
          ? {}
          : { 'index.ts': Buffer.from('export async function serve() { return { ok: true }; }\n') },
      tests: {},
      files: {},
      openapi: {},
      mcp: {},
    });
  const write = (name: string, source: string, bytes: Buffer): void => {
    writeFileSync(join(root, 'x', `${name.split('/')[1] ?? name}.cern.md`), source);
    writeFileSync(join(root, 'x', '.cern', `${name.split('/')[1] ?? name}.cern`), bytes);
  };
  write(
    'x/backend',
    sourceOf('x/backend'),
    packageWith('x/backend', 'interface', sourceOf('x/backend'), {}),
  );
  const backendContract = readCernPackage(readFileSync(join(root, 'x', '.cern', 'backend.cern')))
    .manifest.contractHash;
  assert.ok(backendContract);
  const claim = { implements: [{ id: 'x/backend', contractHash: contractHash }] };
  write(
    'x/native',
    sourceOf('x/native'),
    packageWith('x/native', 'module', sourceOf('x/native'), claim),
  );
  // pods2 implements the interface too, but its source moved since its
  // package was written.
  write(
    'x/native2',
    sourceOf('x/native2, reworded'),
    packageWith('x/native2', 'task', sourceOf('x/native2'), claim),
  );
  write(
    'x/user',
    sourceOf('x/user'),
    packageWith('x/user', 'task', sourceOf('x/user'), { uses: { 'x/backend': backendContract } }),
  );
  const client = fakeCompileClient({ callId: 'inv-s', stream: [], doneAfter: 1 });
  const landing = await landPackages(client, ['x/user'], { agentsRoot: root });
  assert.deepEqual(
    landing.landed.map((one) => one.agentId),
    ['x/backend', 'x/native', 'x/user'],
  );
  assert.deepEqual(landing.toCompile, [
    { agentId: 'x/native2', reason: 'its source moved since the package was compiled' },
  ]);
  // An implementor deployed alone lands after the interface it
  // implements: the plane reads its stamp as a need of the package and
  // refuses it while the interface is not deployed.
  const alone = fakeCompileClient({ callId: 'inv-s2', stream: [], doneAfter: 1 });
  const implementorFirst = await landPackages(alone, ['x/native'], {
    agentsRoot: root,
  });
  assert.deepEqual(
    implementorFirst.landed.map((one) => one.agentId),
    ['x/backend', 'x/native'],
  );
  // An implementor that uses another implementor of the same interface
  // (usher uses formal) lands after it, whichever the deploy names first:
  // the interface's implementors are visited after the pass, never from
  // inside a sibling's visit.
  write(
    'x/usher',
    sourceOf('x/usher'),
    packageWith('x/usher', 'task', sourceOf('x/usher'), {
      implements: claim.implements,
      uses: { 'x/native': contractHash },
    }),
  );
  const family = fakeCompileClient({ callId: 'inv-s3', stream: [], doneAfter: 1 });
  const ordered = await landPackages(family, ['x/native', 'x/usher'], {
    agentsRoot: root,
  });
  assert.deepEqual(
    ordered.landed.map((one) => one.agentId),
    ['x/backend', 'x/native', 'x/usher'],
  );
});

test("a deploy of an agent that uses an interface brings the implementor the plane's default names and no other, and every implementor the workspace holds only where the plane names none", async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-land-default-'));
  mkdirSync(join(root, 'x', '.cern'), { recursive: true });
  const contract = 'export declare function serve(): Promise<{ ok: true }>;\n';
  const contractHash = createHash('sha256').update(contract).digest('hex');
  const packageWith = (
    name: string,
    type: 'interface' | 'module' | 'task',
    source: string,
    extra: { uses?: Record<string, string>; implements?: { id: string; contractHash: string }[] },
  ): Buffer =>
    writeCernPackage({
      manifest: composePackageManifest({
        name,
        version: '1.0.0',
        type,
        source,
        contract,
        functions: type === 'interface' ? [] : ['serve'],
        uses: Object.fromEntries(
          Object.entries(extra.uses ?? {}).map(([id, pinned]) => [
            id,
            { type: 'interface', contractHash: pinned },
          ]),
        ),
        ...(extra.implements === undefined ? {} : { implements: extra.implements }),
        provenance: {},
      }),
      source,
      contract,
      code:
        type === 'interface'
          ? {}
          : { 'index.ts': Buffer.from('export async function serve() { return { ok: true }; }\n') },
      tests: {},
      files: {},
      openapi: {},
      mcp: {},
    });
  const write = (name: string, source: string, bytes: Buffer): void => {
    writeFileSync(join(root, 'x', `${name.split('/')[1] ?? name}.cern.md`), source);
    writeFileSync(join(root, 'x', '.cern', `${name.split('/')[1] ?? name}.cern`), bytes);
  };
  write(
    'x/backend',
    sourceOf('x/backend'),
    packageWith('x/backend', 'interface', sourceOf('x/backend'), {}),
  );
  const backendContract = readCernPackage(readFileSync(join(root, 'x', '.cern', 'backend.cern')))
    .manifest.contractHash;
  assert.ok(backendContract);
  const claim = { implements: [{ id: 'x/backend', contractHash: contractHash }] };
  // Two implementors whose packages are current, and one whose source
  // moved since its package was written.
  for (const name of ['x/first', 'x/second'])
    write(name, sourceOf(name), packageWith(name, 'module', sourceOf(name), claim));
  write(
    'x/third',
    sourceOf('x/third, reworded'),
    packageWith('x/third', 'module', sourceOf('x/third'), claim),
  );
  write(
    'x/user',
    sourceOf('x/user'),
    packageWith('x/user', 'task', sourceOf('x/user'), { uses: { 'x/backend': backendContract } }),
  );
  // The plane as a landing reads it: its setting `default` of an
  // interface, asked by the setting's whole key.
  const planeBinding = (bound: string | undefined) => {
    const asked: string[] = [];
    return {
      asked,
      client: {
        ...fakeCompileClient({ callId: 'inv-d', stream: [], doneAfter: 1 }),
        configGet: (key: string): Promise<{ value?: unknown }> => {
          asked.push(key);
          return Promise.resolve(bound === undefined ? {} : { value: bound });
        },
      },
    };
  };

  // The plane names none: every implementor the workspace holds comes,
  // the current ones landed and the moved one handed to the compile.
  const open = planeBinding(undefined);
  const all = await landPackages(open.client, ['x/user'], { agentsRoot: root });
  assert.deepEqual(open.asked, ['x/backend/default']);
  assert.deepEqual(
    all.landed.map((one) => one.agentId),
    ['x/backend', 'x/first', 'x/second', 'x/user'],
  );
  assert.deepEqual(all.toCompile, [
    { agentId: 'x/third', reason: 'its source moved since the package was compiled' },
  ]);

  // The plane names one: that one alone comes.
  const bound = await landPackages(planeBinding('x/second').client, ['x/user'], {
    agentsRoot: root,
  });
  assert.deepEqual(
    bound.landed.map((one) => one.agentId),
    ['x/backend', 'x/second', 'x/user'],
  );
  assert.deepEqual(bound.toCompile, []);

  // The one it names moved since its package was written: it goes to
  // the compile, and the current ones stay where they are.
  const moved = await landPackages(planeBinding('x/third').client, ['x/user'], {
    agentsRoot: root,
  });
  assert.deepEqual(
    moved.landed.map((one) => one.agentId),
    ['x/backend', 'x/user'],
  );
  assert.deepEqual(moved.toCompile, [
    { agentId: 'x/third', reason: 'its source moved since the package was compiled' },
  ]);

  // It names an agent the workspace does not hold: nothing comes from
  // the workspace in its place.
  const elsewhere = await landPackages(planeBinding('y/installed').client, ['x/user'], {
    agentsRoot: root,
  });
  assert.deepEqual(
    elsewhere.landed.map((one) => one.agentId),
    ['x/backend', 'x/user'],
  );
  assert.deepEqual(elsewhere.toCompile, []);

  // An implementor that is named itself comes whatever the plane names.
  const named = await landPackages(planeBinding('x/second').client, ['x/user', 'x/first'], {
    agentsRoot: root,
  });
  assert.deepEqual(named.landed.map((one) => one.agentId).sort(), [
    'x/backend',
    'x/first',
    'x/second',
    'x/user',
  ]);
});

test('a stale front with a stale module below it hands both to the compile', async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-land-deep-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  writeFileSync(join(root, 'ops', 'util.cern.md'), sourceOf('Util, reworded'));
  const util = packageOf('ops/util', sourceOf('Util'), {});
  writeFileSync(join(root, 'ops', '.cern', 'util.cern'), util);
  const utilContract = readCernPackage(util).manifest.contractHash;
  assert.ok(utilContract);
  writeFileSync(join(root, 'ops', 'app.cern.md'), sourceOf('App, reworded'));
  writeFileSync(
    join(root, 'ops', '.cern', 'app.cern'),
    packageOf('ops/app', sourceOf('App'), { 'ops/util': utilContract }),
  );
  const client = fakeCompileClient({ callId: 'inv-e', stream: [], doneAfter: 1 });
  const landing = await landPackages(client, ['ops/app'], { agentsRoot: root });
  assert.deepEqual(landing.landed, []);
  assert.deepEqual(landing.toCompile, [
    { agentId: 'ops/app', reason: 'its source moved since the package was compiled' },
    { agentId: 'ops/util', reason: 'its source moved since the package was compiled' },
  ]);
});

test("a dependency's compatible contract change leaves its consumer current, as the plane reads pins", async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-land-compat-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  writeFileSync(join(root, 'ops', 'util.cern.md'), sourceOf('Util'));
  const util = packageOf('ops/util', sourceOf('Util'), {});
  const utilContract = readCernPackage(util).manifest.contractHash;
  assert.ok(utilContract);
  writeFileSync(join(root, 'ops', 'app.cern.md'), sourceOf('App'));
  writeFileSync(
    join(root, 'ops', '.cern', 'app.cern'),
    packageOf('ops/app', sourceOf('App'), { 'ops/util': utilContract }),
  );
  // util's contract moved compatibly: its new package lists the old
  // contract among the ones it is compatible with.
  const moved = 'export declare function run(): Promise<{ ops_util: number; more?: string }>;\n';
  writeFileSync(
    join(root, 'ops', '.cern', 'util.cern'),
    writeCernPackage({
      manifest: composePackageManifest({
        name: 'ops/util',
        version: '1.0.1',
        type: 'task',
        source: sourceOf('Util'),
        contract: moved,
        functions: ['run'],
        contractCompatibleWith: [utilContract],
        provenance: {},
      }),
      source: sourceOf('Util'),
      contract: moved,
      code: { 'index.ts': Buffer.from('export async function run() { return {}; }\n') },
      tests: {},
      files: {},
      openapi: {},
      mcp: {},
    }),
  );
  const client = fakeCompileClient({ callId: 'inv-c', stream: [], doneAfter: 1 });
  const landing = await landPackages(client, ['ops/app'], { agentsRoot: root });
  assert.deepEqual(landing.toCompile, [], 'a compatible pin sends nothing to the compile');
  assert.deepEqual(
    landing.landed.map((one) => one.agentId),
    ['ops/util', 'ops/app'],
  );
});

test('a package whose manifest lags the notice labels of its unchanged source is stale, with why', () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-notice-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  // The source moved only in its labels and the package was respun under
  // the new text but kept the previous manifest's notice.
  const source = `${sourceOf('Labelled')}\n## License\n\nCopyright: 2026 Cernanto\n\nLicense: BUSL-1.1\n`;
  writeFileSync(join(root, 'ops', 'labelled.cern.md'), source);
  const contract = 'export declare function run(): Promise<{ ops_labelled: number }>;\n';
  writeFileSync(
    join(root, 'ops', '.cern', 'labelled.cern'),
    writeCernPackage({
      manifest: composePackageManifest({
        name: 'ops/labelled',
        version: '1.0.0',
        type: 'task',
        source,
        contract,
        functions: ['run'],
        license: 'LicenseRef-Old',
        copyright: ['2026 Cernanto. All rights reserved.'],
        provenance: {},
      }),
      source,
      contract,
      code: {
        'index.ts': Buffer.from('export async function run() { return { ops_labelled: 1 }; }\n'),
      },
      tests: {},
      files: {},
      openapi: {},
      mcp: {},
    }),
  );
  const state = packageCurrency(root, 'ops/labelled', treePackages(root));
  assert.deepEqual(state, {
    current: false,
    reason: 'its notice labels moved since the package was compiled',
  });
  assert.deepEqual(noticeOf(source), { license: 'BUSL-1.1', copyright: ['2026 Cernanto'] });
  assert.deepEqual(noticeOf('Copyright:\n\n- A\n- B\n\nLicense: MIT\n'), {
    license: 'MIT',
    copyright: ['A', 'B'],
  });
  assert.deepEqual(noticeOf('no labels here\n'), { copyright: [] });
});

test("a marker's folders lie under the workspace root: any other folder refuses the marker before a file is read", () => {
  const outside = mkdtempSync(join(tmpdir(), 'root-outside-'));
  writeFileSync(join(outside, 'private.txt'), "not the workspace's\n");
  const refused = (folders: string[]): void => {
    const root = mkdtempSync(join(tmpdir(), 'root-contained-'));
    mkdirSync(join(root, 'agents'));
    writeFileSync(join(root, 'agents', 'x.cern.md'), sourceOf('X'));
    // A link under the root to a folder outside it.
    if (makesLinks()) symlinkSync(outside, join(root, 'linked'));
    writeFileSync(join(root, WORKSPACE_MARKER), JSON.stringify({ version: 1, folders }));
    for (const read of [workspaceFolders, workspaceAgentIds, treePackages, packWorkspace]) {
      assert.throws(
        () => read(root),
        /"folders" lists ".*", which lies outside the workspace; a workspace's folders are paths under its root/,
        `${read.name} ${JSON.stringify(folders)}`,
      );
    }
  };
  refused(['agents', '../outside']);
  refused([outside]);
  refused(['agents/../..']);
  if (makesLinks()) refused(['linked']);
  // The root itself and a folder below it are the workspace's own.
  const root = mkdtempSync(join(tmpdir(), 'root-contained-'));
  mkdirSync(join(root, 'agents', 'deep'), { recursive: true });
  writeFileSync(join(root, WORKSPACE_MARKER), '{"version": 1, "folders": [".", "agents/deep"]}\n');
  assert.deepEqual(workspaceFolders(root), [root, join(root, 'agents', 'deep')]);
});

test('listed workspace folders obey the same exclusions as a walk from the root', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'root-exclusions-'));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
  });
  const marker = (folders: string[]) => {
    writeFileSync(join(root, WORKSPACE_MARKER), JSON.stringify({ version: 1, folders }));
  };
  const allowed = 'ops/node_modules_data';
  const excluded = ['ops/node_modules/example', 'ops/.private', '.hidden/data', 'node_modules'];
  for (const folder of [allowed, ...excluded]) {
    mkdirSync(join(root, folder), { recursive: true });
    writeFileSync(join(root, folder, 'x.cern.md'), sourceOf('X'));
  }
  for (const folder of excluded) assert.equal(workspaceSourceOf(root, folder + '/x'), undefined);
  if (makesLinks()) {
    symlinkSync(join(root, 'ops', '.private'), join(root, 'alias'));
    excluded.push('alias');
  }
  for (const folder of [...excluded, 'ops/../ops/.private', 'ops/.absent']) {
    marker([allowed, folder]);
    for (const read of [workspaceFolders, workspaceAgentIds, treePackages, packWorkspace]) {
      assert.throws(() => read(root), /hidden folder or node_modules/, read.name + ' ' + folder);
    }
  }
  for (const folder of ['.', './ops/../' + allowed]) {
    marker([folder]);
    assert.deepEqual(workspaceAgentIds(root), [allowed + '/x']);
    assert.ok(packWorkspace(root)[allowed + '/x.cern.md']);
    assert.deepEqual(
      Object.keys(packWorkspace(root)).filter((path) => path.endsWith('.cern.md')),
      [allowed + '/x.cern.md'],
    );
  }
});

test('a home folder, a folder that holds it and the root of a file system are no workspace until their author marks them', () => {
  const above = mkdtempSync(join(tmpdir(), 'unfit-'));
  const home = join(above, 'home');
  mkdirSync(join(home, 'agents'), { recursive: true });
  assert.equal(unfitWorkspace(home, home), 'your home folder');
  assert.equal(unfitWorkspace(above, home), 'a folder that holds your home folder');
  assert.equal(unfitWorkspace(parse(above).root, home), 'a folder that holds your home folder');
  // A root that holds no home: a system of several roots has them.
  if (parse(above).root !== '/') {
    const other = parse(above).root.toUpperCase().startsWith('Q') ? 'R:\\' : 'Q:\\';
    assert.equal(unfitWorkspace(other, home), 'the root of a file system');
  }
  // A folder below the home is a folder of its own.
  assert.equal(unfitWorkspace(join(home, 'agents'), home), undefined);
  assert.throws(
    () => {
      assertWorkspace(home, home);
    },
    (error: unknown) =>
      error instanceof CernantoError &&
      error.message ===
        `${home} is your home folder. Cernanto reads the entire workspace, so it cannot use this folder without a workspace marker. Create a folder for your agents and run the command there.`,
  );
  assertWorkspace(join(home, 'agents'), home);
  // The author's marker makes any folder a workspace, by its word.
  writeFileSync(join(home, WORKSPACE_MARKER), '{"version": 1, "folders": ["agents"]}\n');
  assert.equal(unfitWorkspace(home, home), undefined);
  assertWorkspace(home, home);
});

test('no walk of the workspace reads a home folder its author did not mark, whatever it holds', async () => {
  const home = mkdtempSync(join(tmpdir(), 'unfit-home-'));
  mkdirSync(join(home, 'examples', '.cern'), { recursive: true });
  writeFileSync(join(home, 'examples', 'x.cern.md'), sourceOf('X'));
  writeFileSync(
    join(home, 'examples', '.cern', 'x.cern'),
    packageOf('examples/x', sourceOf('X'), {}),
  );
  mkdirSync(join(home, 'letters'));
  writeFileSync(join(home, 'letters', 'private.txt'), 'not an agent\n');
  await asHome(home, () => {
    for (const read of [workspaceFolders, workspaceAgentIds, treePackages, packWorkspace]) {
      assert.throws(
        () => read(home),
        /is your home folder\. Cernanto reads the entire workspace, so it cannot use this folder without a workspace marker\./,
        read.name,
      );
    }
    // A folder of its own below the home reads as any workspace does.
    assert.deepEqual(workspaceAgentIds(join(home, 'examples')), ['x']);
    // Marked for the folders that hold its agents, the home reads them alone.
    writeFileSync(join(home, WORKSPACE_MARKER), '{"version": 1, "folders": ["examples"]}\n');
    assert.deepEqual(workspaceAgentIds(home), ['examples/x']);
    assert.deepEqual(Object.keys(treePackages(home).packages), ['examples/x']);
    assert.deepEqual(Object.keys(packWorkspace(home)), ['examples/x.cern.md']);
  });
});

test('an entry of the workspace the system will not read is said in words, with how the root was taken', () => {
  const root = mkdtempSync(join(tmpdir(), 'unreadable-'));
  const inWords = (tail: RegExp) => (error: unknown) =>
    error instanceof CernantoError &&
    error.message.startsWith(
      `Cannot read gone in ${root} (ENOENT). Cernanto needs to read the entire workspace. `,
    ) &&
    tail.test(error.message);
  assert.throws(
    () => entriesOf(root, join(root, 'gone')),
    inWords(
      /No cernanto\.json was found in this folder or its parents, so the CLI used the current folder\. Run the command from your agents folder\.$/,
    ),
  );
  writeFileSync(join(root, WORKSPACE_MARKER), '{"version": 1}\n');
  assert.throws(
    () => entriesOf(root, join(root, 'gone')),
    inWords(
      /If the workspace contains other files, list the agent directories under "folders" in cernanto\.json\.$/,
    ),
  );
  // A folder and a file the account may not read stop every walk, each
  // by its path from the root. An account that reads everything, and a
  // system whose modes close nothing, have no such entry to make.
  if (!hasUsers || process.getuid?.() === 0) return;
  const closed = mkdtempSync(join(tmpdir(), 'unreadable-closed-'));
  mkdirSync(join(closed, 'ops', 'locked'), { recursive: true });
  writeFileSync(join(closed, 'ops', 'x.cern.md'), sourceOf('X'));
  chmodSync(join(closed, 'ops', 'locked'), 0o000);
  try {
    for (const read of [workspaceAgentIds, treePackages, packWorkspace]) {
      assert.throws(() => read(closed), /Cannot read ops\/locked in .+ \(EACCES\)/, read.name);
    }
  } finally {
    chmodSync(join(closed, 'ops', 'locked'), 0o700);
  }
  rmSync(join(closed, 'ops', 'locked'), { recursive: true });
  writeFileSync(join(closed, 'ops', 'sealed.md'), 'sealed\n');
  chmodSync(join(closed, 'ops', 'sealed.md'), 0o000);
  try {
    assert.throws(() => packWorkspace(closed), /Cannot read ops\/sealed\.md in .+ \(EACCES\)/);
  } finally {
    chmodSync(join(closed, 'ops', 'sealed.md'), 0o600);
  }
});

test("a foreign package is found in the root's .cern folder whichever folders the marker lists", async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-scoped-'));
  writeFileSync(join(root, WORKSPACE_MARKER), '{"version": 1, "folders": ["agents"]}\n');
  mkdirSync(join(root, 'agents', '.cern'), { recursive: true });
  writeFileSync(join(root, 'agents', 'own.cern.md'), sourceOf('Own'));
  writeFileSync(
    join(root, 'agents', '.cern', 'own.cern'),
    packageOf('agents/own', sourceOf('Own'), {}),
  );
  mkdirSync(join(root, '.cern'), { recursive: true });
  writeFileSync(
    join(root, '.cern', 'acme--greeter.cern'),
    packageOf('acme/greeter', sourceOf('G'), {}),
  );
  // A source at the root is outside the listed folders: its package is
  // another workspace's business.
  writeFileSync(join(root, 'stray.cern.md'), sourceOf('Stray'));
  writeFileSync(join(root, '.cern', 'stray.cern'), packageOf('stray', sourceOf('Stray'), {}));
  const tree = treePackages(root);
  assert.deepEqual(Object.keys(tree.packages).sort(), ['acme/greeter', 'agents/own']);
  assert.equal(tree.packages['acme/greeter']?.foreign, true);
  assert.deepEqual(tree.orphans, []);
  const client = fakeCompileClient({ callId: 'inv-s', stream: [], doneAfter: 1 });
  const landing = await landPackages(client, ['acme/greeter'], { agentsRoot: root });
  assert.deepEqual(
    landing.landed.map((one) => one.agentId),
    ['acme/greeter'],
  );
  assert.deepEqual(landing.toCompile, []);
});

test('a landing the plane asks to try again is asked again: a target that is away, a retryable refusal', async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-again-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  writeFileSync(join(root, 'ops', 'util.cern.md'), sourceOf('Util'));
  writeFileSync(
    join(root, 'ops', '.cern', 'util.cern'),
    packageOf('ops/util', sourceOf('Util'), {}),
  );
  const client = fakeCompileClient({ callId: 'inv-a', stream: [], doneAfter: 1 });
  const land = client.land.bind(client);
  const refusals = [
    new CernantoError({
      kind: 'target-unavailable',
      message: 'cernanto/packages is not deployed yet',
    }),
    new CernantoError({ kind: 'retryable', message: 'the controller is rolling' }),
  ];
  let asked = 0;
  client.land = (body) => {
    asked += 1;
    const refusal = refusals.shift();
    return refusal === undefined ? land(body) : Promise.reject(refusal);
  };
  const landing = await landPackages(client, ['ops/util'], { agentsRoot: root });
  assert.equal(asked, 3);
  assert.deepEqual(
    landing.landed.map((one) => one.agentId),
    ['ops/util'],
  );
});

test('what the plane pulled from the registry for an agent is kept in the workspace: each installed use once, its own uses too, never one with a source here', async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-kept-'));
  mkdirSync(join(root, 'demo'), { recursive: true });
  writeFileSync(join(root, 'demo', 'welcome.cern.md'), sourceOf('Welcome'));
  // A source of the greeter's base lives here: its road is its source.
  mkdirSync(join(root, 'acme'), { recursive: true });
  writeFileSync(join(root, 'acme', 'base.cern.md'), sourceOf('Base'));
  const greeter = packageOf('acme/greeter', sourceOf('G'), {});
  const words = packageOf('acme/words', sourceOf('W'), {});
  const store = new Map<string, Buffer>([
    [sha256Of(greeter), greeter],
    [sha256Of(words), words],
  ]);
  const entries = [
    { agentId: 'demo/welcome', digest: 'sha256:own', functions: [], uses: ['acme/greeter'] },
    {
      agentId: 'acme/greeter',
      digest: sha256Of(greeter),
      functions: [],
      uses: ['acme/words', 'acme/base'],
      package: { digest: sha256Of(greeter), version: '0.0.1', publisher: 'acme' },
    },
    {
      agentId: 'acme/words',
      digest: sha256Of(words),
      functions: [],
      uses: [],
      package: { digest: sha256Of(words) },
    },
    {
      agentId: 'acme/base',
      digest: 'sha256:base',
      functions: [],
      uses: [],
      package: { digest: 'sha256:base' },
    },
  ];
  const asked: string[] = [];
  const client = {
    entries: () => Promise.resolve(entries),
    packageGet: (digest: string) => {
      asked.push(digest);
      const bytes = store.get(digest);
      return bytes === undefined ? Promise.reject(new Error('none')) : Promise.resolve(bytes);
    },
  };
  const lines: string[] = [];
  const kept = await keepPulledPackages(client, root, ['demo/welcome'], (line) => lines.push(line));
  assert.deepEqual(kept, ['acme/greeter', 'acme/words']);
  assert.deepEqual(asked, [sha256Of(greeter), sha256Of(words)]);
  assert.equal(
    readFileSync(join(root, '.cern', 'acme--greeter.cern')).toString('hex'),
    greeter.toString('hex'),
  );
  assert.ok(existsSync(join(root, '.cern', 'acme--words.cern')));
  assert.ok(!existsSync(join(root, '.cern', 'acme--base.cern')), 'a source here is its own road');
  assert.deepEqual(lines, [
    'kept acme/greeter 0.0.1 at .cern/acme--greeter.cern; commit it with your agents\n',
    'kept acme/words at .cern/acme--words.cern; commit it with your agents\n',
  ]);
  // Kept already: nothing is read or written again.
  asked.length = 0;
  assert.deepEqual(await keepPulledPackages(client, root, ['demo/welcome']), []);
  assert.deepEqual(asked, []);
  // A plane that answers no entries keeps nothing.
  assert.deepEqual(await keepPulledPackages({}, root, ['demo/welcome']), []);
});

test("a platform package an agent uses is never kept in the workspace: it is the release's own", async () => {
  const root = mkdtempSync(join(tmpdir(), 'plane-kept-platform-'));
  mkdirSync(join(root, 'demo'), { recursive: true });
  writeFileSync(join(root, 'demo', 'welcome.cern.md'), sourceOf('Welcome'));
  const llm = packageOf('cernanto/llm', sourceOf('L'), {});
  const entries = [
    { agentId: 'demo/welcome', digest: 'sha256:own', functions: [], uses: ['cernanto/llm'] },
    {
      agentId: 'cernanto/llm',
      digest: sha256Of(llm),
      functions: [],
      uses: [],
      package: { digest: sha256Of(llm), version: '0.5.3', publisher: 'cernanto' },
    },
  ];
  const asked: string[] = [];
  const client = {
    entries: () => Promise.resolve(entries),
    packageGet: (digest: string) => {
      asked.push(digest);
      return Promise.resolve(llm);
    },
  };
  assert.deepEqual(await keepPulledPackages(client, root, ['demo/welcome']), []);
  assert.deepEqual(asked, []);
  assert.ok(!existsSync(join(root, '.cern')));
  assert.equal(isPlatformAgent('cernanto/llm'), true);
  assert.equal(isPlatformAgent('cernanto-plus/llm'), false);
});

/** A platform folder as a pull lays it and a pack of a release writes
 * it: the marker, the record and each package at the place its id
 * names, no source anywhere. Answers the packages by id. */
function platformFolder(
  folder: string,
  version: string,
  packages: Record<string, Record<string, string>>,
): Record<string, Buffer> {
  const stamped: Record<string, Buffer> = {};
  for (const [id, uses] of Object.entries(packages)) {
    stamped[id] = stampCernPackage(packageOf(id, sourceOf(id), uses), {
      version,
      publisher: 'cernanto',
    });
  }
  const body = platformReleaseBodyOf(
    version,
    Object.entries(stamped).map(([id, bytes]) => ({
      id,
      version,
      packageDigest: readCernPackage(bytes).packageDigest,
      blobDigest: sha256Of(bytes),
    })),
  );
  const entries = platformFolderEntries(
    platformReleaseBytes(body),
    Object.entries(stamped).map(([id, bytes]) => ({ id, bytes })),
  );
  for (const entry of entries) {
    const file = join(folder, ...entry.path.split('/'));
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, entry.bytes);
  }
  return stamped;
}

test("a platform folder lands by its record: exactly the record's packages, a package before the ones that use it, as one landing marked installed", async () => {
  const folder = mkdtempSync(join(tmpdir(), 'plane-platform-'));
  const contractOf = (id: string): string =>
    readCernPackage(packageOf(id, sourceOf(id), {})).manifest.contractHash ?? '';
  const stamped = platformFolder(folder, '0.5.3', {
    'cernanto/api': { 'cernanto/compile/judge': contractOf('cernanto/compile/judge') },
    'cernanto/compile/judge': {},
    'cernanto/auth': {},
  });
  // The workspace road finds nothing to land in such a folder: no source
  // names an agent, and a package below the root's own .cern/ with no
  // source beside it is an orphan to it.
  assert.deepEqual(workspaceAgentIds(folder), []);
  assert.equal(treePackages(folder).orphans.length, 3);
  const platform = readPlatformFolder(folder);
  assert.equal(platform.body.version, '0.5.3');
  assert.deepEqual(platform.packages.map((one) => one.id).sort(), [
    'cernanto/api',
    'cernanto/auth',
    'cernanto/compile/judge',
  ]);
  const client = fakeCompileClient({ callId: 'inv-p', stream: [], doneAfter: 1 });
  const counts: number[][] = [];
  const landing = await landPlatformFolder(client, platform, (done, total) =>
    counts.push([done, total]),
  );
  assert.deepEqual(counts, [
    [0, 3],
    [1, 3],
    [2, 3],
    [3, 3],
  ]);
  const digestOf = (id: string): string => sha256Of(stamped[id] ?? Buffer.alloc(0));
  assert.deepEqual(client.landings, [
    {
      body: {
        targets: [
          digestOf('cernanto/compile/judge'),
          digestOf('cernanto/api'),
          digestOf('cernanto/auth'),
        ],
        installed: true,
      },
    },
  ]);
  assert.deepEqual(
    landing.landed.map((one) => [one.agentId, one.version]),
    [
      ['cernanto/compile/judge', '0.5.3'],
      ['cernanto/api', '0.5.3'],
      ['cernanto/auth', '0.5.3'],
    ],
  );
  assert.deepEqual([...client.store.keys()].sort(), Object.keys(stamped).map(digestOf).sort());
  // Landed again, the plane holds the bytes and nothing is put twice.
  let puts = 0;
  client.packagePut = () => {
    puts += 1;
    return Promise.resolve();
  };
  counts.length = 0;
  await landPlatformFolder(client, readPlatformFolder(folder), (done, total) =>
    counts.push([done, total]),
  );
  assert.deepEqual(counts, [
    [0, 3],
    [1, 3],
    [2, 3],
    [3, 3],
  ]);
  assert.equal(puts, 0);
});

test('a platform folder that disagrees with its record is refused in words naming the package', () => {
  const made = (): string => {
    const folder = mkdtempSync(join(tmpdir(), 'plane-platform-bad-'));
    platformFolder(folder, '0.5.3', { 'cernanto/api': {}, 'cernanto/auth': {} });
    return folder;
  };
  // A package the record names is not there.
  const missing = made();
  rmSync(join(missing, 'cernanto', '.cern', 'auth.cern'));
  assert.throws(
    () => readPlatformFolder(missing),
    /cernanto\/auth is named by the record and cernanto\/\.cern\/auth\.cern is not there/,
  );
  // A package's bytes are another's.
  const swapped = made();
  writeFileSync(
    join(swapped, 'cernanto', '.cern', 'auth.cern'),
    stampCernPackage(packageOf('cernanto/auth', sourceOf('another source'), {}), {
      version: '0.5.3',
      publisher: 'cernanto',
    }),
  );
  assert.throws(
    () => readPlatformFolder(swapped),
    /cernanto\/auth does not match its record \(cernanto\/\.cern\/auth\.cern is sha256:[a-f0-9]{64}, the record names sha256:[a-f0-9]{64}\)/,
  );
  // A package the record does not name.
  const extra = made();
  mkdirSync(join(extra, 'cernanto', 'compile', '.cern'), { recursive: true });
  writeFileSync(
    join(extra, 'cernanto', 'compile', '.cern', 'judge.cern'),
    packageOf('cernanto/compile/judge', sourceOf('J'), {}),
  );
  assert.throws(
    () => readPlatformFolder(extra),
    /cernanto\/compile\/\.cern\/judge\.cern is not named by the record/,
  );
  // A record edited by hand, and a folder with none.
  const edited = made();
  const recordFile = join(edited, 'platform-release.json');
  writeFileSync(recordFile, readFileSync(recordFile, 'utf8').replace('0.5.3', '0.5.4'));
  assert.throws(() => readPlatformFolder(edited), /the platform at .*: /);
  const none = mkdtempSync(join(tmpdir(), 'plane-platform-none-'));
  assert.throws(
    () => readPlatformFolder(none),
    /no platform-release\.json; it is not a platform folder/,
  );
});
