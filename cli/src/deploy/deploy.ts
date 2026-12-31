// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import type { Command } from 'commander';

import {
  CernantoError,
  AGENT_PATH_PATTERN,
  fileURL,
  importAddress,
  inlineSource,
  PACKAGE_EXTENSION,
  isPlatformAgent,
  parsePackageRef,
  parseSourceLabels,
  readCernPackage,
  sourceFileNameOf,
} from '@cernanto/package-format';

import type { InlineOptions } from '@cernanto/package-format';
import { inlineGrants } from './granted-files.js';
import { sourceOptions } from './inline.js';
import { accountOfWords, askWords, loginCommand, pendingAsks } from '../asks.js';
import { ensureAssistant } from '../dev.js';
import { currentPlane } from '../gateway-client.js';
import type { PlaneCompileResponse } from '../gateway/types.gen.js';
import { fail, interactive, outputOf, shownPath } from '../output.js';
import {
  RegistryClient,
  fetchPackageToFile,
  registryEndpoints,
  resolvePackageRef,
} from '../registry.js';
import type { RegistryEndpoints } from '../registry.js';
import { diagnosticsSummary } from '../diagnostics.js';
import type { Diagnostic } from '../diagnostics.js';
import { ServerClient } from '../server-client.js';
import { terminalIo } from '../terminal.js';
import { offLine } from '../traces.js';
import type { TracesClient } from '../traces.js';
import { followWorkerRun } from './follow.js';
import type { WorkerFollow } from './follow.js';
import {
  agentsRootOf,
  assertWorkspace,
  expandFolders,
  foreignPackagePath,
  isBareFileTarget,
  keepPulledPackages,
  landPackages,
  resolveAgentSelector,
  treePackages,
  workspaceAgentIds,
  workspaceDefaults,
  workspaceSourceOf,
} from './landing.js';
import { afterShip, formatReport, workerNextStep, writtenLines } from './afterword.js';
import type { ShipPlane } from './afterword.js';
import type { LandingPlane } from './landing.js';
import { watchedCompile } from './screen.js';
import type { PendingAsk, WatchedCompileOptions } from './screen.js';
import { handedContracts } from './upload.js';
import type { CompileClient } from './upload.js';
import { commandNamespace, namespaceHeader, pasted } from '../namespace.js';

// `cernanto deploy` uses current workspace packages directly. The compiler updates stale code,
// runs its checks, writes or reuses tests and verifies the result on the plane. A versioned
// name always selects the registry. Look up an unversioned ID there only if the workspace has
// no source or package. An existing source or `.cern` file also works without the verb, as in
// `cernanto ops/greeter.cern.md`.

/** The flags `deploy` takes; the bare file form takes the same. */
export function deployOptions(command: Command): Command {
  return command
    .option(
      '--no-verify',
      'deploy without running live tests on the plane. This skips verification',
    )
    .option('--follow', 'follow a worker live after deployment. Exit when its program finishes')
    .option(
      '-q, --quiet',
      'show what the compiler read from each source, one dot per progress record and a final result for each agent',
    )
    .option('--utc', 'show times in UTC')
    .option(
      '--recompile',
      'compile the named agents from scratch, or all agents if none are named. Ignore their existing packages, earlier compiles and saved progress. Reuse dependencies that are up to date',
    )
    .option(
      '--fail-fast',
      'stop at the first failed test run without diagnosis or automatic repairs',
    )
    .option(
      '--no-ask',
      'if an agent needs a login, print the account it needs and exit with code 3 without waiting',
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
      '--no-deps',
      'deploy a registry package even when a dependency cannot be resolved from the registry',
    )
    .option('-o, --output <format>', 'table or json');
}

export interface DeployFlags extends InlineOptions {
  verify?: boolean;
  follow?: boolean;
  quiet?: boolean;
  utc?: boolean;
  recompile?: boolean;
  failFast?: boolean;
  /** False under `--no-ask`: nobody is here to log an account in. */
  ask?: boolean;
  contract?: string;
  contracts?: string;
  newContract?: boolean;
  deps?: boolean;
  output?: string;
}

/** The inline answer for compile asks: on a real terminal the deploy
 * answers an agent's ask in place (the words name the agent and the
 * account); a pipe gets the command hint instead. */
function inlineAsk(): { onAsk?: (target: string) => Promise<void> } {
  if (!interactive()) return {};
  return {
    onAsk: async (target: string): Promise<void> => {
      await loginCommand(currentPlane(), accountOfWords(target), terminalIo(), {
        waitFirstMs: 30_000,
      });
    },
  };
}

/** The deploy's ask watcher: the accounts agents are parked on,
 * polled while the compile runs, so an ask raised by any agent (a
 * linked module inside the agent under test included) surfaces in
 * this terminal even when no followed trace stream carries it. */
export function askWatcher(): { pendingAsks: () => Promise<PendingAsk[]> } {
  return {
    pendingAsks: async (): Promise<PendingAsk[]> =>
      (await pendingAsks(currentPlane())).map((ask) => ({
        id: ask.id,
        kind: ask.kind,
        account: askWords(ask),
        agentId: ask.agent,
        name: ask.name,
        provider: ask.provider,
        requestedAt: ask.requestedAt,
        callId: ask.callId,
      })),
  };
}

/** What a deploy argument names: the author's own agent (a source or a
 * package in the tree), a registry package (a version, or a name the
 * tree does not hold), or a `.cern` file. */
export function classifyTarget(
  argument: string,
  agentsRoot: string,
):
  | { kind: 'own'; agentId: string }
  | { kind: 'registry'; ref: string }
  | { kind: 'url'; url: string; file: string; package: boolean }
  | { kind: 'file'; path: string } {
  if (fileURL(argument)) {
    const { url, file, kind } = importAddress(argument, 'agent');
    return { kind: 'url', url, file, package: kind === 'package' };
  }
  if (argument.endsWith('.cern')) return { kind: 'file', path: argument };
  if (argument.includes('@')) return { kind: 'registry', ref: argument };
  const agentId = resolveAgentSelector(argument);
  const tree = treePackages(agentsRoot);
  if (
    workspaceSourceOf(agentsRoot, agentId) !== undefined ||
    tree.packages[agentId] !== undefined
  ) {
    return { kind: 'own', agentId };
  }
  return parsePackageRef(agentId) === undefined
    ? { kind: 'own', agentId }
    : { kind: 'registry', ref: agentId };
}

/** An id with a source in this workspace has one road, its source: a
 * package of it from elsewhere would replace the author's own agent. */
function refuseReplacing(agentsRoot: string, agentId: string): void {
  if (workspaceSourceOf(agentsRoot, agentId) === undefined) return;
  throw new CernantoError({
    kind: 'terminal',
    message: `${agentId} already exists here as your local agent (its source is in this workspace); deploy it from the source: ${pasted('deploy', agentId, agentId)}`,
  });
}

/** The file a foreign package is kept in, free for it: a source at the
 * root whose own package lives at that path keeps it, and the package
 * is refused in words. */
function foreignLanding(agentsRoot: string, agentId: string): string {
  const landing = foreignPackagePath(agentsRoot, agentId);
  const base = basename(landing, PACKAGE_EXTENSION);
  const candidate = join(agentsRoot, sourceFileNameOf(base));
  const owner = existsSync(candidate) ? candidate : undefined;
  if (owner !== undefined) {
    throw new CernantoError({
      kind: 'terminal',
      message: `${agentId} would be kept at ${shownPath(landing)}, where the package of your local agent ${shownPath(owner)} lives; rename that source, then deploy ${agentId} again`,
    });
  }
  return landing;
}

/** The flags that hand a deploy to the compiler: each applies to an
 * agent compiled from its source. */
function compilerFlags(options: DeployFlags): string[] {
  return [
    options.recompile === true ? '--recompile' : undefined,
    options.contract === undefined ? undefined : '--contract',
    options.contracts === undefined ? undefined : '--contracts',
    options.newContract === true ? '--new-contract' : undefined,
  ].filter((flag): flag is string => flag !== undefined);
}

/** A registry package or a package file lands as it is: a flag that
 * asks the compiler for it is refused before anything is fetched or
 * written. */
function refuseCompilerFlagsOnPackages(
  classified: ReturnType<typeof classifyTarget>[],
  options: DeployFlags,
): void {
  const flags = compilerFlags(options);
  const packages = classified.flatMap((one) =>
    one.kind === 'registry'
      ? [one.ref]
      : one.kind === 'file'
        ? [one.path]
        : one.kind === 'url' && one.package
          ? [one.file]
          : [],
  );
  if (flags.length === 0 || packages.length === 0) return;
  const one = packages.length === 1;
  throw new CernantoError({
    kind: 'terminal',
    message: `${flags.join(', ')} ${flags.length === 1 ? 'applies' : 'apply'} to an agent compiled from its source; ${packages.join(', ')} ${one ? 'is a package and lands' : 'are packages and land'} as ${one ? 'it is' : 'they are'}: deploy ${one ? 'it' : 'them'} without ${flags.join(' or ')}`,
  });
}

/** The workers among agents the tree holds: by the `Type:` line the
 * source states, else by the type the tree's package of the agent
 * states; a source that states none and whose package is not in the
 * tree is not known to be one here. */
function workersAmong(agentsRoot: string, agentIds: string[]): string[] {
  const tree = treePackages(agentsRoot).packages;
  return agentIds.filter((agentId) => {
    const source = workspaceSourceOf(agentsRoot, agentId);
    const stated =
      source === undefined ? undefined : parseSourceLabels(readFileSync(source, 'utf8')).type;
    if (stated !== undefined) return stated === 'worker';
    const held = tree[agentId];
    if (held === undefined) return false;
    try {
      return readCernPackage(readFileSync(held.path)).manifest.type === 'worker';
    } catch {
      return false;
    }
  });
}

/** Brings a registry package or a package file into the tree: the
 * root's `.cern/` folder, named after the agent, so it lands like the
 * tree's own and is committed like them. Answers the agent id. */
export async function fetchIntoTree(
  target: { kind: 'registry'; ref: string } | { kind: 'file'; path: string },
  agentsRoot: string,
  write: (line: string) => void,
  endpoints?: RegistryEndpoints,
): Promise<string> {
  if (target.kind === 'file') {
    const bytes = readFileSync(target.path);
    const pkg = readCernPackage(bytes);
    refuseReplacing(agentsRoot, pkg.manifest.name);
    const landing = foreignLanding(agentsRoot, pkg.manifest.name);
    mkdirSync(dirname(landing), { recursive: true });
    writeFileSync(landing, bytes);
    write(
      `${pkg.manifest.name} ${pkg.manifest.version} from ${target.path}, kept at ${shownPath(landing)}\n`,
    );
    return pkg.manifest.name;
  }
  const registry = new RegistryClient(endpoints ?? (await registryEndpoints()));
  const picked = await resolvePackageRef(registry, target.ref);
  refuseReplacing(agentsRoot, picked.name);
  const landing = foreignLanding(agentsRoot, picked.name);
  mkdirSync(dirname(landing), { recursive: true });
  await fetchPackageToFile(registry, picked, landing);
  write(
    `${target.ref.includes('@') ? '' : `no ${picked.name} in the tree; `}deploying ${picked.name}@${picked.version} from the registry, kept at ${shownPath(landing)}\n`,
  );
  if (picked.deprecated !== undefined) {
    write(`warning: ${picked.name} is deprecated: ${picked.deprecated}\n`);
  }
  return picked.name;
}

/** The plane's refusal of the namespace a command acts in, thrown as it
 * was said. The read is the plane's listing of that namespace's agents,
 * which the plane refuses for a namespace it does not have. A plane
 * that could not be read just now (it is starting, a front answered in
 * its place) refuses nothing here, and what follows meets it. */
async function emptyNamespace(
  client: Pick<LandingPlane, 'entries'>,
  requireListing: boolean,
): Promise<boolean> {
  if (client.entries === undefined) return false;
  try {
    // The deploy client includes the platform's entries in the listing.
    return (await client.entries()).every((entry) => isPlatformAgent(entry.agentId));
  } catch (error) {
    if (requireListing || (error instanceof CernantoError && error.kind === 'terminal'))
      throw error;
    return false;
  }
}

/** What a deploy asks of the plane: the compile, the landing, the
 * afterword's reads and a worker's follow. The plane's client answers
 * all of it; a proof hands its own. */
export type DeployPlane = CompileClient &
  LandingPlane &
  ShipPlane &
  Pick<ServerClient, 'callsStream' | 'call'> &
  Partial<Pick<ServerClient, 'installDefaults' | 'importFile'>> & {
    /** The plane's versions, to tell a worker whose entry the ship
     * did not roll; a plane without them reads every worker as rolled. */
    versions?(): Promise<{ agentId?: string; version: number }[]>;
    /** One setting of the plane, for the registry's hosts; a plane
     * without the function leaves them at the public registry's. */
    configGet?(key: string): Promise<{ value?: unknown }>;
    /** Runs a worker's program again. */
    agentStart?(agentId: string): Promise<unknown>;
    /** The plane's listing, for what a followed worker's traces stand
     * at; a plane without it reads every worker as followed. */
    ls?: TracesClient['ls'];
  };

/** Each agent's newest version number, off the plane; none when
 * the plane does not answer them. */
async function newestVersions(plane: DeployPlane): Promise<Map<string, number> | undefined> {
  if (plane.versions === undefined) return undefined;
  try {
    const newest = new Map<string, number>();
    for (const version of await plane.versions()) {
      if (version.agentId === undefined) continue;
      newest.set(version.agentId, Math.max(newest.get(version.agentId) ?? 0, version.version));
    }
    return newest;
  } catch {
    return undefined;
  }
}

/** What a proof hands a deploy in place of the process's own: the
 * plane, the workspace root, the two streams, the coding assistant guard and the
 * asks' terminal. */
export interface DeploySeams {
  client?: DeployPlane;
  agentsRoot?: string;
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
  assistant?: () => Promise<void>;
  asks?: Pick<WatchedCompileOptions, 'onAsk' | 'pendingAsks'>;
  /** What ends the process once every followed run has ended. */
  exit?: (code: number) => void;
}

/** The deploy itself, for the verb and for the bare file form. */
export async function deployAction(
  targets: string[],
  options: DeployFlags,
  seams: DeploySeams = {},
): Promise<void> {
  const json = outputOf(options).output === 'json';
  const stdout = seams.stdout ?? ((text: string): void => void process.stdout.write(text));
  const stderr = seams.stderr ?? ((text: string): void => void process.stderr.write(text));
  // The deploy's own lines. Under `-o json` the output is the one
  // document, and the lines go to the error stream beside it.
  const write = json ? stderr : stdout;
  const startedAt = Date.now();
  const agentsRoot = seams.agentsRoot ?? agentsRootOf();
  // An inline ID is never expanded as a directory or looked up in the registry.
  const inline = inlineSource(targets, options);
  const remoteOnly =
    inline !== undefined || (targets.length > 0 && targets.every((t) => fileURL(t) !== undefined));
  if (!remoteOnly) assertWorkspace(agentsRoot);
  const classified = (inline ? [] : targets)
    .flatMap((t) => (fileURL(t) ? [t] : expandFolders([t])))
    .map((target) => classifyTarget(target, agentsRoot));
  refuseCompilerFlagsOnPackages(classified, options);
  const client: DeployPlane = seams.client ?? ServerClient.ofDeploy();
  // A deploy changes the plane, so it says the namespace it lands in
  // first, where that is not the one a person who never named a
  // namespace works in.
  const header = seams.client === undefined ? namespaceHeader() : '';
  if (header !== '') write(header);
  let agentIds: string[] = [];
  // Only a registry target needs the plane's registry settings.
  let endpoints: RegistryEndpoints | undefined;
  const sources = new Map<string, string>();
  const staged = new Map<string, string>();
  const remoteWorkers = new Set<string>();
  if (inline) {
    sources.set(inline.agentId, inline.text);
    if (parseSourceLabels(inline.text).type === 'worker') remoteWorkers.add(inline.agentId);
    agentIds.push(inline.agentId);
  }
  for (const one of classified) {
    if (one.kind === 'url') {
      if (!client.importFile) throw new Error('This client cannot import agent URLs.');
      const imported = await client.importFile(one.url, 'agent');
      if (imported.file !== one.file)
        throw new Error('The platform returned an unexpected filename.');
      const id = one.package ? imported.manifest?.['name'] : one.file.replace(/\.cern\.md$/i, '');
      if (
        typeof id !== 'string' ||
        !AGENT_PATH_PATTERN.test(id) ||
        isPlatformAgent(id) ||
        id === 'cernanto'
      ) {
        throw new Error(
          'The remote agent needs a valid non-platform id. Use a lowercase filename with single hyphens for a source.',
        );
      }
      refuseReplacing(agentsRoot, id);
      if (one.package) {
        if (
          imported.kind !== 'package' ||
          !imported.digest ||
          !/^sha256:[a-f0-9]{64}$/.test(imported.digest)
        )
          throw new Error('The platform did not return a verified package.');
        staged.set(id, imported.digest);
        if (imported.manifest?.['type'] === 'worker') remoteWorkers.add(id);
      } else {
        if (imported.kind !== 'source' || !imported.text)
          throw new Error('The platform did not return an agent source.');
        sources.set(id, imported.text);
        if (parseSourceLabels(imported.text).type === 'worker') remoteWorkers.add(id);
      }
      agentIds.push(id);
      continue;
    }
    if (one.kind === 'own') {
      agentIds.push(one.agentId);
      continue;
    }
    if (one.kind === 'registry') endpoints ??= await registryEndpoints(client);
    agentIds.push(await fetchIntoTree(one, agentsRoot, write, endpoints));
  }
  const local = (id: string): boolean => !sources.has(id) && !staged.has(id);
  for (const id of [...sources.keys(), ...staged.keys()]) {
    if (agentIds.indexOf(id) !== agentIds.lastIndexOf(id))
      throw new Error(`Agent "${id}" was given more than once.`);
  }
  const workersFor = (ids: string[]): string[] => {
    const own = ids.filter(local);
    return [
      ...(own.length ? workersAmong(agentsRoot, own) : []),
      ...ids.filter((id) => remoteWorkers.has(id)),
    ];
  };
  // The agents the deploy was asked for by name: a deploy with no
  // target names none.
  const named = [...new Set(agentIds)];
  if (agentIds.length === 0) {
    // No ids: the whole workspace, in the plane's order. On a fresh
    // plane every unchanged package lands as it is.
    agentIds = workspaceAgentIds(agentsRoot);
    if (agentIds.length === 0) {
      throw new Error(`no sources under ${agentsRoot}; write one and deploy it`);
    }
  }
  // The contract names one agent: the deploy's only target. Read here,
  // on the operator's machine; the plane receives its text.
  let contracts: Record<string, string> | undefined;
  if (options.contract !== undefined) {
    const only = agentIds[0];
    if (agentIds.length !== 1 || only === undefined) {
      throw new CernantoError({
        kind: 'terminal',
        message: '--contract applies to exactly one agent; deploy that agent alone',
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
  // --follow: the run-once/inline worker shape. A worker the deploy
  // names is followed from before the ship, so its run's first record
  // is on the wire before the controller starts it; a worker the ship
  // brings along is followed from the deploy's own moment. The follows
  // stay silent while the deploy prints its own lines, then take over
  // until every followed run ends (a failed run exits 1). Ctrl-c
  // detaches: the run is the plane's and continues.
  /** Each agent's newest version before the ship, under --follow. */
  let versionsBefore: Map<string, number> | undefined;
  const follows = new Map<string, WorkerFollow>();
  const follow = (agentId: string): WorkerFollow => {
    const open =
      follows.get(agentId) ??
      followWorkerRun(client, agentId, {
        write,
        silent: json,
        since: startedAt,
        ...(options.utc === true ? { utc: true } : {}),
      });
    follows.set(agentId, open);
    return open;
  };
  if (options.follow === true) {
    for (const agentId of workersFor(agentIds)) follow(agentId);
    await Promise.all([...follows.values()].map((open) => open.opened));
  }
  const stopFollows = (): void => {
    for (const open of follows.values()) open.stop();
  };
  /** Hands the terminal to the follows of the workers that shipped,
   * until each run ends; a follow of an agent that did not ship stops. */
  const followShipped = async (shipped: string[]): Promise<void> => {
    if (options.follow !== true) return;
    // A worker whose traces are off makes no record to follow: its run
    // cannot be seen from here, so the deploy says so and does not wait
    // for an end it would never hear.
    const unseen: string[] = [];
    const { ls } = client;
    if (ls !== undefined) {
      for (const agentId of shipped) {
        const line = await offLine({ ls: (agent) => ls.call(client, agent) }, agentId);
        if (line === undefined) continue;
        unseen.push(agentId);
        write(`not followed: ${line}`);
      }
    }
    const seen = shipped.filter((agentId) => !unseen.includes(agentId));
    for (const [agentId, open] of follows) {
      if (!seen.includes(agentId)) open.stop();
    }
    const followed = seen.map((agentId) => follow(agentId));
    if (followed.length === 0) {
      if (unseen.length === 0) write('nothing to follow: no worker was deployed\n');
      return;
    }
    await Promise.all(followed.map((open) => open.opened));
    const detach = (): void => {
      for (const open of followed) open.stop();
      if (!json) {
        write('\ndetached: the program continues on the plane\n');
        for (const open of followed) {
          write(
            `  follow it: ${pasted('trace', `${open.agentId} -f`, open.agentId)}   stop and remove it: ${pasted('delete', open.agentId, open.agentId)}\n`,
          );
        }
      }
      process.exit(0);
    };
    process.once('SIGINT', detach);
    for (const open of followed) open.go();
    const outcomes = await Promise.all(followed.map((open) => open.done));
    process.removeListener('SIGINT', detach);
    if (outcomes.some((outcome) => outcome.outcome === 'failed')) process.exitCode = 1;
    // The runs ended and the deploy's words are out: the process ends
    // here, as a trace's follow does, whatever watch still holds the
    // loop.
    (seams.exit ?? process.exit)(process.exitCode === undefined ? 0 : Number(process.exitCode));
  };
  const written: { agentId: string; path: string; digest: string }[] = [];
  /** The tests each compiled agent passed, off the compile's screen, for its card. */
  let testsByAgent: Record<string, number> = {};
  /** The diagnostics the deploy ends on: the size warning and the
   * plan's source issues. */
  let diagnostics: Diagnostic[] = [];
  const compileOptions = {
    // An ask is answered in this terminal, or named with its command on
    // a pipe; under `--no-ask` it ends the deploy, and nothing waits.
    ...(seams.asks ?? (options.ask === false ? askWatcher() : { ...inlineAsk(), ...askWatcher() })),
    ...(options.ask === false ? { noAsk: true } : {}),
    agentsRoot,
    ...(sources.size ? { importedSources: sources } : {}),
    ...(inline ? { inlineGrants: inlineGrants(agentsRoot, inline) } : {}),
    verify: options.verify !== false,
    deploy: true,
    ...(options.newContract === true ? { newContract: true } : {}),
    onPackageWritten: (entry: { agentId: string; path: string; digest: string }) => {
      written.push(entry);
    },
    ...(options.quiet === undefined ? {} : { quiet: options.quiet }),
    ...(options.utc === undefined ? {} : { utc: options.utc }),
    ...(options.recompile === undefined ? {} : { recompile: options.recompile }),
    ...(options.failFast === undefined ? {} : { failFast: options.failFast }),
    ...(contracts === undefined ? {} : { contracts }),
    write,
    json,
  };
  try {
    // The road: a target whose package in the tree is current for its
    // source lands as it is, with its current workspace dependencies,
    // through the plane's landing. The compiler handles a recompile,
    // a given contract or a new contract.
    // THE NAMESPACE IS THE PLANE'S TO REFUSE, BEFORE ANYTHING LANDS OR
    // COMPILES. The plane's agents of the command's namespace are read
    // first: a namespace the plane does not have is refused there, in
    // the plane's own words, and that refusal is the command's. A
    // landing the plane refused for its namespace would otherwise be
    // handed to the compile, which compiles and is refused at its ship.
    const defaults = targets.length === 0 ? workspaceDefaults(agentsRoot, agentIds) : {};
    const hasDefaults = Object.keys(defaults).length > 0;
    const fresh = await emptyNamespace(client, hasDefaults);
    const initialize = async (): Promise<void> => {
      if (!hasDefaults || !fresh) return;
      if (!client.installDefaults)
        throw new Error('This client cannot install workspace defaults.');
      try {
        const { added, kept } = await client.installDefaults(defaults);
        if (!options.quiet && !json) {
          write(
            `initial interface providers: ${String(added)} set, ${String(kept)} already configured\n`,
          );
        }
      } catch (error) {
        throw new Error(
          `The workspace landed, but its initial providers could not be set: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    };
    // The plane's agents before the ship tell whether a named worker rolled.
    if (workersFor(named).length > 0) {
      versionsBefore = await newestVersions(client);
    }
    // Remote packages remain on the plane. Only their verified digests are handed to land.
    const external = staged.size
      ? await client.land({
          targets: [...staged.values()],
          installed: true,
          ...(options.deps === false ? { noDeps: true } : {}),
        })
      : undefined;
    for (const warning of external?.warnings ?? []) write(`warning: ${warning}\n`);
    const ownIds = agentIds.filter(local);
    const landing =
      !ownIds.length ||
      options.recompile === true ||
      contracts !== undefined ||
      options.newContract === true
        ? {
            landed: [],
            toCompile: ownIds.map((agentId) => ({ agentId, reason: '' })),
          }
        : await landPackages(client, ownIds, {
            agentsRoot,
            verify: options.verify !== false,
            ...(options.deps === false ? { noDeps: true } : {}),
            // The log explains a first compile ("no package in the tree;
            // compiling it") and names each landed package with its
            // version and digest; the quiet form's `compiling` line and
            // its `landed N packages` line say what the author needs.
            onLine: (line: string) => {
              if (
                options.quiet === true &&
                !json &&
                /(: no package in the tree; compiling it|^landed \S+ \S+ \(sha256:[0-9a-f]+\.\.\.\))\n$/.test(
                  line,
                )
              )
                return;
              write(line);
            },
          });
    const landed = [...landing.landed, ...(external?.landed ?? [])];
    const compileTargets = [...landing.toCompile.map((one) => one.agentId), ...sources.keys()];
    // The named agents that landed as they were, in the order they
    // were named: each ends as a compiled one does. One that went on to
    // the compile is the compile's; a dependency that came along, and every
    // agent of a deploy that named none, keeps its landed line.
    const landedIds = new Set(landed.map((landed) => landed.agentId));
    const landedTargets = named.filter(
      (agentId) => landedIds.has(agentId) && !compileTargets.includes(agentId),
    );
    let report: PlaneCompileResponse | undefined;
    if (compileTargets.length === 0) {
      await initialize();
      if (json) {
        stdout(`${JSON.stringify({ status: 'ok', landed, agents: [] }, null, 2)}\n`);
      } else {
        write(
          `landed ${String(landed.length)} package${landed.length === 1 ? '' : 's'}; nothing to compile
`,
        );
      }
    } else {
      // The guard answers the coding assistant the plane binds, whose
      // stream the screen follows; a seam standing in for it names none.
      let bound: string | undefined;
      if (seams.assistant === undefined) bound = await ensureAssistant(currentPlane());
      else await seams.assistant();
      const watched = await watchedCompile(client, compileTargets, {
        ...compileOptions,
        ...(bound === undefined ? {} : { assistant: `cernanto/assistant/${bound}` }),
      });
      report = watched.response;
      testsByAgent = watched.tests;
      diagnostics = watched.diagnostics;
      if (
        report.status === 'ok' &&
        !report.agents.some((agent) => agent.verification === 'waiting')
      ) {
        await initialize();
      }
      if (json) {
        stdout(
          `${JSON.stringify(landed.length === 0 ? report : { ...report, landed }, null, 2)}\n`,
        );
      } else {
        write(formatReport(report));
        // The packages written back beside their sources: the tree is the
        // record, so the author commits them with the sources; the log
        // names them, the quiet form leaves it to the guide.
        if (options.quiet !== true) write(writtenLines(written, true, 'commit it with its source'));
      }
      if (report.status !== 'ok') {
        stopFollows();
        // A compile that failed ends on its diagnostics: the source issues
        // that stopped it.
        const refused = diagnosticsSummary(diagnostics);
        if (!json && refused !== '') write(`\n${refused}`);
        process.exitCode = report.status === 'source-gate-failure' ? 2 : 1;
        return;
      }
      // An agent left waiting on the operator has not passed: the deploy
      // ships what was compiled (an `auth login` resumes the parked call) and
      // exits with a failure, because its tests did not run.
      if (report.agents.some((agent) => agent.verification === 'waiting')) {
        process.exitCode = 1;
      }
    }
    // The workers this deploy shipped: the ones that landed as they
    // were, and the ones the compile shipped.
    const workers =
      options.follow === true
        ? [
            ...new Set([
              ...workersFor(landed.map((landed) => landed.agentId)),
              ...(report?.entries ?? [])
                .filter((entry) => entry.type === 'worker')
                .map((entry) => entry.agentId),
            ]),
          ]
        : [];
    // A worker named in this deploy whose entry the ship did not roll (an
    // unchanged package lands as it is) runs its program again: for a
    // program, deploy means run. A worker the ship brought along is
    // left as it is.
    const namedWorkers = workersFor(named).filter((agentId) =>
      landed.some((landed) => landed.agentId === agentId),
    );
    if (namedWorkers.length > 0 && client.agentStart !== undefined) {
      const versionsAfter = await newestVersions(client);
      for (const agentId of namedWorkers) {
        const rolled =
          versionsBefore === undefined ||
          versionsAfter === undefined ||
          (versionsAfter.get(agentId) ?? 0) > (versionsBefore.get(agentId) ?? 0);
        if (rolled) continue;
        write(`${agentId} is unchanged; running its program again\n`);
        await client.agentStart(agentId);
      }
    }
    // What the plane pulled from the registry for these agents is kept
    // in the workspace, as a package deployed from a file is.
    if (!remoteOnly)
      await keepPulledPackages(
        client,
        agentsRoot,
        [
          ...named,
          ...landed.map((landed) => landed.agentId),
          ...(report?.entries ?? []).map((entry) => entry.agentId),
        ],
        write,
      );
    // One ending for everything the deploy shipped, compiled or landed.
    const { shipped, linkedOnly } = await afterShip(
      client,
      {
        agents: report?.agents ?? [],
        entries: report?.entries ?? [],
        ...(report?.shipped === undefined ? {} : { shipped: report.shipped }),
        landed: landedTargets,
      },
      {
        write,
        card: !json,
        follow: workers.length > 0,
        quiet: options.quiet === true,
        tests: testsByAgent,
        address: { plane: currentPlane().baseUrl, namespace: commandNamespace() },
      },
    );
    if (report !== undefined) {
      if (report.entries.length === 0 && linkedOnly === 0) {
        throw new Error(`no package was produced for "${compileTargets.join(', ')}"`);
      }
      if (shipped === 0) write('nothing joined the plane\n');
    }
    // The deploy ends on its diagnostics when it has any, after the
    // cards, as a compiler does: each on its line, then their count.
    const summary = diagnosticsSummary(diagnostics);
    if (!json && summary !== '') write(`\n${summary}`);
    await followShipped(workers);
  } catch (error) {
    stopFollows();
    throw error;
  }
}

export function registerDeploy(program: Command): void {
  sourceOptions(
    deployOptions(
      program
        .command('deploy')
        .argument(
          '[targets...]',
          'agent IDs, source files, folders (including subfolders), registry packages (name or name@version), .cern files or public URLs (.cern.md over HTTP or HTTPS, .cern over HTTPS only). Omit targets to deploy the workspace',
        )
        .description('deploy an agent on the plane, compiling and testing it as needed'),
    ),
  ).action(async (targets: string[], options: DeployFlags) => {
    try {
      await deployAction(targets, options);
    } catch (error) {
      fail(error);
    }
  });
}

/** The bare file form: `cernanto ops/greeter.cern.md` deploys the source,
 * `cernanto ./x.cern` the package file. Registered as the default
 * command; any other word is left to the verbs. */
export function registerBareFileForm(program: Command, unknownVerb: (word: string) => never): void {
  deployOptions(
    program.command('file', { isDefault: true, hidden: true }).argument('[targets...]'),
  ).action(async (targets: string[], options: DeployFlags) => {
    try {
      const first = targets[0];
      if (first === undefined) {
        program.outputHelp();
        return;
      }
      for (const target of targets) {
        if (!isBareFileTarget(target)) unknownVerb(target);
      }
      await deployAction(targets, options);
    } catch (error) {
      fail(error);
    }
  });
}

export { workerNextStep };
