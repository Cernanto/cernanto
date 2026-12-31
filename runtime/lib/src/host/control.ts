// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Process operations are resolved from the installed release, never
// from the version folder a user package can write.
import { closeSync, mkdirSync, openSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { endRecorded, present, sample, type Recorded } from '../machine.js';
import { COPY_ROADS, HOST_AGENT, SEAM } from '../kernel/seam.js';
import { addressFileOf, errorFileOf } from '../kernel/control.js';
import { agentOfCopy, type CopyRead } from '../kernel/copy-record.js';
import { copiesOnHost, readHolding, updateRecord } from '../kernel/plane.js';
import { hostCall } from '../language/serving.js';
import { processFacts, setProcessFacts } from '../kernel/facts.js';
import { machineFacts, versionFolder, type MachineFacts } from './place.js';
import { postWord, stopCopies, stopHostJob } from './stop.js';
import {
  asRoot,
  commandLineOf,
  endStarted,
  freshAttempt,
  identityHeld,
  identityToHandOn,
  issueGrant,
  launchedLine,
  machineRule,
  recordProcess,
  runFolder,
  reserveAttempt,
  spawnDetached,
  type Installation,
  type ProcessIdentity,
} from './launch.js';
import { folderOf, hostJobAlone, hostJobFacts, linkSecrets, placementFor } from './placement.js';
import { releaseRun, runPreparation, type MaterializeAsk } from './prepare.js';
import { askingAgain, within, say, PLANE_PATIENCE_MS, MATERIALIZE_PATIENCE_MS } from './waiting.js';
import { LAUNCH_WORD } from '../kernel/commands.js';

const WORD_PATIENCE_MS = 15_000;
const HOST_LEAVE_MS = 60_000;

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

/**
 * Stop the host job before stopping its copies. It restarts missing copies, and a timeout
 * alone doesn't prove it exited. Check the recorded process identity. If it matches, request
 * `stopAll` with the grace period and terminate the process if it can't respond or exit in
 * time. If identity is unknown, stop nothing. Clean up any remaining launchers even if the
 * host job exited or its PID was reused.
 *
 * Once the host job is gone, ask the remaining copies to stop together. They share one grace
 * period. Wait for the processes to exit, then clean up each launch, including any surviving
 * children. A copy with an uncertain identity can receive a stop request but no signal.
 * Report it as a failure.
 *
 * A grace period of 0 skips TERM and the wait before forced termination. Still allow up to 15
 * seconds for the host job to accept the stop request. That prevents a launch in progress
 * from leaving an unrecorded copy.
 */
export async function stopHost(release: Installation, graceMs: number): Promise<void> {
  const machine = machineFacts(release.folder);
  setProcessFacts({ ...processFacts(), storeUrl: machine.store });
  const all = await askingAgain('the plane', WORD_PATIENCE_MS, () =>
    copiesOnHost(machine.store, machine.id),
  );
  const hostJobs = all
    .filter(({ record }) => agentOfCopy(record) === HOST_AGENT)
    .flatMap(({ key, record }) => {
      const read = recordedOf(record);
      return read === undefined ? [] : [{ key, record, ...read }];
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
  // Once every recorded process is confirmed gone, finish the cleanup
  // for hard kills, including a host that could not run its exit hook.
  for (const { key, record } of [...hostJobs, ...copies]) {
    const attempt = record.process?.attempt;
    const agentId = agentOfCopy(record);
    const port = Number(key.split('/')[1]);
    if (!attempt || !agentId || !Number.isSafeInteger(port)) continue;
    const root = agentId === HOST_AGENT ? machine.home : machine.root;
    try {
      releaseRun(runFolder(root, { agentId, port }, attempt), attempt);
    } catch (error) {
      say(`could not clean the working folder of ${key}: ${String(error)}`);
    }
  }
}

/** Starts a copy as its own process and exits: the detached start. */
export async function detach(release: Installation, words: string[]): Promise<void> {
  const machine = machineFacts(release.folder);
  const [first, second] = words;
  if (first === undefined) throw new Error('--detach names what to run');
  if (second !== undefined) {
    // A copy on a plane: the attempt reserved on the record before the
    // spawn, the pid with its identity written after.
    const version = Number(first);
    const copy = Number(second);
    if (!Number.isSafeInteger(version) || version < 1 || !Number.isSafeInteger(copy))
      throw new Error(`--detach takes <version> <copy>, or ${HOST_AGENT}`);
    const { facts, placement } = await placementFor(machine, version, copy);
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
      // If we cannot report a successful start, stop the process and any descendants it
      // launched. The caller will see a failed launch and the process may no longer have a
      // record.
      const failed = error instanceof Error ? error.message : String(error);
      // Read the start time now if the launch failed before we could read it. After exit, the
      // PID may belong to a different process.
      if (!asked) told = await identityHeld(started).catch(() => undefined);
      // Stop the child through its handle. If we can't verify that all its descendants stopped,
      // report that uncertainty alongside the original error.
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
  // The host job places itself when activated, with a record of its
  // own at the lowest free index.
  const { pid } = await spawnDetached({ release, machine, facts, folder, words: [facts.agentId] });
  say(`started ${facts.agentId} as pid ${String(pid)}`);
}

/** Prepares a fresh workspace at the path saved by CRIU and reserves the
 * restore's attempt, naming the life the snapshot holds; runs nothing. As
 * root, the same under the drop, since the materialize runs the
 * closure's install scripts. */
export async function prepareRestore(
  release: Installation,
  version: number,
  copy: number,
  prepare: (ask: MaterializeAsk) => Promise<unknown>,
): Promise<string> {
  const machine = machineFacts(release.folder);
  if (asRoot()) {
    const rule = machineRule(machine.root);
    const command = commandLineOf(
      'dropped',
      [process.execPath, release.program, '--prepare', String(version), String(copy)],
      rule,
    );
    // The dropped process first reads the plane, then supervises
    // preparation. Allow it to finish its own stop before this guard.
    const reply = await runPreparation(command.file, command.args, {
      env: { ...process.env, TZ: 'UTC', HOME: machine.root },
      timeoutMs: PLANE_PATIENCE_MS + MATERIALIZE_PATIENCE_MS + 60_000,
    });
    const { attempt } = JSON.parse(reply) as { attempt: string };
    return attempt;
  }
  const { facts, placement } = await placementFor(machine, version, copy);
  const folder = versionFolder(machine.root, facts.agentId, facts.port);
  const snapshot = placement.record['snapshot'] as { attempt?: unknown } | undefined;
  if (typeof snapshot?.attempt !== 'string') throw new Error('no snapshot launch to restore');
  const attempt = freshAttempt(snapshot.attempt);
  const launch = await issueGrant(machine.store, facts.agentId, version, copy, facts.life);
  await reserveAttempt(
    machine.store,
    version,
    copy,
    attempt,
    { host: machine.id, epoch: placement.holder.epoch },
    snapshot.attempt,
    launch,
  );
  const workingDir = runFolder(machine.root, facts, attempt);
  await prepare({
    release: release.folder,
    machine,
    folder: workingDir,
    attempt,
    facts,
    keepsPrivileges: false,
  });
  try {
    const current = await readHolding(machine.store, version, copy);
    if (
      current?.holder.host !== machine.id ||
      current.holder.epoch !== placement.holder.epoch ||
      current.process?.epoch !== placement.holder.epoch ||
      current.process.attempt !== attempt ||
      current.process.launch !== launch
    ) {
      throw new Error('the slot changed during restore preparation');
    }
    linkSecrets(machine, workingDir, release.hasAgent(facts.agentId));
    // The copy's error file, which a restored tree reopens by its path:
    // laid out here as a launch lays it, empty.
    const errorFile = join(folder, errorFileOf(copy));
    mkdirSync(dirname(errorFile), { recursive: true, mode: 0o700 });
    closeSync(openSync(errorFile, 'a', 0o600));
    // The address this host's copies bind: a tree restored here came from
    // a snapshot taken elsewhere, and takes the address at its resume.
    if (machine.address !== undefined)
      writeFileSync(join(folder, addressFileOf(copy)), `${machine.address}\n`, {
        mode: 0o600,
      });
    return attempt;
  } catch (error) {
    releaseRun(workingDir, attempt);
    throw error;
  }
}
