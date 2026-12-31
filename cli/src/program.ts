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
import { registerMap } from './map.js';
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

// Each module registers a command here. Keep the tree independent of process setup so tests can
// inspect it without starting a plane. main.ts handles the context override, startup and exit
// codes.

/**
 * Suggest the Cernanto command for a familiar name from another tool. These hints do not
 * register aliases.
 */
const SYNONYMS: [RegExp, string][] = [
  [/^(top|list|ps)$/, 'cernanto ls lists your agents'],
  [/^invoke$/, 'cernanto call <agent> <function> calls one of its functions'],
  [/^logs?$/, "follow an agent's calls with cernanto trace <agent> -f"],
  [/^(health|status)$/, 'cernanto doctor checks the local setup. cernanto ls lists your agents'],
  [/^(install|apply|up)$/, 'cernanto deploy <x> deploys an agent, a file or a registry package'],
  [/^build$/, 'cernanto compile writes the package without deploying'],
  [/^(rm|remove|uninstall|undeploy)$/, 'cernanto delete <x> undeploys an agent'],
  [/^init$/, 'write a .cern.md file and run cernanto deploy <file>'],
  [/^runs$/, 'cernanto calls lists recent calls'],
  [/^skills$/, 'cernanto skill installs the agent writing guide for your coding assistant'],
  [
    /^describe$/,
    'use cernanto contract <agent> for functions, cernanto compiled <agent> for code, cernanto tests <agent> for tests or cernanto source <agent> for the source',
  ],
  [/^code$/, 'cernanto compiled <agent> prints the generated code'],
  [/^(spec|page)$/, 'cernanto source <agent> prints the source an agent was compiled from'],
  [/^(deps|tree)$/, 'cernanto map <agent> shows dependencies and the agents that use it'],
  [
    /^(publish|info|yank|deprecate|star|unstar|report)$/,
    'use cernanto registry publish <x>, cernanto registry yank or cernanto registry deprecate',
  ],
  [
    /^(find|lookup|discover)$/,
    'cernanto search <text> finds what a source can use: agents, MCP servers, OpenAPI documents, npm packages',
  ],
  [
    /^(get|fetch|pull|clone|download)$/,
    'cernanto registry get <name or folder/> downloads packages and their source into this workspace',
  ],
  [
    /^(start|run|up)$/,
    'run an agent with cernanto deploy <x>. To start a module on its own, use cernanto call <module> <function>. To restart a service, worker or job, use cernanto restart <x>',
  ],
  [
    /^(stop|pause|resume|down)$/,
    'cernanto delete <x> stops and removes an agent. For a standalone module, use <module>-standalone. Use cernanto restart <x> to start the program over',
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
  [/^(events|history)$/, 'cernanto calls lists recent calls'],
];

/**
 * Each command below accepts `-n` and `--namespace`. A true flag also enables `-A` and
 * `--all-namespaces` for listings. Register these options on the individual commands because
 * the registry's token command has its own `--namespace`. The commands `dev`, `ui`, `login`,
 * `context`, `token`, `registry`, `cluster` and `skill` operate independently of
 * this selection. `cancel` uses a call ID that is unique across the plane.
 */
const IN_A_NAMESPACE: [string[], boolean][] = [
  [['deploy'], false],
  [['file'], false],
  [['compile'], false],
  [['completion'], false],
  [['call'], false],
  [['trace'], false],
  [['ls'], true],
  [['contract'], false],
  [['map'], false],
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

/** Find a command by following its path through the command tree. */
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

/** Register the commands in the order they appear in help. */
export function compileProgram(): Command {
  const program = new Command('cernanto')
    .description('compile, test and run agents written in plain English')
    .usage('<command> [options]\n       cernanto <agent.cern.md | package.cern>     deploys it')
    .addHelpText(
      'after',
      // Start with a precompiled example that only needs Node. Compiling your own agent also
      // needs a coding assistant.
      [
        '',
        'Start here:',
        '  cernanto dev                                 start with a working coding assistant (uses model quota)',
        '  cernanto doctor                              check your local setup',
        "  cernanto ui                                  open the plane's UI in your browser",
        '  git clone https://github.com/cernanto/cernanto && cd cernanto/agents',
        '  cernanto deploy examples/basics/counter      deploy a precompiled example',
        '  cernanto call examples/basics/counter next   get 1 on the first call, 2 on the next',
        '  cernanto trace examples/basics/counter       inspect the call',
        '',
        'To write your own agent, save its instructions in <id>.cern.md and run',
        '  cernanto ops/reminder.cern.md                compile, test and run the agent',
        '',
      ].join('\n'),
    )
    .version(CLI_VERSION, '--version', 'show the CLI version');
  program.option('--context <name>', 'use this plane context for this command only');

  // Keep everyday commands first in the help output, followed by authoring tools, accounts,
  // settings and plane management.
  registerDeploy(program);
  registerCall(program);
  registerTrace(program);
  registerLs(program);
  registerContract(program);
  registerMap(program);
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
