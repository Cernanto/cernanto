// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Command } from 'commander';

import { compileProgram } from './program.js';

// The verb set is a designed table: a verb exists because a row below
// says so, with its name, its arguments and its flags. This proof walks
// the program the binary compiles and holds it to that table, verb by
// verb and flag by flag, so a new verb, alias or flag arrives with its
// row. The bare file form is the one default command.

/** One row of the table as the tree spells it: the leaf's path, its
 * arguments (`?` optional, `...` variadic) and its long flags. */
type Row = [path: string, args: string, flags: string];

const SOURCE_FLAGS =
  '--instructions --title --type --uses --implements --tests --test-uses --mocks --copyright --license --source';

const VERBS: Row[] = [
  // The plane and this machine
  ['dev', 'verb?', '--assistant --purge --data-dir --release-dir --port --registry'],
  ['doctor', '', ''],
  ['ui', '', ''],
  ['login', 'url', '--token --name'],
  ['context', 'name?', '--namespace'],
  ['completion', 'target', '--namespace'],
  ['config', 'agent? ...settings?', '--namespace --all-namespaces'],
  ['traces', 'agent-id? setting?', '--output --no-headers --namespace --all-namespaces'],
  ['token create', 'name', ''],
  ['token list', '', '--output --no-headers'],
  ['token revoke', 'name', ''],
  ['cluster hosts', '', '--output --no-headers'],
  ['cluster upgrade', 'release', ''],
  ['cluster drain', 'host', ''],
  ['namespace create', 'name', ''],
  ['namespace delete', 'name', ''],
  ['notebook ls', '', '--output --no-headers --namespace'],
  ['notebook get', 'name', '--release --namespace'],
  ['notebook put', 'target', '--over --namespace'],
  ['notebook rm', 'name', '--namespace'],
  // Authoring
  [
    'compile',
    '...agent-ids?',
    `--recompile --contract --contracts --new-contract --no-ask --quiet --utc --output ${SOURCE_FLAGS} --save-package --namespace`,
  ],
  [
    'deploy',
    '...targets?',
    `--no-verify --follow --quiet --utc --recompile --fail-fast --no-ask --contract --contracts --new-contract --no-deps --output ${SOURCE_FLAGS} --namespace`,
  ],
  ['contract', 'agent-id-or-package', '--output --namespace'],
  ['map', '...targets?', '--output --namespace'],
  ['mcp', 'agent-id?', '--client --namespace'],
  ['compiled', 'agent-id-or-package', '--output --namespace'],
  ['tests', 'agent-id-or-package', '--output --namespace'],
  ['source', 'agent-id-or-package', '--output --to --namespace'],
  ['skill', '', '--global'],
  ['search', '...text', '--output --no-headers --namespace'],
  // Operating
  ['ls', '...targets?', '--output --no-headers --watch --namespace --all-namespaces'],
  ['calls', 'agent-id?', '--limit --output --no-headers --namespace --all-namespaces'],
  [
    'call',
    'agent-id function ...args?',
    '--args --from --file --in --output --quiet --details --debug --namespace',
  ],
  ['trace', 'call-id-or-agent', '--follow --backlog --raw --details --debug --output --namespace'],
  ['cancel', 'call-id', ''],
  ['delete', 'agent-id', '--force --namespace'],
  ['restart', 'agent-id', '--namespace'],
  ['crash', 'agent-id', '--namespace'],
  // Git: a namespace connected to a repository
  ['git ls-remote', 'address', '--provider --from --output --namespace'],
  [
    'git clone',
    'address',
    '--branch --follow --provider --from --sync-policy --sync-interval --allow-empty --namespace',
  ],
  [
    'git remote set',
    '',
    '--name --email --sync-policy --sync-interval --allow-empty --no-allow-empty --namespace',
  ],
  ['git remote login', '', '--provider --from --namespace'],
  ['git remote remove', '', '--namespace'],
  ['git status', '', '--output --no-headers --namespace --all-namespaces'],
  ['git fetch', '', '--namespace'],
  ['git pull', '', '--prune --dry-run --namespace'],
  ['git sync', '', '--dry-run --namespace'],
  ['git switch', 'branch-tag-or-commit', '--prune --dry-run --namespace'],
  ['git commit', '...agents?', '--message --prune --replace --notebook --namespace'],
  ['git branch', 'name?', '--output --namespace'],
  ['git merge', 'branch?', '--prune --abort --message --dry-run --namespace'],
  [
    'git restore',
    'agent?',
    '--notebook --source --discard --ours --theirs --merge --to --namespace',
  ],
  ['git deploy', '...agents?', '--again --forget --namespace'],
  ['git log', 'agent?', '--graph --all --output --no-headers --namespace'],
  ['git diff', 'agent?', '--to-pull --commit --notebook --output --namespace'],
  // Credentials
  ['auth list', 'agent?', '--output --no-headers --namespace --all-namespaces'],
  ['auth login', 'agent? name?', '--all --from --namespace'],
  ['auth logout', 'agent name', '--namespace'],
  // Registry
  ['registry login', '', '--token-stdin'],
  ['registry logout', '', ''],
  ['registry whoami', '', ''],
  ['registry publish', 'agent-id@version-or-file', '--publisher --unverified'],
  ['registry yank', 'ref', '--reason'],
  ['registry deprecate', 'name ...message', ''],
  ['registry token create', 'name', '--namespace --days'],
  ['registry token list', '', ''],
  ['registry token revoke', 'token-id', ''],
  ['registry namespace claim', 'namespace', ''],
  ['registry namespace list', '', ''],
  ['registry namespace add', 'namespace login', '--role'],
  ['registry namespace remove', 'namespace login', ''],
  ['registry get', 'name-or-folder', ''],
];

/** The bare file form: `cernanto ops/greeter.cern.md` deploys the file,
 * the default command commander falls back to. */
const DEFAULT_COMMAND = 'file';

function leaves(command: Command, path: string[]): Row[] {
  const name = [...path, command.name()].join(' ');
  const args = command.registeredArguments
    .map((arg) => `${arg.variadic ? '...' : ''}${arg.name()}${arg.required ? '' : '?'}`)
    .join(' ');
  const flags = command.options
    .map((option) => option.long ?? option.short ?? '')
    .filter((flag) => flag !== '')
    .join(' ');
  const own: Row[] = command.commands.length === 0 || args !== '' ? [[name, args, flags]] : [];
  return [...own, ...command.commands.flatMap((child) => leaves(child, [...path, command.name()]))];
}

function sorted(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => a[0].localeCompare(b[0]));
}

test("the verbs, their arguments and their flags are the table's, nothing more", () => {
  const program = compileProgram();
  const found = leaves(program, []).map(([path, args, flags]): Row => [
    path.replace(/^cernanto ?/, ''),
    args,
    flags,
  ]);
  const verbs = found.filter(([path]) => path !== DEFAULT_COMMAND);
  assert.deepEqual(sorted(verbs), sorted(VERBS));
  const fallback = found.find(([path]) => path === DEFAULT_COMMAND);
  assert.ok(fallback !== undefined, 'the bare file form is the default command');
  assert.equal(fallback[1], '...targets?');
});

test('the root carries the context override and the version flag only', () => {
  const program = compileProgram();
  assert.deepEqual(
    program.options.map((option) => option.long),
    ['--version', '--context'],
  );
});

test('no verb has an alias: every job has one name', () => {
  const walk = (command: Command): void => {
    assert.deepEqual(command.aliases(), [], `${command.name()} carries an alias`);
    for (const child of command.commands) walk(child);
  };
  walk(compileProgram());
});
