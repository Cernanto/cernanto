// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { Command } from 'commander';

import { registerAuth } from './auth.js';
import { registerAgent } from './agent.js';
import { registerCancel } from './cancel.js';
import { registerCluster } from './cluster.js';
import { registerCompiled } from './compiled.js';
import { registerCompletion } from './completion.js';
import { registerConfig } from './config.js';
import { registerContext } from './context.js';
import { registerContract } from './contract.js';
import { registerCompile } from './deploy/compile.js';
import { registerBareFileForm, registerDeploy } from './deploy/deploy.js';
import { registerDev } from './dev.js';
import { registerDoctor } from './doctor.js';
import { registerGit } from './git/git.js';
import { registerCall } from './call.js';
import { registerLogin } from './login.js';
import { registerMcp } from './mcp.js';
import { inNamespace } from './namespace.js';
import { registerNamespace } from './namespaces.js';
import { registerNotebook } from './notebook.js';
import { registerRegistry, registryClient } from './registry.js';
import { registerRegistryGet } from './registry-get.js';
import { registerRestart } from './restart.js';
import { registerCrash } from './crash.js';
import { registerSearch } from './search.js';
import { registerSkill } from './skill.js';
import { registerSource } from './source.js';
import { registerCalls } from './calls.js';
import { registerTests } from './tests.js';
import { registerToken } from './token.js';
import { registerLs } from './ls.js';
import { registerTrace } from './trace.js';
import { registerTraces } from './traces.js';
import { registerUi } from './ui.js';
import { CLI_VERSION } from './version.js';

// The command tree: every verb lives in its own module and registers
// itself here, one line per module, in the order the help lists them.
// What belongs to the process (the context override, the plane that
// starts when needed and the exit codes) is main.ts's, so the verb-set
// and layout proofs compile the tree on its own.

/** What a newcomer's reflex from another tool maps onto here: the
 * unknown-verb line names the verb they meant. Every job has one name. */
const SYNONYMS: [RegExp, string][] = [
  [/^(top|list|ps)$/, 'cernanto ls lists your agents'],
  [/^invoke$/, 'cernanto call <agent> <function> calls one of its functions'],
  [/^logs?$/, "an agent's live stream is: cernanto trace <agent> -f"],
  [/^(health|status)$/, 'cernanto doctor checks the local setup. cernanto ls lists your agents'],
  [/^(install|apply|up)$/, 'cernanto deploy <x> lands an agent, a file or a registry package'],
  [/^build$/, 'cernanto compile writes the package without deploying'],
  [/^(rm|remove|uninstall|undeploy)$/, 'cernanto delete <x> undeploys an agent'],
  [/^init$/, 'nothing needs scaffolding: write a source file and deploy it with cernanto deploy'],
  [/^runs$/, 'cernanto calls lists the recent calls'],
  [/^skills$/, "cernanto skill installs the author's skill for your coding assistant"],
  [
    /^describe$/,
    'cernanto contract <agent> prints its functions, cernanto compiled <agent> its code, cernanto tests <agent> its tests and cernanto source <agent> its source',
  ],
  [/^code$/, 'cernanto compiled <agent> prints the code the compile wrote'],
  [/^(spec|page)$/, 'cernanto source <agent> prints the source an agent was compiled from'],
  [/^(deps|tree)$/, 'cernanto contract <agent> says what it uses and who uses it'],
  [
    /^(publish|info|yank|deprecate|star|unstar|report)$/,
    'the registry verbs live under it: cernanto registry publish <x>, yank, deprecate',
  ],
  [
    /^(find|lookup|discover)$/,
    'cernanto search <text> finds what a source can use: agents, MCP servers, OpenAPI documents, npm packages',
  ],
  [
    /^(get|fetch|pull|clone|download)$/,
    'cernanto registry get <name or folder/> brings a registry package into this folder as source',
  ],
  [
    /^(start|run|up)$/,
    "cernanto deploy <x> runs an agent, and cernanto call <module> <function> starts a module by itself; cernanto restart <x> runs a service's, a worker's or a job's program again",
  ],
  [
    /^(stop|pause|resume|down)$/,
    'cernanto delete <x> stops and removes an agent, a module by itself as <module>-standalone; cernanto restart <x> runs a program again from the top',
  ],
  [
    /^kill$/,
    'cernanto crash <agent-id> ends one process and waits for recovery on the same version',
  ],
  [/^(connect|account)$/, 'cernanto auth login <agent> [name] logs an account in'],
  [
    /^(open|web|browser|console|dashboard|gui)$/,
    "cernanto ui opens the plane's UI in your browser",
  ],
  [/^(watch|tail|follow)$/, 'cernanto trace <agent> -f follows an agent live'],
  [
    /^(events|history)$/,
    'cernanto calls lists the recent calls; cernanto contract <agent> says when it was deployed',
  ],
];

/** THE VERBS THAT ACT IN A NAMESPACE, each by its words, with whether
 * it lists and so takes every namespace at once: each is given `-n`,
 * and a listing `-A` beside it, after the verb.
 * Every other verb is the plane's own or the machine's (`dev`, `ui`,
 * `login`, `context`, `token`, `registry`, `cluster`, `skill`,
 * `completion`), or names a call, whose id is one on the whole plane
 * (`cancel`). The options are the verbs' and never the program's: the
 * registry's token has a `--namespace` of its own. */
const IN_A_NAMESPACE: [string[], boolean][] = [
  [['deploy'], false],
  [['file'], false],
  [['compile'], false],
  [['call'], false],
  [['trace'], false],
  [['ls'], true],
  [['contract'], false],
  [['mcp'], false],
  [['compiled'], false],
  [['tests'], false],
  [['source'], false],
  [['calls'], true],
  [['delete'], false],
  [['restart'], false],
  [['crash'], false],
  [['search'], false],
  [['auth', 'list'], true],
  [['auth', 'login'], false],
  [['auth', 'logout'], false],
  [['config'], true],
  [['traces'], true],
  [['notebook', 'ls'], false],
  [['notebook', 'get'], false],
  [['notebook', 'put'], false],
  [['notebook', 'rm'], false],
];

/** The verb a path of words names under a command. */
function verbOf(program: Command, words: string[]): Command {
  let found = program;
  for (const word of words) {
    const next = found.commands.find((command) => command.name() === word);
    if (next === undefined) throw new Error(`the cli has no verb ${words.join(' ')}`);
    found = next;
  }
  return found;
}

function unknownVerb(word: string): never {
  const hint = SYNONYMS.find(([pattern]) => pattern.test(word))?.[1];
  process.stderr.write(
    `error: unknown command '${word}'${hint === undefined ? '' : `; ${hint}`}\nsee: cernanto --help\n`,
  );
  process.exit(2);
}

/** The whole program, its verbs registered module by module. */
export function compileProgram(): Command {
  const program = new Command('cernanto')
    .description('plain-English sources compiled into verified agents, run on a plane')
    .usage('<command> [options]\n       cernanto <agent.cern.md | package.cern>     deploys it')
    .addHelpText(
      'after',
      // The first steps are ones a new machine can take: the plane, then
      // a precompiled example from the repository, which lands with
      // Node alone, and only then an agent of one's own, which a compile
      // needs a coding assistant for.
      [
        '',
        'Start here:',
        '  cernanto dev                                 start with a working coding assistant (uses model quota)',
        '  cernanto doctor                              check your local setup',
        "  cernanto ui                                  open the plane's UI in your browser",
        '  git clone https://github.com/cernanto/cernanto && cd cernanto/agents',
        '  cernanto deploy examples/basics/counter      land a precompiled example',
        '  cernanto call examples/basics/counter next   call it: 1, then 2',
        '  cernanto trace examples/basics/counter       read the call',
        '',
        'An agent of your own is one source file of plain English, <id>.cern.md:',
        '  cernanto ops/reminder.cern.md                compile it, prove it live and run it',
        '',
      ].join('\n'),
    )
    .version(CLI_VERSION, '--version', "the cli's version");
  program.option('--context <name>', 'the plane context for this run (the current one otherwise)');

  // The help lists the verbs in this order: the agents' every day
  // first (deploy, call, trace, ls, contract, mcp, compiled, tests, source,
  // calls, delete, restart and crash), then what a writer
  // of sources reaches for (the skill, the search of what a source can
  // use), then their accounts and settings (what is set for an agent,
  // and what its traces stand at), then the plane, then the rest.
  registerDeploy(program);
  registerCall(program);
  registerTrace(program);
  registerLs(program);
  registerContract(program);
  registerMcp(program);
  registerCompiled(program);
  registerTests(program);
  registerSource(program);
  registerCalls(program);
  registerAgent(program);
  registerRestart(program);
  registerCrash(program);
  registerSkill(program);
  registerSearch(program);
  registerAuth(program);
  registerConfig(program);
  registerTraces(program);
  registerGit(program);
  registerDev(program);
  registerDoctor(program);
  registerUi(program);
  registerLogin(program);
  registerContext(program);
  registerToken(program);
  registerCompile(program);
  // A get reads the registry with no sign-in.
  registerRegistryGet(registerRegistry(program), async () => (await registryClient(false)).client);
  registerCancel(program);
  registerCluster(program);
  registerNamespace(program);
  registerNotebook(program);
  registerCompletion(program);
  registerBareFileForm(program, unknownVerb);
  for (const [words, all] of IN_A_NAMESPACE) inNamespace(verbOf(program, words), { all });
  return program;
}
