// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

import { inlineGrants } from './granted-files.js';
import { sourceOptions } from './inline.js';
import { handedContracts } from './upload.js';
import type { Command } from 'commander';

import { CernantoError, inlineSource, readCernPackage } from '@cernanto/package-format';
import type { CernPackage, InlineOptions } from '@cernanto/package-format';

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
  sha256Of,
  treePackages,
  treeReading,
  workspaceAgentIds,
  workspaceSourceOf,
} from './landing.js';
import { watchedCompile } from './screen.js';

// `cernanto compile` checks the code and saves the unverified package beside the source. It
// prints each path and the agent's card without deploying. Leave current packages alone unless
// the caller passes `--recompile`. A `deploy` after a `compile` can reuse the code by content
// hash, check it again and run live tests.

export interface CompileFlags extends InlineOptions {
  savePackage?: string;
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
  const inline = inlineSource(targets, options);
  if (!inline) assertWorkspace(agentsRoot);
  if (options.savePackage !== undefined) {
    if (!inline || !options.savePackage.endsWith('.cern'))
      throw new Error(
        'To save a package, use --instructions or --source and give --save-package a .cern filename.',
      );
    if (existsSync(options.savePackage))
      throw new Error(
        `A file already exists at ${options.savePackage}. Choose a new .cern filename.`,
      );
  }
  // A compile reads one namespace's agents and writes none: it says
  // which, where that is not the one a person who never named a
  // namespace works in.
  write(namespaceHeader());
  let agentIds = inline
    ? [inline.agentId]
    : expandFolders(targets).map((target) => resolveAgentSelector(target));
  if (agentIds.length === 0) {
    agentIds = workspaceAgentIds(agentsRoot);
    if (agentIds.length === 0) {
      throw new Error(`no sources under ${agentsRoot}; write one and compile it`);
    }
  }
  for (const agentId of agentIds) {
    if (!inline && workspaceSourceOf(agentsRoot, agentId) === undefined) {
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
  const { toCompile, lines } = inline
    ? { toCompile: agentIds, lines: [] }
    : compileTargets(agentsRoot, agentIds, {
        asked:
          options.recompile === true || contracts !== undefined || options.newContract === true,
      });
  if (!json) for (const line of lines) write(line);
  if (toCompile.length === 0) {
    if (json) process.stdout.write(`${JSON.stringify({ status: 'ok', agents: [] }, null, 2)}\n`);
    return;
  }
  const bound = await ensureAssistant(currentPlane());
  const written: { agentId: string; path: string; digest: string }[] = [];
  const client = ServerClient.ofDeploy();
  const watched = await watchedCompile(client, toCompile, {
    ...(inline
      ? {
          importedSources: new Map([[inline.agentId, inline.text]]),
          inlineGrants: inlineGrants(agentsRoot, inline),
        }
      : {}),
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
  if (inline && report.status === 'ok') {
    const digest = report.agents.find((agent) => agent.agentId === inline.agentId)?.package;
    if (!digest) throw new Error(`The compile returned no package for ${inline.agentId}.`);
    if (!json || options.savePackage !== undefined) {
      const bytes = await client.packageGet(digest);
      if (sha256Of(bytes) !== digest)
        throw new Error('The compiled package did not match its digest.');
      if (options.savePackage !== undefined) {
        writeFileSync(options.savePackage, bytes, { flag: 'wx' });
        write(writtenLines([{ path: options.savePackage, digest }], !options.quiet, ''));
      }
      if (!json) {
        write(`${inline.agentId} compiled as ${digest}\n`);
        write(cardText(cardOfPackage(readCernPackage(bytes), { shell: commandShell() })));
      }
    }
  }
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
 * Use the same dependency checks as deploy. Include every stale source in the requested agents'
 * dependency trees. Leave current agents alone unless the user requests `--recompile` or
 * supplies or replaces a contract.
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
  sourceOptions(
    program
      .command('compile')
      .argument(
        '[agent-ids...]',
        'agent IDs, source files or folders to compile. Omit them to compile the entire workspace',
      )
      .option(
        '--recompile',
        'compile again from the source. Ignore the package beside it, the previous compile and any saved progress',
      )
      .option(
        '--contract <file>',
        'use this declaration file as the contract for one agent, even on its first compile. Skip the compatibility judgment',
      )
      .option(
        '--contracts <file>',
        'read a JSON map of agent ID to declaration file. Each entry acts like --contract for that agent',
      )
      .option(
        '--new-contract',
        'write a new contract from the source without checking it against the previous contract. In the same run, recompile any agents whose pinned contracts would break',
      )
      .option(
        '--no-ask',
        'if an agent needs a login, print the account it needs and exit with code 3 without waiting',
      )
      .option(
        '-q, --quiet',
        'show what the compiler read from each source, one dot per progress record and a final result for each agent',
      )
      .option('--utc', 'show times in UTC')
      .option('-o, --output <format>', 'table or json'),
  )
    .option(
      '--save-package <file>',
      'if you use --instructions or --source, save the package to a new .cern file',
    )
    .description(
      'compile agents without deploying them. The CLI saves each package beside its source file. If you supply the source on the command line, use --save-package to keep a local copy',
    )
    .action(async (targets: string[], options: CompileFlags) => {
      try {
        await compileAction(targets, options);
      } catch (error) {
        fail(error);
      }
    });
}
