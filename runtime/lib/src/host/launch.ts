// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The launch rule: how a copy is started on a server, by machine facts
// and nothing anyone states. A launcher running as root starts the copy
// as the owner of the plane's root with its capabilities dropped, since
// the code it starts is an author's with its npm packages; with CRIU
// present a copy with a journal (a service, a task, a worker) runs as
// the init of pid and mount namespaces of its own under a holder, since
// CRIU saves and restores a process reliably in no other form, and a
// job, which keeps no journal, takes no snapshot; the release's host job
// alone keeps the launcher's privileges, when the package it runs is
// the release's own by digest.
// On a laptop nobody is root and none of this runs. The words are
// security-critical and stay hand-written here, never a source's prose.
//
// `--detach` starts the copy as its own process and exits: the host job
// starts copies from inside a call, and the kernel ends a call's
// commands when the call ends. For a copy on a plane the launcher
// writes the attempt on the record before the spawn, hands it to the
// copy on its command line, and writes the pid with its start and boot
// identities after. `--prepare` recreates a process's files for a
// CRIU restore and reserves the restore's attempt, naming the life the
// snapshot holds.

import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

import { HOST_AGENT } from '../kernel/seam.js';
import { copyKey } from '../kernel/store.js';
import { errorFileOf } from '../kernel/control.js';
import {
  issueLaunch,
  lifeOnPlane,
  readHolding,
  updateRecord,
  type Holding,
} from '../kernel/plane.js';
import { logNameOf } from '../kernel/log.js';
import { childEnvironment } from '../kernel/child-environment.js';
import {
  identityOf as lookedUp,
  MACHINE,
  Ownership,
  stopOwned,
  type Identity,
  present,
  type StopMachine,
} from '../kernel/process-adapter.js';
import { agentUserOf, rootsAloneFolder, type AgentUser } from './agent-user.js';
import type { VersionFacts } from './version.js';
import { releaseRun } from './prepare.js';
import { proofsEnvironment, versionName } from './place.js';
import type { MachineFacts } from './place.js';

/** The mounts the agent's namespace keeps, by their mountpoints. */
const KEPT_MOUNTS: readonly string[] = ['/', '/proc', '/dev', '/run'];

/** The program the namespace holder runs as the init of the new
 * namespaces, as root, before the drop and the agent's command line:
 * every mount but the kept ones leaves, the proc last since the tools
 * read it, and a proc of this pid namespace takes the old one's place.
 * It opens nothing: the copy's streams are opened after the drop, by
 * the agents' user, inside the namespace (a descriptor opened outside
 * names a mount the snapshot does not hold, and CRIU refuses it, whatever
 * it is told). */
export const NAMESPACE_PROGRAM: string = [
  'set -e',
  `keep='${KEPT_MOUNTS.join(' ')}'`,
  "for m in $(awk '{ print $5 }' /proc/self/mountinfo | sort -r); do",
  '  case " $keep " in *" $m "*) continue;; esac',
  '  umount -l "$m" 2>/dev/null || true',
  'done',
  'umount -l /proc',
  'mount -t proc -o nosuid,nodev,noexec proc /proc',
  'exec "$@"',
].join('\n');

/** The program the agents' user runs after the drop, before the copy's
 * command line, its first two words the copy's folder and its error
 * file: the user makes the folder and the error file's folder, moves
 * into the folder, empties the error file and runs the command line
 * with its standard input closed and its output and error appended to
 * that file. The launcher, root, opens and makes nothing in a folder
 * the agents' user can write: a link planted there leads only where
 * that user could write anyway. In a namespace the mounts that stayed
 * are said first, since a mount CRIU does not know refuses the snapshot. */
export function copyProgram(namespaced: boolean): string {
  return [
    'set -e',
    'folder="$1"',
    'log="$2"',
    'shift 2',
    'umask 077',
    'mkdir -p "$folder" "${log%/*}"',
    'cd "$folder"',
    ': >"$log"',
    ...(namespaced
      ? [
          `keep='${KEPT_MOUNTS.join(' ')}'`,
          "for m in $(awk '{ print $5 }' /proc/self/mountinfo); do",
          '  case " $keep " in *" $m "*) ;; *) echo "namespace: $m stays" >>"$log";; esac',
          'done',
        ]
      : []),
    'exec "$@" </dev/null >>"$log" 2>&1',
  ].join('\n');
}

/** Where util-linux's `unshare` is on this machine, an absolute path;
 * nothing where the machine has none. */
function unsharePath(): string | undefined {
  return ['/usr/bin/unshare', '/bin/unshare'].find((path) => existsSync(path));
}

/** Whether CRIU is on this machine: by its binary's presence, the way
 * the host job reads it. */
function criuPresent(): boolean {
  return ['/usr/sbin/criu', '/usr/bin/criu', '/usr/local/sbin/criu', '/usr/local/bin/criu'].some(
    (path) => existsSync(path),
  );
}

/** Whether this process is root: never on a system that has no users
 * to ask. */
export function asRoot(): boolean {
  return process.getuid?.() === 0;
}

/** The prefix that runs a child as the agents' user with every
 * capability of this process dropped, before the child's own command
 * line: util-linux's setpriv, where the machine has it. A child of a
 * process holding capabilities inherits the ambient set across exec,
 * so the launch drops the ambient and the inheritable sets, takes the
 * user with no supplementary group and empties the bounding set as
 * well, which takes a capability only a privileged host job holds.
 * Empty where the machine has no such tool. */
function privilegeDrop(as: AgentUser): string[] {
  const setpriv = ['/usr/bin/setpriv', '/bin/setpriv', '/usr/sbin/setpriv'].find((path) =>
    existsSync(path),
  );
  if (setpriv === undefined) return [];
  return [
    setpriv,
    `--reuid=${String(as.uid)}`,
    `--regid=${String(as.gid)}`,
    '--clear-groups',
    '--bounding-set=-all',
    '--inh-caps=-all',
    '--ambient-caps=-all',
    '--',
  ];
}

/** The form a copy is started in. */
type LaunchForm = 'plain' | 'dropped' | 'namespaced' | 'privileged';

/** What the rule reads off the machine; a proof hands its own. */
export interface MachineRule {
  root: boolean;
  user: AgentUser | undefined;
  /** The words that run a command as the agents' user with nothing of
   * root's left, before the command; none where the machine has no way
   * to drop. */
  drop: readonly string[];
  criu: boolean;
  unshare: string | undefined;
}

/** The machine as it is. */
export function machineRule(root: string): MachineRule {
  const user = agentUserOf(root);
  return {
    root: asRoot(),
    user,
    drop: user === undefined ? [] : privilegeDrop(user),
    criu: criuPresent(),
    unshare: unsharePath(),
  };
}

// A release can be a workspace or an installed view. The launcher
// supplies its trusted paths and reads the host package only on demand.
export interface Installation {
  folder: string;
  program: string;
  version: string;
  host(): { type: string; digest: string } | undefined;
  hasAgent(id: string): boolean;
}

/**
 * Only the release's host job needs privileges for snapshots, restores and firewall changes.
 * When a digest is present it must match the installed host package. If the lookup fails, drop
 * privileges.
 */
export function privileged(release: Installation, facts: VersionFacts): boolean {
  if (facts.agentId !== HOST_AGENT) return false;
  if (facts.digest === undefined) return true;
  try {
    const own = release.host();
    return own !== undefined && own.digest === facts.digest;
  } catch {
    return false;
  }
}

/** The form the rule gives a copy. */
export function formOf(
  facts: VersionFacts,
  release: Installation,
  machine: MachineRule,
): LaunchForm {
  if (!machine.root) return 'plain';
  if (privileged(release, facts)) return 'privileged';
  // Namespaces of its own where the machine has both tools for them.
  if (facts.type !== 'job' && machine.criu && machine.unshare !== undefined) return 'namespaced';
  return 'dropped';
}

/** Where a copy's streams go: its folder and its error file there. */
interface CopyPlace {
  folder: string;
  errorFile: string;
}

/** The command line that starts `command` in the form given: the
 * holder, the mount program, a session of its own, the drop and the
 * copy program before the command for a namespaced copy; the drop and
 * the copy program for a dropped one, the drop alone when no place is
 * given (`cernanto-agent`'s own work under the drop, its streams the
 * caller's); the command itself otherwise. A form that drops refuses
 * when it cannot: an agent never runs as root, so a plane whose root
 * folder is root's own, or a machine without the drop's tool, starts
 * no agent. */
export function commandLineOf(
  form: LaunchForm,
  command: readonly string[],
  machine: MachineRule,
  place?: CopyPlace,
): { file: string; args: string[] } {
  const [file, ...rest] = command;
  if (file === undefined) throw new Error('a launch names a program');
  if (form === 'plain' || form === 'privileged') return { file, args: rest };
  if (machine.user === undefined)
    throw new Error(
      "the plane's root folder is root's own, so no agents' user is known and an agent never runs as root: give the root folder to the agents' user",
    );
  const { drop } = machine;
  if (drop.length === 0)
    throw new Error(
      'this machine has no setpriv to drop root before an agent runs, and an agent never runs as root',
    );
  const copy =
    place === undefined
      ? []
      : [
          '/bin/sh',
          '-c',
          copyProgram(form === 'namespaced'),
          'cernanto-copy',
          place.folder,
          place.errorFile,
        ];
  if (form === 'dropped') {
    const [first, ...tail] = drop;
    if (first === undefined) throw new Error('the drop names no program');
    return { file: first, args: [...tail, ...copy, file, ...rest] };
  }
  if (machine.unshare === undefined)
    throw new Error('the copy parks into snapshots and this machine has no unshare command');
  if (place === undefined) throw new Error('a namespaced copy names its folder and its error file');
  return {
    file: machine.unshare,
    args: [
      '--pid',
      '--fork',
      '--mount',
      '--propagation',
      'private',
      '--',
      '/bin/sh',
      '-c',
      NAMESPACE_PROGRAM,
      'cernanto-namespace',
      'setsid',
      ...drop,
      ...copy,
      file,
      ...rest,
    ],
  };
}

/** The environment a copy starts with: the machine's basics every
 * process of the plane gets, made by the system's one rule (a home, a
 * user and a temp folder even where the launcher's environment names
 * none, a proxy from either spelling), the clock and the locale the
 * same on every machine, the proofs' one switch when it is set, and the agent's
 * debug section for a copy of a compile's verification pair (its
 * version's launch carries the form `test` or `tester`) and for a
 * copy of an agent whose traces are set to debug (its launch says so),
 * so the coding assistant's debug lines reach the trace of a test run and of an
 * agent a person set to debug, and nothing of a normal run, a module
 * started by itself among them: Node reads the section when the
 * process starts. Nothing of the launcher's own environment beyond
 * that. A copy handed to another user is given `home`, that user's
 * folder, for its home: the launcher's own home is root's and no
 * agent's to write. */
export function copyEnvironment(
  facts?: { form?: string | undefined; traces?: string | undefined },
  home?: string,
): Record<string, string> {
  const debug = facts?.form === 'test' || facts?.form === 'tester' || facts?.traces === 'debug';
  return {
    ...childEnvironment(),
    ...proofsEnvironment(),
    TZ: 'UTC',
    LANG: 'C.UTF-8',
    LC_ALL: 'C.UTF-8',
    ...(debug ? { NODE_DEBUG: 'agent' } : {}),
    ...(home === undefined ? {} : { HOME: home }),
  };
}

// A restore needs the absolute paths in the image, even after several
// moves. Its reservation must still be distinct from every earlier one.
export function freshAttempt(snapshotAttempt?: string): string {
  const nonce = randomBytes(16).toString('hex');
  return snapshotAttempt === undefined ? nonce : folderKey(snapshotAttempt) + '.' + nonce;
}

// This is the process's private working directory. The version path
// still holds the host's control files across launches.
export function runFolder(
  home: string,
  facts: Pick<VersionFacts, 'agentId' | 'port'>,
  attempt: string,
): string {
  return join(home, 'runs', versionName(facts.agentId, facts.port) + '.' + folderKey(attempt));
}

const ATTEMPT = /^[0-9a-f]{32}(?:\.[0-9a-f]{32})?$/;
function folderKey(attempt: string): string {
  if (!ATTEMPT.test(attempt)) throw new Error('invalid launch attempt');
  return attempt.slice(0, 32);
}

/** What a detached start is asked. */
interface DetachAsk {
  release: Installation;
  machine: MachineFacts;
  facts: VersionFacts;
  /** The copy and its attempt, for a copy on a plane whose record is
   * written; none for a copy of the release's own package at boot. */
  slot?: { copy: number; attempt: string } | undefined;
  folder: string;
  /** `cernanto-agent`'s own words after the program: the version, the copy
   * and the attempt, or the agent id. */
  words: string[];
}

/** Whether a link stands at a path. */
function linkAt(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

/** Opens a copy's error file for its launch, created or truncated, in
 * a folder of the launcher's own (a laptop's, or the host job's home): never
 * through a link, and what is opened must be a regular file. The open
 * itself refuses a link where the system has a flag for it; where it
 * has none, the path is looked at first. */
export function openErrorFile(path: string): number {
  const { O_WRONLY, O_CREAT, O_TRUNC } = constants;
  const noFollow = (constants as { O_NOFOLLOW?: number }).O_NOFOLLOW;
  if (noFollow === undefined && linkAt(path))
    throw new Error(`${path} is not a regular file; the copy's error file is refused`);
  const descriptor = openSync(path, O_WRONLY | O_CREAT | O_TRUNC | (noFollow ?? 0), 0o600);
  if (!fstatSync(descriptor).isFile()) {
    closeSync(descriptor);
    throw new Error(`${path} is not a regular file; the copy's error file is refused`);
  }
  return descriptor;
}

/** Starts the copy detached in the form the rule gives it, its error
 * stream into its folder's control file, with a fresh environment, and
 * answers its pid: the pid of the holder for a namespaced copy, which
 * is what a kill, a snapshot or an adoption addresses. A copy the drop
 * hands to the agents' user makes its folder and opens its error file
 * itself, after the drop: the launcher, root, touches nothing in the
 * agents' folders, and the copy's home is the agents' root, never the
 * launcher's own. The privileged copy's folder is in the host job's
 * home, checked root's alone before anything is made there. */
export async function spawnDetached(ask: DetachAsk): Promise<Started> {
  const rule = machineRule(ask.machine.root);
  const form = formOf(ask.facts, ask.release, rule);
  const copy = ask.slot?.copy ?? 0;
  const errorFile = join(ask.folder, errorFileOf(copy));
  const program = [process.execPath, ask.release.program, ...ask.words];
  let child;
  if (form === 'dropped' || form === 'namespaced') {
    const command = commandLineOf(form, program, rule, { folder: ask.folder, errorFile });
    child = spawn(command.file, command.args, {
      cwd: '/',
      detached: true,
      stdio: 'ignore',
      env: copyEnvironment(ask.facts, ask.machine.root),
      windowsHide: true,
    });
  } else {
    if (form === 'privileged') rootsAloneFolder(ask.machine.home);
    mkdirSync(dirname(errorFile), { recursive: true, mode: 0o700 });
    const descriptor = openErrorFile(errorFile);
    const command = commandLineOf(form, program, rule);
    try {
      child = spawn(command.file, command.args, {
        cwd: ask.folder,
        detached: true,
        stdio: ['ignore', descriptor, descriptor],
        env: copyEnvironment(ask.facts),
        windowsHide: true,
      });
    } finally {
      closeSync(descriptor);
    }
  }
  await new Promise<void>((started, failed) => {
    child.once('spawn', started);
    child.once('error', failed);
  });
  child.unref();
  const pid = child.pid;
  if (pid === undefined) throw new Error(`the copy of ${ask.facts.agentId} did not start`);
  const started = child;
  return {
    pid,
    runs: () => started.exitCode === null && started.signalCode === null,
    signal: (name) => {
      started.kill(name);
    },
  };
}

/** A process the launcher started and still holds by its handle: its
 * pid, whether it still runs, and a signal through the handle itself,
 * which reaches that process and no other. */
export interface Started {
  pid: number;
  runs: () => boolean;
  signal: (name: NodeJS.Signals) => void;
}

/**
 * Clean up a failed launch immediately. If we couldn't record the process or read its
 * identity, no other process can be counted on to stop it. A PID or group ID can be reused,
 * so only act on processes we can tie to this launch.
 *
 * Use the live child handle, processes and groups observed under it, and the launch marker
 * inherited by commands. The start time from `identityHeld` can also identify descendants
 * that still name a parent after it exits.
 *
 * If the process disappeared before we signalled it or observed its start time, a machine
 * that hides process environments gives us no way to find its children. Report that
 * uncertainty alongside the launch error, just as we report any process that could not be
 * verified or stopped.
 */
export async function endStarted(
  started: Started,
  word: string,
  identity?: ProcessIdentity,
  machine: StopMachine = MACHINE,
): Promise<void> {
  const stopped = await stopOwned(
    new Ownership({
      roots: () => (started.runs() ? [started.pid] : []),
      words: [word],
      under: { pid: started.pid, ...identity },
      spare: [process.pid, process.ppid],
    }),
    {
      graceMs: 0,
      atOnce: true,
      also: (name) => {
        if (started.runs()) started.signal(name);
      },
    },
    machine,
  );
  if (stopped.signalled.includes(started.pid) || identity?.started !== undefined) return;
  if (!(await machine.read(true)).facts.environments)
    throw new Error(
      `Process ${String(started.pid)} exited before its start time could be verified. This machine doesn't expose process environments, so the launcher couldn't identify any processes it started.`,
    );
}

/**
 * Read the process identity while the launcher still owns the handle. The system can reuse a
 * PID after exit, so trust the start time only if the handle still reports a running process
 * after the read. Keep the boot ID either way.
 */
export async function identityHeld(started: Started): Promise<ProcessIdentity> {
  const told = await identityOf(started.pid, lookedUp, START_PATIENCE_MS, () => started.runs());
  return started.runs() ? told : { boot: told.boot };
}

/**
 * Check the `identity` returned by `identityHeld`. A PID alone cannot establish ownership
 * when the host later tries to stop a process. If a
 * running process has no verifiable start time, fail the launch while `endStarted` can still
 * stop it. If it already exited, keep the boot ID so its record and error stream can explain
 * what happened.
 */
export function identityToHandOn(started: Started, identity: ProcessIdentity): ProcessIdentity {
  if (identity.started === undefined && started.runs())
    throw new Error(
      `Cannot verify the start time of process ${String(started.pid)}. The launcher cannot safely identify it later.`,
    );
  return identity;
}

/** The identity of a process as a record carries it: this boot's, and
 * the process's start where the system's table named one. */
export type ProcessIdentity = Identity;

/** How long the launcher waits in all for the system to tell the start
 * of the process it started: well inside the time the host job gives a
 * launch. A read is a tool run, and a tool that does not answer under a
 * storm of starts takes its own limit for each try, so tries counted
 * one by one could outlast whoever waits for the launcher; ended over
 * its wait, the launcher would leave a live process whose record holds
 * a pid and no start, which no read can vouch for. So the wait has one
 * end, and the launcher that is not told by then fails its own launch
 * and ends its own process. */
export const START_PATIENCE_MS = 30_000;

/** The identity of a process just started, by the process adapter's
 * own lookup: its start as the system tells it and this boot's
 * identity. The launcher's part is the patience: asked again when the
 * read does not list the pid yet, or fails, until the start is told,
 * the process has left (`there`, the word of whoever holds it: no later
 * read lists a process that left, as one that ends at its load) or
 * the patience is over, and an ask still under way then is waited for
 * no longer. A start the read never named is left out, and what
 * becomes of the launch then is `identityToHandOn`'s to say; a boot no
 * read told fails the launch, in the last read's own words, or in
 * these when no read answered at all. */
export async function identityOf(
  pid: number,
  lookup: (pid: number) => Promise<ProcessIdentity> = lookedUp,
  patienceMs: number = START_PATIENCE_MS,
  there: () => boolean = () => true,
): Promise<ProcessIdentity> {
  let told: ProcessIdentity | undefined;
  let failure: Error | undefined;
  const wait = { over: false };
  const waiting = (): boolean => !wait.over;
  const asks = (async (): Promise<void> => {
    while (waiting()) {
      try {
        const answer = await lookup(pid);
        if (!waiting()) return;
        told = answer;
        if (answer.started !== undefined) return;
      } catch (error) {
        if (!waiting()) return;
        failure =
          error instanceof Error
            ? error
            : new Error('the processes could not be read', { cause: error });
      }
      if (!there()) return;
      await pause(50);
    }
  })();
  let timer: NodeJS.Timeout | undefined;
  const patience = new Promise<void>((done) => {
    timer = setTimeout(done, patienceMs);
  });
  await Promise.race([asks, patience]);
  wait.over = true;
  clearTimeout(timer);
  if (told !== undefined) return told;
  if (failure !== undefined) throw failure;
  throw new Error(
    `Process ${String(pid)} did not appear in the process list within ${String(patienceMs)} ms.`,
  );
}

/** Issues the grant of a copy's log for a launch or a restore, under
 * the life the launch names, or the life the agent's name stands under
 * when it names none (the copy's boot asks the same record). */
export async function issueGrant(
  storeUrl: string,
  agentId: string,
  version: number,
  copy: number,
  life?: string,
): Promise<number> {
  return issueLaunch(
    storeUrl,
    logNameOf({ service: agentId, version: String(version), copy }),
    life ?? (await lifeOnPlane(storeUrl, agentId)),
  );
}

/** Writes the attempt on a copy's record before its spawn: the record's
 * process field anew, the pid to come. A record that is gone is a copy
 * with no place on the plane, refused in words. */
export async function reserveAttempt(
  storeUrl: string,
  version: number,
  copy: number,
  attempt: string,
  /** The holder this launch acts for: the record must name this host at
   * this epoch still, or the slot is another host's now and the launch
   * is refused in words, never written over the newer holder's. */
  holder: { host: string; epoch: number },
  restores?: string,
  /** The grant issued from the copy's log for this launch, which the
   * copy owns its log by. */
  launch?: number,
): Promise<void> {
  const key = copyKey(version, copy);
  let moved: string | undefined;
  const written = await updateRecord(storeUrl, key, (current) => {
    if (current === undefined) return undefined;
    if (current['host'] !== holder.host || current['epoch'] !== holder.epoch) {
      moved = `the slot ${key} is ${String(current['host'])}'s at epoch ${String(current['epoch'])} now, not ${holder.host}'s at ${String(holder.epoch)}; this launch is not its holder's`;
      return undefined;
    }
    return {
      ...current,
      process: {
        attempt,
        epoch: holder.epoch,
        at: Date.now(),
        ...(restores === undefined ? {} : { restores }),
        ...(launch === undefined ? {} : { launch }),
      },
    };
  });
  if (moved !== undefined) throw new Error(moved);
  if (written === undefined)
    throw new Error(`no slot record stands for ${key}: this copy has no place on the plane`);
}

/** The process a detached start started for a copy, as the copy's
 * record names it: the attempt it was reserved under, its pid, and its
 * identity where the system told one; and the tenure it was started
 * under, the epoch the record named when the launcher reserved its
 * attempt on it. */
export type Launched = { attempt: string; pid: number; epoch: number } & Partial<ProcessIdentity>;

/** WHAT A DETACHED START OF A COPY ANSWERS, the last line of its
 * output: the process it started and the tenure it started it under,
 * one JSON object. Whoever asked for the launch holds the copy by this
 * process and at this epoch from the launch's end on, whatever became
 * of the record meanwhile: the launcher reads the record when it runs,
 * later than whoever asked, so the tenure is the launcher's to say.
 * @example launchedLine({ attempt: '1a2b3c4d', pid: 4242, boot: 'b-1', epoch: 3 }); // '{"attempt":"1a2b3c4d","pid":4242,"boot":"b-1","epoch":3}'
 */
export function launchedLine(launched: Launched): string {
  const { attempt, pid, started, boot, epoch } = launched;
  return JSON.stringify({
    attempt,
    pid,
    ...(started === undefined ? {} : { started }),
    ...(boot === undefined ? {} : { boot }),
    epoch,
  });
}

/** Writes the pid of the process started under the attempt, with its
 * identity where it is known already; a record that moved on to another
 * attempt meanwhile is left as it is, and the copy, which compares the
 * attempts, leaves. The pid is written the moment the process is
 * started and the identity when the table answered: a record that named
 * an attempt with no pid for long reads as a launch that failed, and is
 * launched again beside the copy that runs. */
export async function recordProcess(
  storeUrl: string,
  version: number,
  copy: number,
  attempt: string,
  identity: { pid: number } & Partial<ProcessIdentity>,
): Promise<void> {
  await updateRecord(storeUrl, copyKey(version, copy), (current) => {
    const standing = current?.['process'];
    if (
      current === undefined ||
      typeof standing !== 'object' ||
      standing === null ||
      (standing as { attempt?: unknown }).attempt !== attempt
    )
      return undefined;
    return { ...current, process: { ...(standing as Record<string, unknown>), ...identity } };
  });
}

/** The host job's place: a record of its own at the lowest copy index
 * of its version that no other host's record holds, with this
 * process as its process (the host job is `cernanto-agent`'s own process and
 * names its own pid). A record of this host is taken over whether its
 * process lives or not: the host job that comes back keeps its place,
 * and the copy of an earlier one is fenced by the attempt and leaves.
 * Answers the placement. */
export async function placeHostJob(options: {
  machine: MachineFacts;
  release: Installation;
  facts: VersionFacts;
  identity: { pid: number } & ProcessIdentity;
  attempt: string;
}): Promise<Holding> {
  const { machine, release, facts, identity, attempt } = options;
  const version = release.version;
  // The host job runs under the life its name stands under, made when
  // none stands: the launch names it, so the agents that land later are
  // answered the same life.
  const life = facts.life ?? (await lifeOnPlane(machine.store, facts.agentId));
  for (let copy = 0; copy < 64; copy += 1) {
    const key = copyKey(facts.port, copy);
    const standing = await readHolding(machine.store, facts.port, copy).catch(() => undefined);
    if (standing !== undefined && standing.holder.host !== machine.id) continue;
    // The grant of the copy's log, issued before the record names the
    // process: the host job owns its log by it.
    const grant = await issueLaunch(
      machine.store,
      logNameOf({ service: facts.agentId, version: String(facts.port), copy }),
      life,
    );
    const written = await updateRecord(machine.store, key, (current) => {
      const now = Date.now();
      const launched = {
        attempt,
        epoch: current?.['epoch'] ?? 1,
        at: now,
        launch: grant,
        ...identity,
      };
      if (current === undefined)
        return {
          host: machine.id,
          epoch: 1,
          since: now,
          launch: { ...facts, life, release: version },
          release: version,
          process: launched,
        };
      if (current['host'] !== machine.id) return undefined;
      // The host job runs the release it was started under: one that
      // comes back under a newer release names it on its record, which
      // rolls by no other road.
      const launch = current['launch'];
      return {
        ...current,
        release: version,
        ...(typeof launch === 'object' && launch !== null
          ? { launch: { ...(launch as Record<string, unknown>), release: version } }
          : {}),
        process: launched,
      };
    });
    if (written === undefined) continue;
    // A killed host has no supervisor. Its successor owns cleanup after
    // taking the slot, only when the old process is known to be gone.
    const previous = standing?.process;
    if (
      previous?.pid &&
      previous.attempt &&
      previous.epoch === standing?.holder.epoch &&
      ATTEMPT.test(previous.attempt) &&
      !present(previous.pid)
    ) {
      releaseRun(runFolder(machine.home, facts, previous.attempt), previous.attempt);
    }
    const placed = await readHolding(machine.store, facts.port, copy);
    if (placed === undefined)
      throw new Error(
        `the record ${String(facts.port)}/${String(copy)} of ${facts.agentId} left the plane as it was placed`,
      );
    return placed;
  }
  throw new Error(`no copy index of ${facts.agentId} is free for this host`);
}

/** This process's own identity, as the launcher records a child's. */
export async function ownIdentity(): Promise<{ pid: number } & ProcessIdentity> {
  return { pid: process.pid, ...(await identityOf(process.pid)) };
}
