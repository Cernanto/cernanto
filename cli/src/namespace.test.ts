// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  keepNamespace,
  listContexts,
  overrideContext,
  saveContext,
  useContext,
} from './context.js';
import type { NamespaceLine } from './gateway/types.gen.js';
import { asHome } from './home.fixture.js';
import {
  closingLine,
  commandNamespace,
  everyNamespace,
  nameNamespace,
  namespaceHeader,
  namespaceQuery,
  ONE_AGENT_ONE_NAMESPACE,
  pasted,
} from './namespace.js';
import { namespaceList } from './namespaces.js';
import { compileProgram } from './program.js';

/** A home folder of the proof's own, where the contexts it saves land. */
function ownHome(): string {
  const home = mkdtempSync(join(tmpdir(), 'cern-ns-'));
  mkdirSync(join(home, '.cernanto'), { recursive: true });
  return home;
}

test('a context keeps a namespace beside its plane: a new address or a new token leaves it as it is, and default is kept as none', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'ctx-ns-')), 'contexts.json');
  saveContext('local', { server: 'http://127.0.0.1:7434', token: 'a' }, file);
  assert.deepEqual(keepNamespace('staging', undefined, file), {
    name: 'local',
    context: { server: 'http://127.0.0.1:7434', token: 'a', namespace: 'staging' },
  });
  // `cernanto dev` and `cernanto login` write the plane, and the
  // namespace a person chose stays.
  saveContext('local', { server: 'http://127.0.0.1:7434', token: 'b' }, file);
  assert.deepEqual(listContexts(file), [
    { name: 'local', server: 'http://127.0.0.1:7434', current: true, namespace: 'staging' },
  ]);
  assert.equal(
    (JSON.parse(readFileSync(file, 'utf8')) as { contexts: { local: { token: string } } }).contexts
      .local.token,
    'b',
  );
  // A switch keeps what each context keeps.
  saveContext('prod', { server: 'https://prod.example.com', token: 'p' }, file);
  assert.equal(useContext('local', file).namespace, 'staging');
  // `default` is what a context that never named one holds.
  assert.deepEqual(keepNamespace('default', 'local', file).context, {
    server: 'http://127.0.0.1:7434',
    token: 'b',
  });
  assert.throws(() => keepNamespace('Team', 'local', file), /"Team" is no namespace's name/);
  assert.throws(() => keepNamespace('a--b', 'local', file), /no namespace's name/);
  assert.throws(() => keepNamespace('staging', 'ghost', file), /no context named "ghost"/);
  const empty = join(mkdtempSync(join(tmpdir(), 'ctx-ns-empty-')), 'contexts.json');
  assert.throws(() => keepNamespace('staging', undefined, empty), /No current context/);
});

test('the namespace of a run is its own -n, else the one its context keeps, else default; and a first use in default reads no word of a namespace', async () => {
  const home = ownHome();
  await asHome(home, () => {
    try {
      // A person who never named a namespace: every command acts in
      // default, a request reads as it always did, and nothing is said.
      nameNamespace(undefined);
      assert.equal(commandNamespace(), 'default');
      assert.deepEqual(namespaceQuery(), {});
      assert.equal(namespaceHeader(), '');
      assert.equal(closingLine(), '');
      assert.equal(
        pasted('trace', 'desk/router -f', 'desk/router'),
        'cernanto trace desk/router -f',
      );
      // The same person names one for a command: it is said first, and a
      // command printed for pasting carries it, right after the verb.
      nameNamespace('staging');
      assert.equal(commandNamespace(), 'staging');
      assert.deepEqual(namespaceQuery(), { namespace: 'staging' });
      assert.equal(namespaceHeader(), 'namespace staging\n');
      assert.equal(
        pasted('trace', 'desk/router -f', 'desk/router'),
        'cernanto trace -n staging desk/router -f',
      );
      assert.equal(
        pasted('auth login', 'desk/router billing', 'desk/router'),
        'cernanto auth login -n staging desk/router billing',
      );
      // A platform agent is the platform's from every namespace.
      assert.equal(pasted('trace', 'cernanto/llm', 'cernanto/llm'), 'cernanto trace cernanto/llm');
      // The plane's own lines carry -n staging, so nothing is added after.
      assert.equal(closingLine(), '');
      assert.throws(() => {
        nameNamespace('Stag');
      }, /"Stag" is no namespace's name/);
      // A person whose context keeps a namespace: a bare command acts
      // there and says so, and a pasted command needs no -n.
      saveContext('local', { server: 'http://127.0.0.1:7434' });
      keepNamespace('production');
      nameNamespace(undefined);
      assert.equal(commandNamespace(), 'production');
      assert.equal(namespaceHeader(), 'namespace production\n');
      assert.equal(
        pasted('call', 'desk/triage ask', 'desk/triage'),
        'cernanto call desk/triage ask',
      );
      assert.equal(closingLine(), '');
      // For them a command in default acts elsewhere than a bare one: it
      // says default, its own lines carry -n default, and since the
      // plane's lines for default carry none, the closing line says it.
      nameNamespace('default');
      assert.equal(commandNamespace(), 'default');
      assert.deepEqual(namespaceQuery(), {});
      assert.equal(namespaceHeader(), 'namespace default\n');
      assert.equal(
        pasted('call', 'desk/triage ask', 'desk/triage'),
        'cernanto call -n default desk/triage ask',
      );
      assert.equal(
        closingLine(),
        'this ran in the namespace default: a command pasted from above acts there with -n default\n',
      );
      // A run named its context for itself: its own lines carry it, and
      // the closing line says it, since no line of the plane's does.
      saveContext('other', { server: 'https://other.example.com' });
      useContext('local');
      overrideContext('other');
      nameNamespace('staging');
      assert.equal(
        pasted('trace', 'desk/router', 'desk/router'),
        'cernanto --context other trace -n staging desk/router',
      );
      assert.equal(
        closingLine(),
        'this ran on the plane "other": a command pasted from above acts there with --context other\n',
      );
    } finally {
      overrideContext(undefined);
      nameNamespace(undefined);
    }
  });
});

test("-n is each verb's own and never the program's: the registry's token keeps its --namespace, and a verb that lists takes -A", () => {
  const program = compileProgram();
  const find = (...words: string[]): ReturnType<typeof compileProgram> => {
    let found = program;
    for (const word of words) {
      const next = found.commands.find((command) => command.name() === word);
      assert.ok(next, `the verb ${words.join(' ')}`);
      found = next;
    }
    return found;
  };
  const flags = (...words: string[]): string[] =>
    find(...words).options.map((option) => option.flags);
  // No option of the whole program is the namespace's.
  assert.ok(!program.options.some((option) => /namespace/.test(option.flags)));
  for (const verb of [
    ['deploy'],
    ['call'],
    ['trace'],
    ['delete'],
    ['restart'],
    ['crash'],
    ['compile'],
  ]) {
    assert.ok(flags(...verb).includes('-n, --namespace <name>'), verb.join(' '));
    assert.ok(!flags(...verb).includes('-A, --all-namespaces'), verb.join(' '));
  }
  for (const verb of [['ls'], ['calls'], ['config'], ['traces'], ['auth', 'list']]) {
    assert.ok(flags(...verb).includes('-n, --namespace <name>'), verb.join(' '));
    assert.ok(flags(...verb).includes('-A, --all-namespaces'), verb.join(' '));
  }
  // The registry's own word for its namespaces stays the token's.
  assert.deepEqual(
    flags('registry', 'token', 'create').filter((flag) => /namespace/.test(flag)),
    ['--namespace <namespace...>'],
  );
  // The plane's own verbs and the machine's take none.
  for (const verb of [['dev'], ['ui'], ['login'], ['cancel'], ['token'], ['cluster']]) {
    assert.ok(!flags(...verb).some((flag) => /^-n,/.test(flag)), verb.join(' '));
  }
  assert.deepEqual(
    find('namespace').commands.map((command) => command.name()),
    ['create', 'delete'],
  );
});

test("-A is a listing's: beside a named agent it is refused before the plane is asked, a write as a read, and the run acts in no namespace", async (t) => {
  // The rule: every namespace at once names no agent.
  try {
    nameNamespace(undefined, true);
    assert.equal(everyNamespace(), true);
    assert.throws(() => {
      nameNamespace(undefined, true, true);
    }, /^Error: -A lists all namespaces\. To select an agent or group, omit -A and use -n <namespace>/);
    assert.throws(() => {
      nameNamespace('staging', true, true);
    }, /omit -A and use -n <namespace> to choose its namespace\.$/);
    // One namespace beside a named agent is the ordinary command.
    nameNamespace('staging', false, true);
    assert.equal(commandNamespace(), 'staging');
    assert.equal(everyNamespace(), false);
  } finally {
    nameNamespace(undefined);
  }
  // The verbs themselves: each write, and each read of one agent, ends
  // with the refusal and its own exit code, and its action never runs.
  const said: string[] = [];
  t.mock.method(process.stderr, 'write', (text: string) => {
    said.push(text);
    return true;
  });
  t.mock.method(process, 'exit', (code?: number) => {
    throw new Error(`exit ${String(code)}`);
  });
  for (const words of [
    ['config', '-A', 'router', 'mode=on'],
    ['traces', '-A', 'router', 'off'],
    ['config', '--all-namespaces', 'router'],
    ['traces', '-A', 'router'],
    ['ls', '-A', 'router'],
    ['calls', '-A', 'router'],
    ['auth', 'list', '-A', 'router'],
  ]) {
    said.length = 0;
    await assert.rejects(
      compileProgram().parseAsync(words, { from: 'user' }),
      /^Error: exit 2$/,
      words.join(' '),
    );
    assert.deepEqual(said, [`error: ${ONE_AGENT_ONE_NAMESPACE}\n`], words.join(' '));
  }
});

test('the namespaces are listed with the one a bare command acts in marked', () => {
  const namespaces: NamespaceLine[] = [
    { name: 'default', agents: 2, fixed: true },
    { name: 'staging', agents: 1 },
    { name: 'cernanto', agents: 67, fixed: true },
  ];
  assert.equal(
    namespaceList(namespaces, 'default', {}),
    ['*  default   2 agents', '   staging   1 agent', '   cernanto  67 agents', ''].join('\n'),
  );
  assert.deepEqual(JSON.parse(namespaceList(namespaces, 'default', { output: 'json' })), {
    namespaces,
  });
});
