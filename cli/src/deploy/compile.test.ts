// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { Command } from 'commander';

import {
  composePackageManifest,
  readCernPackage,
  writeCernPackage,
} from '@cernanto/package-format';

import { compileEnding, compileTargets, registerCompile } from './compile.js';

// The compile verb's words: stage one of the pipeline, the same flags
// as deploy where they mean the same thing, and the help lines a user
// reads; and its ending, the packages written with their cards.

function compileVerb(): Command {
  const program = new Command('cernanto');
  registerCompile(program);
  const verb = program.commands.find((command) => command.name() === 'compile');
  assert.ok(verb !== undefined, 'compile registers');
  return verb;
}

test('compile takes agent ids, compiles on the plane and writes the packages, nothing ships', () => {
  const verb = compileVerb();
  assert.equal(
    verb.description(),
    'compile agents without deploying them. The CLI saves each package beside its source file. If you supply the source on the command line, use --save-package to keep a local copy',
  );
  assert.deepEqual(
    verb.registeredArguments.map((arg) => [arg.name(), arg.required, arg.variadic]),
    [['agent-ids', false, true]],
  );
});

test("compile's flags are the design's: the force flag, the contracts and the log's shape", () => {
  const verb = compileVerb();
  assert.deepEqual(
    verb.options.map((option) => option.long),
    [
      '--recompile',
      '--contract',
      '--contracts',
      '--new-contract',
      '--no-ask',
      '--quiet',
      '--utc',
      '--output',
      '--instructions',
      '--title',
      '--type',
      '--uses',
      '--implements',
      '--tests',
      '--test-uses',
      '--mocks',
      '--copyright',
      '--license',
      '--source',
      '--save-package',
    ],
  );
  const words = new Map(verb.options.map((option) => [option.long ?? '', option.description]));
  assert.match(
    words.get('--no-ask') ?? '',
    /if an agent needs a login, print the account it needs and exit with code 3 without waiting/,
  );
  assert.match(words.get('--recompile') ?? '', /compile again from the source/);
  assert.match(
    words.get('--contract') ?? '',
    /use this declaration file as the contract for one agent/,
  );
  assert.match(
    words.get('--new-contract') ?? '',
    /write a new contract from the source without checking it against the previous contract/,
  );
  assert.match(words.get('--contracts') ?? '', /a JSON map of agent ID to declaration file/);
  assert.equal(words.has('--dry-run'), false);
});

/** A task's package as a compile writes it beside its source, pinned to
 * the contracts of what it uses. */
function packageOf(name: string, source: string, uses: Record<string, string> = {}): Buffer {
  const contract = `export declare function run(): Promise<{ ${name.replace('/', '_')}: number }>;\n`;
  return writeCernPackage({
    manifest: composePackageManifest({
      name,
      version: '0.0.0',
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
    code: { 'index.ts': 'export async function run() {\n  return {};\n}\n' },
    tests: {},
  });
}

test('a compile judges a named agent as its deploy does: a moved source beneath it is compiled, and nothing is called current while one stands', () => {
  const root = mkdtempSync(join(tmpdir(), 'compile-targets-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  writeFileSync(join(root, 'cernanto.json'), '{}\n');
  const sourceOf = (title: string): string => `# ${title}\n\n${title}.\n`;
  const util = packageOf('ops/util', sourceOf('Util'));
  const utilContract = readCernPackage(util).manifest.contractHash;
  assert.ok(utilContract);
  writeFileSync(join(root, 'ops', 'util.cern.md'), sourceOf('Util'));
  writeFileSync(join(root, 'ops', '.cern', 'util.cern'), util);
  writeFileSync(join(root, 'ops', 'app.cern.md'), sourceOf('App'));
  const app = packageOf('ops/app', sourceOf('App'), { 'ops/util': utilContract });
  writeFileSync(join(root, 'ops', '.cern', 'app.cern'), app);
  const appDigest = createHash('sha256').update(app).digest('hex').slice(0, 12);

  // Everything current: nothing goes to the compile, and the verb says so.
  assert.deepEqual(compileTargets(root, ['ops/app'], { asked: false }), {
    toCompile: [],
    lines: [`ops/app is current (sha256:${appDigest}...); nothing to compile\n`],
  });

  // The module's source moves. The agent's own package still reads
  // current, since the module's package carries the contract it is
  // pinned to: the moved module is the compile's target, said with why.
  writeFileSync(join(root, 'ops', 'util.cern.md'), sourceOf('Util, reworded'));
  assert.deepEqual(compileTargets(root, ['ops/app'], { asked: false }), {
    toCompile: ['ops/util'],
    lines: ['ops/util: its source moved since the package was compiled; compiling it\n'],
  });

  // Both moved: the agent and the module beneath it, each once, and a
  // module that is named as well says nothing of itself.
  writeFileSync(join(root, 'ops', 'app.cern.md'), sourceOf('App, reworded'));
  assert.deepEqual(compileTargets(root, ['ops/app'], { asked: false }), {
    toCompile: ['ops/app', 'ops/util'],
    lines: ['ops/util: its source moved since the package was compiled; compiling it\n'],
  });
  assert.deepEqual(compileTargets(root, ['ops/app', 'ops/util'], { asked: false }), {
    toCompile: ['ops/app', 'ops/util'],
    lines: [],
  });

  // A compile that was asked for takes the agents named, whatever the
  // tree says: what they use is the compile's own to answer.
  assert.deepEqual(compileTargets(root, ['ops/app'], { asked: true }), {
    toCompile: ['ops/app'],
    lines: [],
  });
});

test('a compile of an implementor takes the interface it implements with it: an interface whose source moved is compiled, and the implementor is not called current while it stands', () => {
  const root = mkdtempSync(join(tmpdir(), 'compile-implements-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  writeFileSync(join(root, 'cernanto.json'), '{}\n');
  const portSource = '# Port\n\nType: interface\n\nEcho one number.\n';
  const portContract = 'export declare function echo(value: number): Promise<{ value: number }>;\n';
  const port = writeCernPackage({
    manifest: composePackageManifest({
      name: 'ops/port',
      version: '0.0.0',
      type: 'interface',
      source: portSource,
      contract: portContract,
      functions: ['echo'],
      provenance: {},
    }),
    source: portSource,
    contract: portContract,
    code: {},
    tests: {},
  });
  const portHash = readCernPackage(port).manifest.contractHash;
  assert.ok(portHash);
  const memberSource = '# Member\n\nImplements: ops/port\n\nEcho the number.\n';
  const member = writeCernPackage({
    manifest: composePackageManifest({
      name: 'ops/member',
      version: '0.0.0',
      type: 'module',
      source: memberSource,
      contract: portContract,
      functions: ['echo'],
      implements: [{ id: 'ops/port', contractHash: portHash }],
      provenance: {},
    }),
    source: memberSource,
    contract: portContract,
    code: { 'index.ts': 'export async function echo(value: number) {\n  return { value };\n}\n' },
    tests: {},
  });
  writeFileSync(join(root, 'ops', 'port.cern.md'), portSource);
  writeFileSync(join(root, 'ops', '.cern', 'port.cern'), port);
  writeFileSync(join(root, 'ops', 'member.cern.md'), memberSource);
  writeFileSync(join(root, 'ops', '.cern', 'member.cern'), member);
  const memberDigest = createHash('sha256').update(member).digest('hex').slice(0, 12);
  assert.deepEqual(compileTargets(root, ['ops/member'], { asked: false }), {
    toCompile: [],
    lines: [`ops/member is current (sha256:${memberDigest}...); nothing to compile\n`],
  });

  // The interface's source gains a function. The implementor's own
  // package still reads current, pinned as it is to the contract the
  // interface's package carries: the interface is the compile's target.
  writeFileSync(
    join(root, 'ops', 'port.cern.md'),
    `${portSource}Answer the twofold of one number as well.\n`,
  );
  assert.deepEqual(compileTargets(root, ['ops/member'], { asked: false }), {
    toCompile: ['ops/port'],
    lines: ['ops/port: its source moved since the package was compiled; compiling it\n'],
  });
});

test('a compile ends on where each package landed and, beneath it, the card of the package', () => {
  // The package a compile wrote, as it lies beside its source in a
  // workspace: the ending prints its wrote line and the card contract
  // prints for the file, the contract compiled and not yet verified.
  const root = mkdtempSync(join(tmpdir(), 'compile-ending-'));
  mkdirSync(join(root, 'ops', '.cern'), { recursive: true });
  writeFileSync(join(root, 'cernanto.json'), '{}\n');
  const source = '# Greeter\n\nGreets whoever asks, by name.\n';
  const contract = 'export declare function greet(input: { name: string }): Promise<string>;\n';
  writeFileSync(join(root, 'ops', 'greeter.cern.md'), source);
  const path = join(root, 'ops', '.cern', 'greeter.cern');
  writeFileSync(
    path,
    writeCernPackage({
      manifest: composePackageManifest({
        name: 'ops/greeter',
        version: '0.0.0',
        type: 'task',
        source,
        contract,
        functions: ['greet'],
        provenance: {},
      }),
      source,
      contract,
      code: {
        'index.ts':
          'export async function greet(input: { name: string }) {\n  return input.name;\n}\n',
      },
      tests: {},
    }),
  );
  const written = [{ path, digest: `sha256:${'a'.repeat(64)}` }];
  const text = compileEnding(written, { agentsRoot: root, shell: 'posix' });
  assert.match(
    text,
    /^wrote .*greeter\.cern \(sha256:aaaaaaaaaaaa\.\.\.\)\n\nGreeter {3}ops\/greeter {3}agent {3}compiled {3}not verified\n/,
  );
  assert.match(text, /\n {2}call it: cernanto call ops\/greeter greet name=\.\.\.\n\n$/);
  // The quiet form leaves the digest off the wrote line.
  assert.match(
    compileEnding(written, { agentsRoot: root, quiet: true, shell: 'posix' }),
    /^wrote .*greeter\.cern\n\nGreeter /,
  );
  // A package that does not read ends on its wrote line; nothing
  // written is nothing said.
  const broken = join(root, 'ops', '.cern', 'broken.cern');
  writeFileSync(broken, 'not a package');
  assert.match(
    compileEnding([{ path: broken, digest: 'sha256:b' }], { agentsRoot: root }),
    /^wrote .*broken\.cern \(sha256:b\.\.\.\)\n$/,
  );
  assert.equal(compileEnding([], { agentsRoot: root }), '');
});
