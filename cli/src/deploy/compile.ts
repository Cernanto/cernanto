// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';

import { handedContracts } from './upload.js';
import type { Command } from 'commander';

import { CernantoError, readCernPackage } from '@cernanto/package-format';
import type { CernPackage } from '@cernanto/package-format';

import { cardOfPackage } from '../card.js';
import { diagnosticsSummary } from '../diagnostics.js';
import { cardText } from '../card-view.js';
import type { CommandShell } from '../card-view.js';
import { ensureAssistant } from '../dev.js';
import { currentPlane } from '../gateway-client.js';
import { namespaceHeader } from '../namespace.js';
import { commandShell, fail, outputOf } from '../output.js';
import { ServerClient } from '../server-client.js';
import { formatReport, writtenLines } from './afterword.js';
import { askWatcher } from './deploy.js';
import {
  agentsRootOf,
  assertWorkspace,
  expandFolders,
  resolveAgentSelector,
  treePackages,
  treeReading,
  workspaceAgentIds,
  workspaceSourceOf,
} from './landing.js';
import { watchedCompile } from './screen.js';

// `cernanto compile`: stage one of the pipeline. The compiler amends
// the package over the previous compile, gates it and writes it beside
// the source, unverified, and stops before the ship; the compile ends on
// where each package landed and its card. A current package is
// reported and left alone unless `--recompile`. A `deploy` of the same
// source after a `compile` reuses the compiled code: the compile cache is
// content-addressed, so the deploy re-gates the compiled bytes and goes
// straight to the live tests.

export interface CompileFlags {
  recompile?: boolean;
  /** False under `--no-ask`: nobody is here to log an account in. */
  ask?: boolean;
  contract?: string;
  contracts?: string;
  newContract?: boolean;
  quiet?: boolean;
  utc?: boolean;
  output?: string;
}

export async function compileAction(targets: string[], options: CompileFlags): Promise<void> {
  const json = outputOf(options).output === 'json';
  // The compile's own lines. Under `-o json` the output is the one
  // document, and the lines go to the error stream beside it.
  const write = (line: string): void => {
    if (json) process.stderr.write(line);
    else process.stdout.write(line);
  };
  const agentsRoot = agentsRootOf();
  assertWorkspace(agentsRoot);
  // A compile reads one namespace's agents and writes none: it says
  // which, where that is not the one a person who never named a
  // namespace works in.
  write(namespaceHeader());
  let agentIds = expandFolders(targets).map((target) => resolveAgentSelector(target));
  if (agentIds.length === 0) {
    agentIds = workspaceAgentIds(agentsRoot);
    if (agentIds.length === 0) {
      throw new Error(`no sources under ${agentsRoot}; write one and compile it`);
    }
  }
  for (const agentId of agentIds) {
    if (workspaceSourceOf(agentsRoot, agentId) === undefined) {
      throw new CernantoError({
        kind: 'terminal',
        message: `no source for "${agentId}" under ${agentsRoot}; compile takes the workspace's own agents`,
      });
    }
  }
  let contracts: Record<string, string> | undefined;
  if (options.contract !== undefined) {
    const only = agentIds[0];
    if (agentIds.length !== 1 || only === undefined) {
      throw new CernantoError({
        kind: 'terminal',
        message: '--contract applies to exactly one agent; compile that agent alone',
      });
    }
    contracts = { [only]: readFileSync(options.contract, 'utf8') };
  }
  if (options.contracts !== undefined) {
    contracts = { ...contracts, ...handedContracts(options.contracts, agentIds) };
  }
  if (contracts !== undefined && options.newContract === true) {
    throw new CernantoError({
      kind: 'terminal',
      message:
        '--contract and --new-contract exclude each other: keep the given contract, or let the session write a new one',
    });
  }
  const { toCompile, lines } = compileTargets(agentsRoot, agentIds, {
    asked: options.recompile === true || contracts !== undefined || options.newContract === true,
  });
  if (!json) for (const line of lines) write(line);
  if (toCompile.length === 0) {
    if (json) process.stdout.write(`${JSON.stringify({ status: 'ok', agents: [] }, null, 2)}\n`);
    return;
  }
  const bound = await ensureAssistant(currentPlane());
  const written: { agentId: string; path: string; digest: string }[] = [];
  const watched = await watchedCompile(ServerClient.ofDeploy(), toCompile, {
    ...(bound === undefined ? {} : { assistant: `cernanto/assistant/${bound}` }),
    verify: false,
    deploy: false,
    // Under `--no-ask` an account a compile asks for ends it at once.
    ...(options.ask === false ? { ...askWatcher(), noAsk: true } : {}),
    agentsRoot,
    ...(options.newContract === true ? { newContract: true } : {}),
    onPackageWritten: (entry) => {
      written.push(entry);
    },
    ...(options.quiet === undefined ? {} : { quiet: options.quiet }),
    ...(options.utc === undefined ? {} : { utc: options.utc }),
    ...(options.recompile === undefined ? {} : { recompile: options.recompile }),
    ...(contracts === undefined ? {} : { contracts }),
    write,
    json,
  });
  const report = watched.response;
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    write(formatReport(report));
    write(
      compileEnding(written, {
        agentsRoot,
        ...(options.quiet === undefined ? {} : { quiet: options.quiet }),
      }),
    );
    // The compile ends on its diagnostics when it has any, as a
    // compiler does: the size warning and the plan's source issues, each
    // on its line, then their count.
    const summary = diagnosticsSummary(watched.diagnostics);
    if (summary !== '') write(`\n${summary}`);
  }
  if (report.status !== 'ok') process.exitCode = report.status === 'source-gate-failure' ? 2 : 1;
}

/**
 * What a compile takes of the agents it was named, by the judgement a
 * deploy makes: every stale package in a named agent's closure is the
 * compile's own target, the agent itself when it is stale and each
 * moved source beneath it, so both verbs send the same agents. An
 * agent with nothing stale in its closure is current and left alone. A
 * compile that was asked for (`--recompile`, a contract handed in, a
 * new contract) takes the agents named, whatever the tree says.
 *
 * @param agentsRoot - The workspace.
 * @param agentIds - The agents the command names.
 * @param options - `asked` when the compile was asked for whatever the tree says.
 * @returns The agents to compile, and the lines that say what was judged.
 * @example
 * compileTargets(root, ['ops/app'], { asked: false });
 * // => { toCompile: ['ops/util'], lines: ['ops/util: its source moved since the package was compiled; compiling it\n'] }
 */
export function compileTargets(
  agentsRoot: string,
  agentIds: readonly string[],
  options: { asked: boolean },
): { toCompile: string[]; lines: string[] } {
  if (options.asked) return { toCompile: [...agentIds], lines: [] };
  const { judge, stale } = treeReading(agentsRoot, treePackages(agentsRoot), agentIds);
  const toCompile: string[] = [];
  const lines: string[] = [];
  for (const agentId of agentIds) {
    const found = stale(agentId, new Set());
    const currency = judge(agentId);
    if (found.length === 0 && currency.current) {
      lines.push(
        `${agentId} is current (${currency.digest.slice(0, 19)}...); nothing to compile\n`,
      );
      continue;
    }
    for (const one of found) {
      if (toCompile.includes(one.agentId)) continue;
      toCompile.push(one.agentId);
      // An agent nobody named is compiled for a reason its author reads.
      if (!agentIds.includes(one.agentId))
        lines.push(`${one.agentId}: ${one.reason}; compiling it\n`);
    }
  }
  return { toCompile, lines };
}

/**
 * The ending of a compile, one for every package it wrote: where the
 * package landed (`wrote ops/.cern/greeter.cern`, the digest in the
 * log) and, beneath it, the card the package gets: `contract`'s
 * rendering read off the package and the workspace beside it, since
 * what an author compiles for is the contract. A package that does not
 * read ends on its wrote line.
 *
 * @param written - The packages written, each by path and digest.
 * @param options - The workspace the packages lie in, the log form and the shell.
 * @returns The lines, with their newlines; empty when nothing was written.
 * @example
 * write(compileEnding(written, { agentsRoot }));
 */
export function compileEnding(
  written: { path: string; digest: string }[],
  options: { agentsRoot: string; quiet?: boolean; shell?: CommandShell },
): string {
  let text = '';
  for (const entry of written) {
    text += writtenLines([entry], options.quiet !== true, '');
    let pkg: CernPackage;
    try {
      pkg = readCernPackage(readFileSync(entry.path));
    } catch {
      continue;
    }
    const card = cardOfPackage(pkg, {
      agentsRoot: options.agentsRoot,
      shell: options.shell ?? commandShell(),
    });
    text += `\n${cardText(card)}\n`;
  }
  return text;
}

export function registerCompile(program: Command): void {
  program
    .command('compile')
    .argument(
      '[agent-ids...]',
      'the agents to compile, by id, source file or folder (none: the whole workspace)',
    )
    .option(
      '--recompile',
      'compile again from the source: the package beside it, the previous compile and the resume seed ignored',
    )
    .option(
      '--contract <file>',
      "use this declaration file as the one agent's contract, whether or not a previous package or a deployed agent exists, with no judgment",
    )
    .option(
      '--contracts <file>',
      'a JSON map of agent id to declaration file: the contract each named agent keeps, as --contract hands one',
    )
    .option(
      '--new-contract',
      'skip the compatibility judgment and the anchor: the session writes a new contract from the source, and the consumers whose pinned contract breaks are recompiled in the same run',
    )
    .option(
      '--no-ask',
      'never wait for a login: when an agent asks for an account, end at once, name the login it needs and exit 3',
    )
    .option(
      '-q, --quiet',
      'the quiet form: what the compile read from each source, a dot per record while it works, one verdict line per agent',
    )
    .option('--utc', 'times in utc instead of local time')
    .option('-o, --output <format>', 'table or json')
    .description('compile an agent and write its package beside the source; nothing ships')
    .action(async (targets: string[], options: CompileFlags) => {
      try {
        await compileAction(targets, options);
      } catch (error) {
        fail(error);
      }
    });
}
