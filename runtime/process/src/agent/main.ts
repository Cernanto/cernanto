// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// `cernanto-agent`: one command that takes a package and
// runs it, in one process. It finds its folder under the plane's root
// by the root's convention and the version's name, materializes the
// package into the folder when the folder is not current for it (the
// package read, the glue written, `npm ci` from the lock, the runtime
// linked), imports the served definition from the folder and serves,
// until it is told to stop. A materialize that fails is a boot that
// fails: loud, in the copy's error stream.
//
//   cernanto-agent <version> <copy> <attempt>   a copy on a plane; the record names the rest
//   cernanto-agent cernanto/host                   the host job, by the release's own package of it
//   cernanto-agent --detach <what to run>          the same, started as its own process
//   cernanto-agent --prepare <version> <copy>   the folder laid out for a CRIU restore
//   cernanto-agent --materialize                   a version's folder laid out, the ask on the standard input
//   cernanto-agent --stop [--grace <ms>]           the host's stop word: its host job stops every copy here, in order
//
// `cernanto-agent` decides by itself what nobody is handed: the plane's
// place, the root (by where `cernanto-agent` is installed), its
// release (four folders over its own folder, by the path it was started
// by), its folder. The host job, `cernanto-agent cernanto/host`, is the
// process a server's unit and a laptop's `cernanto dev` run, and the
// one agent `cernanto-agent` runs with no record to name it: `cernanto-agent` places
// its record and rings its `serve` itself, with the host named, for the
// life of the host, and the host job starts every other copy from the
// records, the controller among them.

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chownSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { isCernantoError } from '@cernanto/runtime-lib';
import type { Definition } from '@cernanto/runtime-lib';
import {
  endRecorded,
  linkFolder,
  present,
  sample,
  wallElapsedMs,
} from '@cernanto/runtime-lib/machine';
import type { Recorded } from '@cernanto/runtime-lib/machine';
import type {
  CopyRead,
  Holding,
  InterfaceStamp,
  ProcessFacts,
  ReadsOf,
  SendsOf,
} from '@cernanto/runtime-lib/serve';
import {
  COPY_ROADS,
  HOST_AGENT,
  HOST_PORT,
  SEAM,
  agentOfCopy,
  copiesOnHost,
  hostCall,
  processFacts,
  readHolding,
  setProcessFacts,
  updateRecord,
} from '@cernanto/runtime-lib/serve';

import { rootsAloneFolder } from '../agent-user.js';
import { parseVersionFacts } from '../version.js';
import type { DerivedFacts, VersionFacts } from '../version.js';
import { blobDigestOf, releaseVersionOf } from '../materialize/platform.js';
import { releaseAgentIds, releasePackageOf } from '../release-agents.js';
import { AGENT_BIN, materializerIdentity, releaseOfProgram } from '../release-layout.js';
import {
  asRoot,
  commandLineOf,
  endStarted,
  freshAttempt,
  identityHeld,
  identityToHandOn,
  launchedLine,
  machineRule,
  ownIdentity,
  placeHostJob,
  privileged,
  recordProcess,
  reserveAttempt,
  spawnDetached,
  issueGrant,
} from './launch.js';
import type { ProcessIdentity } from './launch.js';
import { errorFileOf, versionFolder, machineFacts, wordFileOf } from './place.js';
import { postWord, stopCopies, stopHostJob } from './stop.js';
import type { MachineFacts } from './place.js';

type ServeAgent = typeof import('@cernanto/runtime-lib/serve').serveAgent;
type OpenStore = typeof import('@cernanto/runtime-lib/serve').openStore;
type CallNamed = typeof import('@cernanto/runtime-lib').call;
type CreateRoad = typeof import('@cernanto/runtime-lib/openapi-server').createOpenApiRoad;
type ServedDocument = import('@cernanto/runtime-lib/openapi-server').ServedDocument;

const execute = promisify(execFile);

/** How long a copy asks the plane again before it gives up: the
 * servers of a plane that rebooted wait for one another. */
const PLANE_PATIENCE_MS = 600_000;
/** One ask of the plane, and the pause between asks. */
const ASK_PATIENCE_MS = 20_000;
const ASK_PAUSE_MS = 2_000;
/** How long the host's stop word may take to land before the stop is
 * refused in words. */
const WORD_PATIENCE_MS = 15_000;
/** How long past the grace a host job that took its stop word has to
 * be gone: its last resorts, and the moment its traces take to leave. */
const HOST_LEAVE_MS = 60_000;
/** The word of a copy's launch in the environment of every command the
 * copy runs: whoever ends the copy has what carries it ended. */
const LAUNCH_WORD = 'CERNANTO_PROCESS_GROUP_NONCE';
/** The pause before the host job's serve is rung again after it ended for
 * a reason that is not the host's end. */
const RING_PAUSE_MS = 5_000;

/** How long a materialize may run before `cernanto-agent` gives up on it. */
const MATERIALIZE_PATIENCE_MS = 300_000;

/** How long the second copy of a folder waits for the first one's
 * materialize before it takes the folder over. */
const LOCK_PATIENCE_MS = 300_000;

/** The release this program lies in: four folders over its own
 * folder, by the path it was started by (an installed release reaches
 * the file through links, and the real file lies outside it). */
export function ownRelease(): string {
  const program = process.argv[1];
  return program !== undefined && program.endsWith('bin.js')
    ? releaseOfProgram(resolve(program))
    : resolve(import.meta.dirname, '..', '..', '..', '..');
}

function say(line: string): void {
  process.stderr.write(`cernanto-agent: ${line}\n`);
}

/** Asks the plane again while it does not answer: a server that
 * reboots has no store until its disk is up, and a copy that crashed on
 * that moment (the host job's bring-up set above all, whose controller
 * nobody starts again) would leave the plane with nobody to act for it.
 * Says once that it waits; gives up after the patience, in words. */
async function askingAgain<T>(what: string, ms: number, ask: () => Promise<T>): Promise<T> {
  const deadline = wallElapsedMs() + ms;
  let said = false;
  for (;;) {
    try {
      return await within(what, ASK_PATIENCE_MS, ask());
    } catch (error) {
      // A store that answered with a terminal refusal (including an
      // incompatible format) cannot be made ready by another attempt.
      if (isCernantoError(error) && error.kind === 'terminal') throw error;
      const text = error instanceof Error ? error.message : String(error);
      if (wallElapsedMs() > deadline)
        throw new Error(
          `${what} did not answer within ${String(Math.round(ms / 1000))} s: ${text}`,
        );
      if (!said) {
        say(`waiting for ${what}: ${text}`);
        said = true;
      }
      await pause(ASK_PAUSE_MS);
    }
  }
}

/** Waits for a promise within a patience, in words. */
async function within<T>(what: string, ms: number, pending: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      pending,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${what} did not answer within ${String(Math.round(ms / 1000))} s`));
        }, ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** What the folder was materialized as: written after the materialize,
 * read before the next, so a boot of a complete folder writes nothing.
 * Another materialize writes other glue, so its identity is part of the
 * mark. */
interface MaterializedMark {
  digest: string;
  composition: Record<string, string>;
  materializer: string;
  derived?: DerivedFacts | undefined;
  /** The machine as `cernanto-agent` knows it, for the agent in the folder:
   * the host's name (the machine's, or the name a proof gave its
   * plane) and the settings a proof's plane starts with. An agent may
   * read no environment, no `/proc` file and
   * no hostname file, and runs no command before its first call, so
   * the host job learns its host here. */
  machine?:
    | {
        id: string;
        /** The plane's root, where the agents' folders are: the host
         * job's own folder lies in its home, which on a server is not
         * the root. */
        root?: string | undefined;
        /** The folder the plane's files live under (`plane.sqlite`, the
         * journals, the objects): the root on a laptop and a server, a
         * shared folder on a proof's tier of several hosts. */
        plane?: string | undefined;
        /** The plane's place as the machine names it: a `file:` url to
         * the files' root, or `dynamodb://<region>/<table>?bucket=<b>`
         * for a plane on the cloud store, which the documents and
         * objects implementors read for their own clients. */
        store?: string | undefined;
        /** The release this process runs from: its folder, as `cernanto-agent`
         * reads its own by its program's path, and the version it runs
         * as. An agent that works with the installation (the compiler,
         * the controller, the packages agent) learns it here. */
        release: { folder: string; version: string };
        /** The folder of the node `cernanto-agent` runs on, which is the node
         * of every copy it starts. */
        node: string;
        /** The settings a plane's starter named in its machine file,
         * which the config agent sets before it answers an ask. */
        settings: Record<string, unknown>;
        /** The host job's own start, where the starter named it: whether
         * the gateway runs on every host, and the host job's lease. */
        everyHost?: boolean | undefined;
        leaseMs?: number | undefined;
      }
    | undefined;
}

/** The machine's facts as the mark carries them: the launch's own,
 * written anew at every start when they moved. The store's implementors
 * are not among them: a bind takes what is installed. */
function machineOfMark(
  machine: MachineFacts,
  release: string,
): NonNullable<MaterializedMark['machine']> {
  return {
    id: machine.id,
    root: machine.root,
    plane: planeFolderOf(machine),
    store: machine.store,
    release: { folder: release, version: releaseVersionOf(release) },
    node: dirname(process.execPath),
    settings: machine.settings,
    ...(machine.everyHost === undefined ? {} : { everyHost: machine.everyHost }),
    ...(machine.leaseMs === undefined ? {} : { leaseMs: machine.leaseMs }),
  };
}

/** The folder the plane's files live under: the place the machine
 * names when it is a `file:` url, the root otherwise. */
function planeFolderOf(machine: MachineFacts): string {
  return machine.store.startsWith('file:') ? fileURLToPath(new URL(machine.store)) : machine.root;
}

function writeMark(folder: string, mark: MaterializedMark): void {
  writeFileSync(join(folder, MARK_FILE), `${JSON.stringify(mark)}\n`, { mode: 0o600 });
}

const MARK_FILE = 'materialized.json';
const LOCK_FOLDER = '.materializing';

function readMark(folder: string): MaterializedMark | undefined {
  try {
    return JSON.parse(readFileSync(join(folder, MARK_FILE), 'utf8')) as MaterializedMark;
  } catch {
    return undefined;
  }
}

/** Whether the folder holds what a copy boots from: the agent's own
 * package and the runtime it is served with. A folder whose mark stands
 * while its code is gone (a materialize ended partway through) is laid
 * out afresh rather than booted into nothing. */
function laidOut(folder: string): boolean {
  const agent = join(folder, 'work', 'agent');
  return (
    existsSync(join(agent, 'package.json')) &&
    existsSync(join(agent, 'node_modules', '@cernanto', 'runtime-lib'))
  );
}

/** The interfaces the agent in a laid-out folder implements, as the
 * folder's own wiring names them, each with the contract it was held to
 * and the functions it answers: what a copy says of itself when it
 * serves. Nothing for a folder that names none. */
export function stampsOfFolder(agentDir: string): InterfaceStamp[] {
  let wiring: unknown;
  try {
    wiring = JSON.parse(readFileSync(join(agentDir, 'cernanto.json'), 'utf8'));
  } catch {
    return [];
  }
  const listed = (wiring as { implements?: unknown }).implements;
  if (!Array.isArray(listed)) return [];
  return listed.flatMap((entry: unknown) => {
    const { id, contractHash, methods } = (entry ?? {}) as Partial<InterfaceStamp>;
    if (typeof id !== 'string' || typeof contractHash !== 'string') return [];
    return Array.isArray(methods) && methods.every((name) => typeof name === 'string')
      ? [{ id, contractHash, methods }]
      : [{ id, contractHash }];
  });
}

function currentMark(
  folder: string,
  facts: VersionFacts,
  materializer: string,
  release: string,
): MaterializedMark | undefined {
  const mark = readMark(folder);
  if (mark === undefined || !laidOut(folder)) return undefined;
  if (mark.materializer !== materializer) return undefined;
  // A version that boots from the release is current while its
  // folder holds the release's package for it: a package compiled anew
  // in a release that keeps its place (the tree a laptop's plane runs)
  // is laid out again at the next start, and a folder laid out for an
  // agent the release carries no package of stands as it is.
  if (facts.digest === undefined) {
    if (mark.derived === undefined) return undefined;
    const held = releasePackageOf(release, facts.agentId);
    return held === undefined || mark.derived.digest === blobDigestOf(held) ? mark : undefined;
  }
  return mark.digest === facts.digest &&
    JSON.stringify(mark.composition) === JSON.stringify(facts.composition ?? {})
    ? mark
    : undefined;
}

/** Whether a standing folder is this process's to trust: a privileged
 * copy runs what its folder holds with its privileges kept, so a folder
 * another user owns or can write is removed, to be laid out afresh. */
function trustedFolder(folder: string, keepsPrivileges: boolean): boolean {
  if (!keepsPrivileges) return true;
  let own = true;
  try {
    const { uid, mode } = statSync(folder);
    own = uid === (process.getuid?.() ?? uid) && (mode & 0o022) === 0;
  } catch {
    return true;
  }
  if (!own) rmSync(folder, { recursive: true, force: true });
  return own;
}

/** What a version's folder is asked to stand for: the release it boots
 * from, the machine as the launch knows it, the folder, the version's
 * facts, and whether the copy keeps the launcher's privileges. */
export interface MaterializeAsk {
  release: string;
  machine: MachineFacts;
  folder: string;
  facts: VersionFacts;
  keepsPrivileges: boolean;
}

/** The mark of a folder that stands current for the ask, the machine's
 * facts written into it anew when they moved; nothing for a folder that
 * is to be laid out. */
function standingMark(ask: MaterializeAsk, materializer: string): MaterializedMark | undefined {
  const { release, machine, folder, facts } = ask;
  // A privileged copy runs what its folder holds as root: the host
  // job's home, every folder above it and the folder itself are root's
  // alone.
  if (ask.keepsPrivileges) rootsAloneFolder(machine.home);
  const standing = trustedFolder(folder, ask.keepsPrivileges)
    ? currentMark(folder, facts, materializer, release)
    : undefined;
  if (standing === undefined) return undefined;
  // A folder laid out before: current, with the machine's facts
  // written anew when they moved (a proof's plane named again, a mark
  // written before the release and the node were stated in it, or by
  // a proof's helper with no machine at all). A mark that lacks them
  // stays current: they are the launch's facts and no condition of
  // the folder standing.
  const known = machineOfMark(machine, release);
  if (JSON.stringify(standing.machine) !== JSON.stringify(known)) {
    const marked = { ...standing, machine: known };
    writeMark(folder, marked);
    return marked;
  }
  return standing;
}

/** Answers the mark of the version's folder, which stands current for
 * the facts when this returns. A folder that does not is laid out BY A
 * PROCESS OF ITS OWN, `cernanto-agent --materialize`, which this one
 * waits for: the materialize loads the compiler it reads a contract
 * with, a process holds what it loaded for as long as it runs, and a
 * copy runs for as long as its version lives. So the process that
 * serves loads nothing of the laying, whether its folder stood or it
 * had it laid out. */
export async function ensureMaterialized(options: MaterializeAsk): Promise<MaterializedMark> {
  const materializer = materializerIdentity(options.release);
  const standing = standingMark(options, materializer);
  if (standing !== undefined) return standing;
  await materializeApart(options);
  const laid = standingMark(options, materializer);
  if (laid === undefined)
    throw new Error(
      `the folder of ${options.facts.agentId} does not stand after its materialize: ${options.folder}`,
    );
  return laid;
}

/** Says `--materialize` to a process of its own, the ask on its
 * standard input, and waits for it to leave: it runs as this process
 * does, in this process's environment, so a copy under the drop has its
 * folder laid out in the agents' root by the agents' user, and the
 * privileged copy its own in the host job's home. Its failure is this
 * process's, in its own words, the reason their last line. */
async function materializeApart(ask: MaterializeAsk): Promise<void> {
  const running = execute(process.execPath, [join(ask.release, AGENT_BIN), '--materialize'], {
    env: process.env,
    timeout: LOCK_PATIENCE_MS + MATERIALIZE_PATIENCE_MS + 60_000,
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
  });
  // A process that left before it read its ask says why by its end.
  running.child.stdin?.on('error', () => undefined);
  running.child.stdin?.end(JSON.stringify(ask));
  await running.then(
    ({ stderr }) => {
      if (stderr !== '') process.stderr.write(stderr);
    },
    (error: unknown) => {
      const said = (error as { stderr?: unknown }).stderr;
      throw new Error(typeof said === 'string' && said.trim() !== '' ? said.trim() : String(error));
    },
  );
}

/** `cernanto-agent --materialize`: lays out the folder that the ask on
 * the standard input names, and leaves. An ask that is none is refused
 * in words. As root it lays out a privileged copy's folder alone: the
 * materialize runs a closure's install scripts, and an author's are
 * never run as root. */
export async function materializeAsked(): Promise<void> {
  let text = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) text += chunk as string;
  const none = (): never => {
    throw new Error(
      '--materialize takes its ask on the standard input (the release, the machine, the folder, the facts and whether the privileges are kept), and what stands there is none',
    );
  };
  let asked: unknown;
  try {
    asked = JSON.parse(text);
  } catch {
    asked = undefined;
  }
  if (typeof asked !== 'object' || asked === null) none();
  const { release, machine, folder, facts, keepsPrivileges } = asked as Partial<MaterializeAsk>;
  if (
    typeof release !== 'string' ||
    typeof folder !== 'string' ||
    typeof machine !== 'object' ||
    typeof keepsPrivileges !== 'boolean'
  )
    return none();
  const ask: MaterializeAsk = {
    release,
    machine,
    folder,
    facts: parseVersionFacts(facts),
    keepsPrivileges,
  };
  if (asRoot() && !keepsPrivileges)
    throw new Error(
      `the folder of ${ask.facts.agentId} is not laid out as root: its copy lays it out as the plane's user (the launcher starts it through its drop)`,
    );
  await materializeHere(ask);
}

/** Materializes the version's folder in this process when it is not
 * current for the facts, under the folder's lock: two copies of one
 * version on one host share the folder and would materialize at once;
 * the first writes, the second waits for the mark. The privileged copy
 * materializes from the release's own closures, never from the store
 * the plane's user writes, with the install scripts off. The folder's
 * mark stands when this returns. */
export async function materializeHere(ask: MaterializeAsk): Promise<void> {
  const { release, machine, folder, facts } = ask;
  const materializer = materializerIdentity(release);
  if (standingMark(ask, materializer) !== undefined) return;
  // The folder is made by whom the version runs as: a copy under the
  // drop its own in the agents' root, the privileged copy its own in
  // the host job's home.
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const lock = join(folder, LOCK_FOLDER);
  // Two counts end the wait for the lock: how long this process has
  // waited, time that passed on the monotonic clock, and how old the
  // lock's own folder is, a moment the file system wrote down, which
  // the wall clock alone can be held against.
  const deadline = wallElapsedMs() + LOCK_PATIENCE_MS;
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      if (currentMark(folder, facts, materializer, release) !== undefined) return;
      let since = 0;
      try {
        since = statSync(lock).mtimeMs;
      } catch {
        continue;
      }
      if (Date.now() - since > LOCK_PATIENCE_MS || wallElapsedMs() > deadline) {
        rmSync(lock, { recursive: true, force: true });
        continue;
      }
      await pause(500);
    }
  }
  // The lock came free because another copy of this version laid the
  // folder out while this one waited: its mark stands and is this
  // copy's too. Laying the folder out again would write the agent's
  // empty module table over the finished one and leave a copy that
  // links nothing.
  if (currentMark(folder, facts, materializer, release) !== undefined) {
    rmSync(lock, { recursive: true, force: true });
    return;
  }
  try {
    const closures = ask.keepsPrivileges
      ? join(machine.home, 'closures')
      : join(machine.root, 'closures');
    mkdirSync(closures, { recursive: true, mode: 0o700 });
    if (ask.keepsPrivileges) process.env['npm_config_ignore_scripts'] = 'true';
    // THE MATERIALIZE IS LOADED HERE, where a folder is laid out, and
    // by no import at the top of this module: it brings the compiler
    // with it, and a process keeps what it loaded for as long as it
    // runs.
    const { materializeVersion } = await import('../materialize/version.js');
    // The steps are said when the materialize fails; a folder laid out
    // says nothing of how.
    const lines: string[] = [];
    const derived = await within(
      `the materialize of ${facts.agentId}`,
      MATERIALIZE_PATIENCE_MS,
      materializeVersion({
        facts,
        storeUrl: machine.store,
        ...(machine.address === undefined ? {} : { callAddress: machine.address }),
        releaseDir: release,
        workingDir: folder,
        closures,
        keepsPrivileges: ask.keepsPrivileges,
        log: (line) => {
          lines.push(line);
        },
      }),
    ).catch((error: unknown) => {
      for (const line of lines) process.stderr.write(`materialize: ${line}\n`);
      throw error;
    });
    const mark: MaterializedMark = {
      digest: facts.digest ?? derived?.digest ?? '',
      composition: facts.composition ?? derived?.composition ?? {},
      materializer,
      ...(derived === undefined ? {} : { derived }),
      machine: machineOfMark(machine, release),
    };
    writeMark(folder, mark);
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

/** The one agent `cernanto-agent` runs by its id: the host job. Every other
 * agent is a copy on the plane, started from its record. Refuses
 * another id in words. */
export function hostJobAlone(agentId: string): void {
  if (agentId !== HOST_AGENT)
    throw new Error(
      `${agentId} is placed by the plane: this command runs ${HOST_AGENT} alone, which starts every other copy from its record`,
    );
}

/** The facts of the host job's copy: the release's own package of it on
 * the port the seam names, the type the package's, no digest (the
 * materialize derives it from the release). */
export function hostJobFacts(release: string): VersionFacts {
  const held = releasePackageOf(release, HOST_AGENT);
  if (held === undefined) throw new Error(`the release carries no package for ${HOST_AGENT}`);
  const type = held.pkg.manifest.type;
  if (type !== 'service' && type !== 'task' && type !== 'job' && type !== 'worker')
    throw new Error(`${HOST_AGENT} is a ${type}, which no launch runs`);
  return parseVersionFacts({ agentId: HOST_AGENT, port: HOST_PORT, version: 1, type });
}

/** The facts `cernanto-agent` serves under: its own, and, where they name no
 * package, what the materialize derived into the mark. */
function servedFacts(facts: VersionFacts, mark: MaterializedMark): VersionFacts {
  return facts.digest !== undefined || mark.derived === undefined
    ? facts
    : { ...facts, ...mark.derived };
}

/** The folder a version's copies boot from: the release's host job,
 * run with the launcher's privileges kept, in its own home; every
 * other version in the plane's root, the agents' user's. */
function folderOf(machine: MachineFacts, release: string, facts: VersionFacts): string {
  const home = asRoot() && privileged(release, facts) ? machine.home : machine.root;
  return versionFolder(home, facts.agentId, facts.port);
}

/** Refuses to run an agent's code as root: the launcher drops to the
 * plane's user before `cernanto-agent` ever runs, and one started as root
 * by hand would run an author's packages with every capability. */
function refuseRoot(facts: VersionFacts, release: string): void {
  if (asRoot() && !privileged(release, facts))
    throw new Error(
      `${facts.agentId} is not run as root: start it as the plane's user (the launcher does, through its drop)`,
    );
}

/** Serves the materialized folder: the runtime resolved through the
 * package's node_modules so the process-wide seams are the instances
 * the agents see, the facts handed first, the store open before the
 * agent's code loads, the definition imported, the kernel in charge. */
async function serve(options: {
  machine: MachineFacts;
  folder: string;
  facts: VersionFacts;
  copy: number;
  attempt: string | undefined;
  placement: Holding | undefined;
  readAgain: () => Promise<Holding | undefined>;
  /** The host this process runs on, read from the machine at the ask:
   * a resume holds the copy's record to it, as the boot did. */
  hostNow: () => string;
  /** What to run beside the served agent once it serves, handed the
   * runtime's own `call`: the host job's ring. */
  beside?: (callNamed: CallNamed) => void;
  /** The release's own agents, the ids of the release's packages, read
   * off the release for every launch: the traces charge by them and
   * read by them an agent its launch names no setting for, and no
   * record of the plane carries them. */
  releaseAgents?: readonly string[];
}): Promise<void> {
  const { machine, folder, facts, copy, attempt, placement } = options;
  // A copy runs in its version's folder: the agent reads its root
  // and `cernanto-agent`'s mark from its working folder, and whoever started
  // this process (a unit, the dev verb, a proof) may have started it
  // from anywhere.
  process.chdir(folder);
  // A rejection nobody awaits must not take the whole process down: a
  // version serves many calls at once, and node's default
  // exits on the first unobserved rejection. The rejection is logged in
  // full; the call it belonged to already answered or failed on
  // its own path.
  process.on('unhandledRejection', (reason) => {
    console.error(
      `unhandled rejection kept off the process: ${reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)}`,
    );
  });
  const agentDir = join(folder, 'work', 'agent');
  const contractFile = join(agentDir, 'contract.d.ts');
  const requireFromPackage = createRequire(join(agentDir, 'package.json'));
  const runtimeUrl = pathToFileURL(requireFromPackage.resolve('@cernanto/runtime-lib/serve')).href;
  const runtime = (await import(runtimeUrl)) as {
    serveAgent: ServeAgent;
    openStore: OpenStore;
    setProcessFacts: (facts: ProcessFacts) => void;
    installCommandOwnership: (serving: boolean) => void;
    installTransparentGlobals: () => void;
    installListenerObserver: () => void;
  };
  // The command line stays as the table shows it: the host job reads
  // `cernanto-agent`'s program off it for the release, and a title would hide it.
  // The facts come first: a module-scope call at an agent's load finds
  // the store named.
  // The launch's nonce in this copy's environment: the kernel hands it
  // to every command the copy runs, and whoever ends the copy ends the
  // groups that carry it.
  process.env[LAUNCH_WORD] = attempt ?? freshAttempt();
  runtime.setProcessFacts({
    storeUrl: machine.store,
    // The copy's call server binds the host's address on a server (the
    // machine file's), the loopback on a laptop.
    ...(machine.address === undefined ? {} : { callAddress: machine.address }),
    agentId: facts.agentId,
    versionPort: facts.port,
    ...(facts.digest === undefined ? {} : { digest: facts.digest }),
    ...(facts.composition === undefined ? {} : { composition: facts.composition }),
    ...(facts.slots === undefined ? {} : { slots: facts.slots }),
    copy,
    // A test form calls out as the agent it is the form of.
    ...(facts.form === 'test' && facts.testOf !== undefined ? { callsAs: facts.testOf } : {}),
    // Both verification forms state the agent they stand for on every
    // call they make, beside the caller's id; a tester knows its test
    // form's id, so a module's form linked into it calls as the target.
    // A standalone agent is an agent like any other to the kernel: the
    // forms it knows are the pair's.
    ...(facts.form === 'test' || facts.form === 'tester'
      ? {
          form: facts.form,
          ...(facts.testOf === undefined ? {} : { testOf: facts.testOf }),
          ...(facts.target === undefined ? {} : { target: facts.target }),
        }
      : {}),
    ...(placement === undefined ? {} : { holder: placement.holder }),
    host: placement?.holder.host ?? machine.id,
    ...(attempt === undefined ? {} : { attempt }),
    ...(placement?.process?.launch === undefined ? {} : { launch: placement.process.launch }),
    ...(facts.life === undefined ? {} : { life: facts.life }),
    ...(facts.lives === undefined ? {} : { lives: facts.lives }),
    // What the launch says of the traces, the agent's and its modules':
    // the runtime writes for each what it says, and reads an agent the
    // launch names none for by the release's agents.
    ...(facts.traces === undefined ? {} : { traces: facts.traces }),
    ...(facts.moduleTraces === undefined ? {} : { moduleTraces: facts.moduleTraces }),
    ...(options.releaseAgents === undefined ? {} : { releaseAgents: options.releaseAgents }),
    implements: stampsOfFolder(agentDir),
    contractHash: createHash('sha256')
      .update(existsSync(contractFile) ? readFileSync(contractFile) : '')
      .digest('hex'),
  });
  // The commands the served agent will spawn are the calls' own
  // (kernel/commands.ts), owned before the agent's code loads.
  runtime.installCommandOwnership(true);
  // The transparent globals (kernel/globals.ts) are in place before the
  // agent's code loads: a module-scope alias of a global captures the
  // patched one.
  runtime.installTransparentGlobals();
  // The listeners the agent opens are observed from before its code
  // loads (kernel/listeners.ts): a server opened at the agent's load is
  // a listener too.
  runtime.installListenerObserver();
  // The store is open before the agent's code loads: a module-scope
  // call at its load finds it open.
  await within('the plane', PLANE_PATIENCE_MS, runtime.openStore());
  // Generated packages wire their definition in dist/main.js (the
  // compiler-emitted entry); staged and hand-built packages export it
  // from dist/index.js.
  const entryFile = existsSync(join(agentDir, 'dist', 'main.js')) ? 'main.js' : 'index.js';
  const moduleUrl = pathToFileURL(join(agentDir, 'dist', entryFile)).href;
  const loaded = (await import(moduleUrl)) as { agent?: Definition };
  if (loaded.agent === undefined)
    throw new Error(`the package exports no agent definition: ${facts.agentId}`);
  // What runs beside the agent (the host job's ring) calls through the
  // runtime the agent itself is served by, so the call rides this
  // process's connection and lands in this copy's own lane.
  if (options.beside !== undefined) {
    const languageUrl = pathToFileURL(requireFromPackage.resolve('@cernanto/runtime-lib')).href;
    const language = (await import(languageUrl)) as { call: CallNamed };
    options.beside(language.call);
  }
  // The documents the agent implements are answered on the copy's own
  // call server, by the runtime the agent itself is served by: the
  // materialize wrote a server module for each, and a package that
  // implements none has none.
  const documents = await servedDocumentsOf(agentDir);
  const road =
    documents.length === 0
      ? undefined
      : (
          (await import(
            pathToFileURL(requireFromPackage.resolve('@cernanto/runtime-lib/openapi-server')).href
          )) as { createOpenApiRoad: CreateRoad }
        ).createOpenApiRoad(documents);
  // A process the plane runs writes its traces into the store under its
  // life, says it serves in its entry on the plane, and starts a
  // worker's run itself when its facts name one. The host job writes
  // none: its one call lasts as long as the machine runs, so what it
  // says goes to its log, which is its record.
  await runtime.serveAgent(loaded.agent, {
    ...(facts.agentId === HOST_AGENT ? {} : { traces: 'store' as const }),
    workingDir: folder,
    holding: options.readAgain,
    hostNow: options.hostNow,
    ...(facts.run === undefined ? {} : { run: facts.run }),
    ...(road === undefined ? {} : { document: road }),
  });
}

/** The implemented documents of a materialized agent, as its generated
 * server modules hand them over, in the order of their names. */
async function servedDocumentsOf(agentDir: string): Promise<ServedDocument[]> {
  const folder = join(agentDir, 'dist', 'openapi');
  if (!existsSync(folder)) return [];
  const served: ServedDocument[] = [];
  for (const name of readdirSync(folder).sort()) {
    if (!name.endsWith('.server.js')) continue;
    const module = (await import(pathToFileURL(join(folder, name)).href)) as {
      served?: ServedDocument;
    };
    if (module.served !== undefined) served.push(module.served);
  }
  return served;
}

/** Runs a copy of a version on the plane: its record names the rest. */
export async function runCopy(version: number, copy: number, attempt: string): Promise<void> {
  const release = ownRelease();
  const machine = machineFacts(release);
  const place = (): Promise<Holding | undefined> => readHolding(machine.store, version, copy);
  const placement = await askingAgain('the plane', PLANE_PATIENCE_MS, () => place());
  if (placement === undefined)
    throw new Error(
      `no slot record stands for ${String(version)}/${String(copy)}: this copy has no place on the plane`,
    );
  const facts = parseVersionFacts(placement.record['launch']);
  if (facts.port !== version)
    throw new Error(
      `the slot record of ${String(version)} carries the facts of version ${String(facts.port)}`,
    );
  // The record must name this host: a launcher that stalled past the
  // slot's move would otherwise serve another host's copy from here.
  if (placement.holder.host !== machine.id)
    throw new Error(
      `the slot ${String(version)}/${String(copy)} is ${placement.holder.host}'s now, not this host's (${machine.id}); this copy does not serve`,
    );
  // The attempt the launcher handed this copy against the record's: a
  // child that stalled past its launcher's replacement finds the newer
  // attempt and exits before it serves.
  const launched = placement.process?.attempt;
  if (launched !== undefined && launched !== attempt && placement.process?.restores !== attempt)
    throw new Error(
      `the slot ${String(version)}/${String(copy)} runs the attempt ${launched} now, not this copy's ${attempt}; this copy does not serve`,
    );
  refuseRoot(facts, release);
  const folder = folderOf(machine, release, facts);
  const mark = await ensureMaterialized({
    release,
    machine,
    folder,
    facts,
    keepsPrivileges: asRoot() && privileged(release, facts),
  });
  const releaseAgents = releaseAgentIds(release);
  linkSecrets(machine, folder, releaseAgents.includes(facts.agentId));
  await serve({
    machine,
    folder,
    facts: servedFacts(facts, mark),
    copy,
    attempt,
    placement,
    readAgain: place,
    hostNow: () => machineFacts(release).id,
    releaseAgents,
  });
}

/** Runs the host job, the release's own package of it, which a server's
 * unit and a laptop's `cernanto dev` start and which serves for the
 * life of the host. The copy places itself: a record of its own at the
 * lowest free copy index of its version, this process as its
 * process, taken over from a host job that left (whose process is
 * fenced by the attempt if it still runs). */
export async function runHostJob(): Promise<void> {
  const release = ownRelease();
  const machine = machineFacts(release);
  const facts = hostJobFacts(release);
  const folder = folderOf(machine, release, facts);
  const keepsPrivileges = asRoot() && privileged(release, facts);
  const mark = await ensureMaterialized({ release, machine, folder, facts, keepsPrivileges });
  const releaseAgents = releaseAgentIds(release);
  linkSecrets(machine, folder, releaseAgents.includes(facts.agentId));
  const attempt = freshAttempt();
  const placement = await askingAgain('the plane', PLANE_PATIENCE_MS, async () =>
    placeHostJob({ machine, release, facts, identity: await ownIdentity(), attempt }),
  );
  const copy = Number(placement.holder.slot.split('/')[1] ?? '0');
  // The host job writes its host's heartbeat itself: its kernel reads
  // its record and its host's word, never the beat it writes.
  const own = (found: Holding): Holding => ({ ...found, holder: { ...found.holder, beats: true } });
  const place = async (): Promise<Holding | undefined> => {
    const found = await readHolding(machine.store, facts.port, copy).catch(() => undefined);
    return found === undefined ? undefined : own(found);
  };
  await serve({
    machine,
    folder,
    facts: servedFacts(facts, mark),
    copy,
    attempt,
    placement: own(placement),
    readAgain: place,
    hostNow: () => machineFacts(release).id,
    beside: (callNamed: CallNamed) => void ringServe(callNamed, machine),
    releaseAgents,
  });
}

/** Rings the host job's `serve` for the life of the host: one call with the
 * host named, awaited for as long as it runs; rung again five seconds
 * after it ends for any reason but the host's own end, `stopped` (the
 * host's stop word obeyed) or `upgraded` (the host ends for its unit to
 * start it again under the highest release installed), on which this
 * process exits. The call rides the plane like any call. */
async function ringServe(callNamed: CallNamed, machine: MachineFacts): Promise<void> {
  const started = wallElapsedMs();
  const { agentId, function: functionName } = SEAM.host.serve;
  const sends: SendsOf<typeof SEAM.host.serve> = {};
  for (;;) {
    let ended: string;
    try {
      const answer = (await callNamed(agentId, functionName, sends, { host: machine.id })) as {
        result?: Partial<ReadsOf<typeof SEAM.host.serve>> | null;
      };
      ended = typeof answer.result?.ended === 'string' ? answer.result.ended : 'answered';
    } catch (error) {
      ended = `failed: ${error instanceof Error ? error.message : String(error)}`;
    }
    // The first ring may beat the host job's own heartbeat, or the entry of
    // the host job the bring-up lands on a fresh plane: a call that
    // fails in the first minute is rung again at once, without a word.
    if (ended.startsWith('failed: ') && wallElapsedMs() - started < 60_000) {
      await pause(1_000);
      continue;
    }
    say(`the host job's serve ended: ${ended}`);
    if (ended === 'stopped' || ended === 'upgraded') {
      // A moment for the last traces to leave, then the exit the unit
      // reads: the host's stop, or its restart under the highest release.
      await pause(1_000);
      process.exit(0);
    }
    await pause(RING_PAUSE_MS);
  }
}

/** A copy's record as the stop reads it: the process the launcher
 * wrote, as far as it wrote it, and the launch's word its commands
 * carry. */
function recordedOf(record: CopyRead): { recorded: Recorded; word: string } | undefined {
  const written = record.process;
  if (written?.pid === undefined) return undefined;
  return {
    recorded: { pid: written.pid, started: written.started, boot: written.boot },
    word: written.attempt === undefined ? '' : `${LAUNCH_WORD}=${written.attempt}`,
  };
}

/** The stop word to a copy, as the host job says it: written on the
 * copy's record for the attempt its process runs, then posted to the
 * copy's call server where its entry names one. A copy that cannot be
 * reached reads the word on its record. The post is given up when
 * `cut` says so: whoever says the word waits for the copy's process,
 * never for its answer. */
async function sayStop(
  machine: MachineFacts,
  copy: { key: string; record: CopyRead },
  why: string,
  cut: AbortSignal,
): Promise<void> {
  const { key, record } = copy;
  await updateRecord(machine.store, key, (current) =>
    current === undefined
      ? undefined
      : { ...current, stop: { attempt: record.process?.attempt, at: Date.now() } },
  );
  const address = record.address;
  if (address === undefined) return;
  const host = address.host.includes(':') ? `[${address.host}]` : address.host;
  await postWord(
    `http://${host}:${String(address.port)}${COPY_ROADS.stop}`,
    { 'x-cernanto-key': key, 'x-cernanto-epoch': String(record.epoch ?? 0) },
    why,
    cut,
  );
}

/** The host's stop: everything of this plane on this host leaves.
 *
 * THE HOST JOB FIRST, BY ITS PROCESS AND NEVER BY ITS SILENCE
 * (stop.ts). A call that was not answered does not say the host job is
 * gone, and a host job that lives starts again every copy it finds
 * missing. So the process its record names is asked about. The same:
 * it is given its stop word, one call of its `stopAll` with the grace,
 * which it carries out on the copies here and ends its own serve with;
 * one whose serve does not run, that does not take the word or that
 * does not leave is ended. Unknown: nothing is stopped, since a host
 * job that lives cannot be told from one that is gone. Another or
 * gone: the host job is dead. Then its end is asked whatever became of
 * its process, as every copy's is: what its own launch left is ended,
 * a launcher under way among it.
 *
 * THEN THE COPIES, once the host job is gone (stop.ts): each record
 * naming this host whose process may still run gets its stop word, all
 * of them at once, and the one grace; then the end is asked for every
 * copy, of its process where it is still the record's and of what its
 * launch left whether the process left or not. The stop waits for a
 * copy's process and never for its answer to the word. A copy the read
 * cannot vouch for gets the word and no signal, and the stop fails
 * naming it.
 *
 * A GRACE OF 0 ends at once, with no term first: the host job that did
 * not take its word, and every copy. The one answer such a stop still
 * waits for is the host job's taking of its own word, a quarter of a
 * minute at most: a host job that lives holds its launches from the
 * word on and ends its own commands as it leaves, where one ended in
 * the middle of a launch may leave a copy that no record names yet. */
export async function stopHost(graceMs: number): Promise<void> {
  const release = ownRelease();
  const machine = machineFacts(release);
  setProcessFacts({ ...processFacts(), storeUrl: machine.store });
  const all = await askingAgain('the plane', WORD_PATIENCE_MS, () =>
    copiesOnHost(machine.store, machine.id),
  );
  const hostJobs = all
    .filter(({ record }) => agentOfCopy(record) === HOST_AGENT)
    .flatMap(({ key, record }) => {
      const read = recordedOf(record);
      return read === undefined ? [] : [{ key, ...read }];
    });
  for (const hostJob of hostJobs)
    await stopHostJob(hostJob, machine.id, graceMs, {
      read: () => sample(),
      end: (recorded, word, how) => endRecorded(recorded, word, how),
      present,
      stopWord: async (grace) => {
        const answer = await within(
          'the host job',
          WORD_PATIENCE_MS,
          hostCall(SEAM.host.stopAll, grace, machine.id),
        );
        return answer.asked;
      },
      leaveMs: HOST_LEAVE_MS,
      say,
    });
  // The copies, read again now that no host job writes their records.
  const copies = (await copiesOnHost(machine.store, machine.id)).flatMap(({ key, record }) => {
    const read = agentOfCopy(record) === HOST_AGENT ? undefined : recordedOf(record);
    return read === undefined ? [] : [{ key, record, ...read }];
  });
  await stopCopies(copies, graceMs, {
    read: () => sample(),
    end: (recorded, word, how) => endRecorded(recorded, word, how),
    present,
    stopWord: (copy, cut) => sayStop(machine, copy, `the host ${machine.id} is stopped`, cut),
    say,
  });
}

/** Starts a copy as its own process and exits: the detached start. */
export async function detach(words: string[]): Promise<void> {
  const release = ownRelease();
  const machine = machineFacts(release);
  const [first, second] = words;
  if (first === undefined) throw new Error('--detach names what to run');
  if (second !== undefined) {
    // A copy on a plane: the attempt reserved on the record before the
    // spawn, the pid with its identity written after.
    const version = Number(first);
    const copy = Number(second);
    if (!Number.isSafeInteger(version) || version < 1 || !Number.isSafeInteger(copy))
      throw new Error(`--detach takes <version> <copy>, or ${HOST_AGENT}`);
    const placement = await askingAgain('the plane', PLANE_PATIENCE_MS, () =>
      readHolding(machine.store, version, copy),
    );
    if (placement === undefined)
      throw new Error(
        `no slot record stands for ${String(version)}/${String(copy)}: this copy has no place on the plane`,
      );
    const facts = parseVersionFacts(placement.record['launch']);
    const folder = folderOf(machine, release, facts);
    const attempt = freshAttempt();
    const launch = await issueGrant(machine.store, facts.agentId, version, copy, facts.life);
    await reserveAttempt(
      machine.store,
      version,
      copy,
      attempt,
      { host: machine.id, epoch: placement.holder.epoch },
      undefined,
      launch,
    );
    const epoch = placement.holder.epoch;
    const started = await spawnDetached({
      release,
      machine,
      facts,
      slot: { copy, attempt },
      folder,
      words: [String(version), String(copy), attempt],
    });
    const { pid } = started;
    let identity: ProcessIdentity;
    /** The identity as far as it was read, for the launch's own end, and
     * whether its read was asked: a read that was asked and told nothing
     * is not waited for a second time. */
    let told: ProcessIdentity | undefined;
    let asked = false;
    try {
      // The pid first, by itself: the start identity is read off the
      // system's table, which takes seconds where a tool is asked for
      // it and many copies start together, and a record that named this
      // attempt with no pid meanwhile would be launched again beside
      // the copy that runs.
      await recordProcess(machine.store, version, copy, attempt, { pid });
      // The start is the process's own only while it is there: read
      // while the launcher holds it, and written as its identity only
      // where it still held it once the read was over.
      asked = true;
      told = await identityHeld(started);
      // A process that still runs and whose start no read told is
      // handed on to nobody: the launch fails, and ends it below.
      identity = identityToHandOn(started, told);
      await recordProcess(machine.store, version, copy, attempt, { pid, ...identity });
      // The parent may already have gone away. A failed handoff is a
      // failed launch, so keep the child handle until the line is sent.
      writeFileSync(1, `${launchedLine({ attempt, pid, ...identity, epoch })}\n`);
    } catch (error) {
      // A LAUNCH HANDS ITS PROCESS ON OR LEAVES NOTHING. The process is
      // started and nobody was told of it: a launch that fails here
      // ends it and what it left, since whoever asked hears a failure
      // and no process, and a record that is gone by now names it no
      // more.
      const failed = error instanceof Error ? error.message : String(error);
      // The process as the system tells its start, read now where the
      // failure came before that read, and under the same rule: a
      // start read once the process has left may be another's, and
      // names nothing here.
      if (!asked) told = await identityHeld(started).catch(() => undefined);
      // The stop ends the process by its handle whatever the machine's
      // read tells, and fails where it could not vouch that nothing of
      // the launch is left: said as it is, never as an end that is
      // proven.
      await endStarted(started, `${LAUNCH_WORD}=${attempt}`, told).catch((unproven: unknown) => {
        throw new Error(
          `${failed}; the process ${String(pid)} this launch started was sent its end, which is not proven: ${unproven instanceof Error ? unproven.message : String(unproven)}`,
        );
      });
      throw new Error(`${failed}; the process ${String(pid)} this launch started was ended`);
    }
    say(
      `started ${facts.agentId} ${String(version)}/${String(copy)} as pid ${String(pid)} under the attempt ${attempt}`,
    );
    return;
  }
  hostJobAlone(first);
  const facts = hostJobFacts(release);
  const folder = folderOf(machine, release, facts);
  // The host job started places itself (`runHostJob`): a record of its
  // own at the lowest free index.
  const { pid } = await spawnDetached({ release, machine, facts, folder, words: [facts.agentId] });
  say(`started ${facts.agentId} as pid ${String(pid)}`);
}

/** Lays a version's folder out for a CRIU restore and reserves the
 * restore's attempt, naming the life the snapshot holds; runs nothing. As
 * root, the same under the drop, since the materialize runs the
 * closure's install scripts. */
export async function prepare(version: number, copy: number): Promise<void> {
  const release = ownRelease();
  const machine = machineFacts(release);
  if (asRoot()) {
    const rule = machineRule(machine.root);
    const command = commandLineOf(
      'dropped',
      [process.execPath, join(release, AGENT_BIN), '--prepare', String(version), String(copy)],
      rule,
    );
    await execute(command.file, command.args, {
      // The agents' user works from the agents' root: the launcher's
      // own home is root's and not its to write.
      env: { ...process.env, TZ: 'UTC', HOME: machine.root },
      timeout: MATERIALIZE_PATIENCE_MS + 60_000,
      maxBuffer: 4 * 1024 * 1024,
    }).then(
      ({ stderr }) => {
        if (stderr !== '') process.stderr.write(stderr);
      },
      (error: unknown) => {
        const said = (error as { stderr?: unknown }).stderr;
        throw new Error(
          typeof said === 'string' && said.trim() !== '' ? said.trim() : String(error),
        );
      },
    );
    return;
  }
  const placement = await askingAgain('the plane', PLANE_PATIENCE_MS, () =>
    readHolding(machine.store, version, copy),
  );
  if (placement === undefined)
    throw new Error(
      `no slot record stands for ${String(version)}/${String(copy)}: this copy has no place on the plane`,
    );
  const facts = parseVersionFacts(placement.record['launch']);
  const folder = versionFolder(machine.root, facts.agentId, facts.port);
  const attempt = freshAttempt();
  const launch = await issueGrant(machine.store, facts.agentId, version, copy, facts.life);
  await reserveAttempt(
    machine.store,
    version,
    copy,
    attempt,
    { host: machine.id, epoch: placement.holder.epoch },
    placement.process?.attempt,
    launch,
  );
  await ensureMaterialized({ release, machine, folder, facts, keepsPrivileges: false });
  // The copy's error file, which a restored tree reopens by its path:
  // laid out here as a launch lays it, empty.
  const errorFile = join(folder, errorFileOf(copy));
  mkdirSync(dirname(errorFile), { recursive: true, mode: 0o700 });
  closeSync(openSync(errorFile, 'a', 0o600));
  // The address this host's copies bind: a tree restored here came from
  // a snapshot taken elsewhere, and takes the address at its resume.
  if (machine.address !== undefined)
    writeFileSync(join(folder, wordFileOf(copy, 'address')), `${machine.address}\n`, {
      mode: 0o600,
    });
  say(
    `prepared ${facts.agentId} ${String(version)}/${String(copy)} at ${folder} under the attempt ${attempt}`,
  );
}

/** The release's own agents read the plane's secrets (the operator
 * token among them) from their working folder: the folder is made when
 * it is not yet, so a token written later is read, and linked into the
 * version's folder. `own` says whether the agent is one of them. */
function linkSecrets(machine: MachineFacts, folder: string, own: boolean): void {
  if (!own) return;
  // The plane's secrets are the host job's: in its home, root's on a
  // server, readable by the agents' group so the release's other agents
  // read them, never writable by an agent. The host job's process makes
  // the folder; a copy under the drop only links it.
  const secrets = join(machine.home, 'secrets');
  if (!existsSync(secrets)) {
    if (asRoot()) {
      mkdirSync(secrets, { recursive: true, mode: 0o750 });
      const user = machineRule(machine.root).user;
      if (user !== undefined) chownSync(secrets, 0, user.gid);
    } else if (machine.home === machine.root) {
      mkdirSync(secrets, { recursive: true, mode: 0o700 });
    }
  }
  linkFolder(secrets, join(folder, 'secrets'));
}
