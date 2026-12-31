// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Stop the host job first so it can't restart copies during shutdown. Then stop the copies
// recorded by control.ts, including any child processes that outlived them. Signal a process
// only if its identity matches the record. Report any process that remains or could not be
// verified.
//
// THE STOP WAITS FOR A COPY'S PROCESS TO LEAVE, NEVER FOR ITS ANSWER.
// The words go out to every copy at once, and the grace is one, every
// copy's, counted from that moment: a copy that answers its word late
// or never costs the stop no time of its own, and under no grace the
// ends begin at once, beside the words.

import { setTimeout as pause } from 'node:timers/promises';

import { answerOf, wallElapsedMs } from '../machine.js';
import type { EndAnswer } from '../kernel/seam.js';
import type { EndHow, Present, Recorded, Sample } from '../kernel/process-adapter.js';

/** The record used to identify a copy during shutdown. */
export interface CopyToStop {
  /** The record's key, for the words. */
  key: string;
  recorded: Recorded;
  /** The word of its launch, whole (`NAME=value`), or empty where the
   * record has none. */
  word: string;
}

/** What the stop asks of the machine and of the plane: the process
 * adapter and the records in `cernanto-agent`, a play of them in a proof. */
export interface CopiesStop<Copy extends CopyToStop> {
  /** A read of now. */
  read(): Promise<Sample>;
  /** THE END of a recorded process and of what its launch left. */
  end(recorded: Recorded, word: string, how: EndHow): Promise<EndAnswer>;
  /** Whether the system says a process is at a pid. */
  present: Present;
  /** The stop word, said to one copy: written on its record, then
   * posted to it. The post is given up when `cut` says so. */
  stopWord(copy: Copy, cut: AbortSignal): Promise<void>;
  say(line: string): void;
}

/** How long a word posted to a copy may go unanswered before it is
 * given up: the copy reads the word on its record. */
const POST_PATIENCE_MS = 15_000;

/** Posts a word to a copy's call server. Nothing is made of the answer,
 * and one that does not come is given up after the patience, or at
 * once when `cut` says so. */
export async function postWord(
  url: string,
  headers: Record<string, string>,
  why: string,
  cut: AbortSignal,
): Promise<void> {
  await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ why }),
    signal: AbortSignal.any([cut, AbortSignal.timeout(POST_PATIENCE_MS)]),
  }).catch(() => undefined);
}

/** Wait up to the deadline for the PID to disappear. */
export async function goneWithin(
  pid: number,
  ms: number,
  isPresent: (pid: number) => boolean,
): Promise<boolean> {
  const deadline = wallElapsedMs() + ms;
  while (isPresent(pid)) {
    if (wallElapsedMs() >= deadline) return false;
    await pause(250);
  }
  return true;
}

/** Format a failure as one line in the shutdown report. */
const wordsOf = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).replace(/\s*\n\s*/g, ' ').trim();

/** What the stop asks about the host job, the first half of the host's
 * stop. */
export interface HostJobStop {
  /** A read of now. */
  read(): Promise<Sample>;
  /** THE END of a recorded process and of what its launch left. */
  end(recorded: Recorded, word: string, how: EndHow): Promise<EndAnswer>;
  /** Whether the system says a process is at a pid. */
  present: Present;
  /** The host job's stop word with the grace, one call of it: answers
   * whether a serve took it (a host job whose serve does not run
   * answers that nothing was asked), and fails when it is not answered
   * within its patience. */
  stopWord(graceMs: number): Promise<boolean>;
  /** How long past the grace a host job that took its word has to be
   * gone: its last resorts, and the moment its traces take to leave. */
  leaveMs: number;
  say(line: string): void;
}

/**
 * A silent host job may still be running and can restart missing copies. Verify its identity
 * before sending the stop request. If it cannot respond or outlives the grace period, terminate
 * it. Clean up processes left by its launch even if the host job already exited. Do not stop
 * copies until both the host and its launchers are confirmed gone.
 */
export async function stopHostJob(
  host: CopyToStop,
  name: string,
  graceMs: number,
  by: HostJobStop,
): Promise<void> {
  const { recorded, word } = host;
  const pid = String(recorded.pid);
  const untold = (): Error =>
    new Error(
      `Cannot verify that process ${pid} belongs to the host job on ${name}. Its start time is unavailable. Nothing was stopped.`,
    );
  const answer = answerOf(recorded, await by.read(), (at, now) => by.present(at, now));
  if (answer === 'unknown') throw untold();
  if (answer === 'same') {
    let taken: boolean;
    try {
      taken = await by.stopWord(graceMs);
      by.say(
        taken
          ? `Stopping host ${name}. Each copy has its grace period to finish.`
          : `The host job isn't accepting stop requests. Stopping process ${pid} directly.`,
      );
    } catch (error) {
      taken = false;
      by.say(
        `The host job didn't accept the stop request (${wordsOf(error)}). Stopping process ${pid} directly.`,
      );
    }
    if (taken && !(await goneWithin(recorded.pid, graceMs + by.leaveMs, (at) => by.present(at))))
      by.say(`The host job didn't exit in time. Stopping process ${pid} directly.`);
  }
  // Nothing left is the one answer that says the end is whole: the
  // process is gone, and so is what its launch left.
  const ended = await by.end(recorded, word, { atOnce: graceMs === 0 });
  if (ended.left.length === 0) return;
  if (ended.answer === 'unknown') throw untold();
  throw new Error(
    ended.left.includes(recorded.pid)
      ? `The host job on ${name} is still running (PID ${pid}). No copies were stopped because the host could restart them.`
      : `Processes started by the host job on ${name} are still running (PIDs: ${ended.left.join(', ')}). No copies were stopped because a launcher could start another copy.`,
  );
}

/**
 * Give each recorded copy time to stop. A zero grace period means immediate termination without
 * a preliminary TERM signal or a wait. After trying all copies, report remaining processes,
 * failed attempts and any copy left untouched because its identity could not be verified.
 */
export async function stopCopies<Copy extends CopyToStop>(
  copies: readonly Copy[],
  graceMs: number,
  by: CopiesStop<Copy>,
): Promise<void> {
  if (copies.length === 0) return;
  const atOnce = graceMs === 0;
  const would: string[] = [];
  const unverified: string[] = [];
  const unmade: string[] = [];
  // Collect failures without interrupting the shutdown of the remaining copies.
  const end = async (copy: Copy): Promise<void> => {
    const named = `${copy.key} (pid ${String(copy.recorded.pid)})`;
    let ended: EndAnswer;
    try {
      ended = await by.end(copy.recorded, copy.word, { atOnce });
    } catch (error) {
      unmade.push(`${named}: ${wordsOf(error)}`);
      return;
    }
    if (ended.left.length === 0) return;
    if (ended.answer === 'unknown') unverified.push(named);
    else would.push(`${copy.key} (pid ${ended.left.join(', ')})`);
  };
  const now = await by.read();
  const died: Copy[] = [];
  const there: Copy[] = [];
  for (const copy of copies) {
    const answer = answerOf(copy.recorded, now, (pid, read) => by.present(pid, read));
    if (answer === 'another' || answer === 'gone') died.push(copy);
    else there.push(copy);
  }
  // The word goes to every copy that may run, all of them at once, and
  // nothing waits for it: a copy leaves on it or does not, which its
  // process tells.
  const cut = new AbortController();
  const deadline = wallElapsedMs() + graceMs;
  const words = there.map((copy) =>
    by.stopWord(copy, cut.signal).catch((error: unknown) => {
      by.say(`the stop word of ${copy.key} could not be said: ${wordsOf(error)}`);
    }),
  );
  if (there.length > 0)
    by.say(
      `${String(there.length)} cop${there.length === 1 ? 'y' : 'ies'} outlived the host job and ${there.length === 1 ? 'is' : 'are'} stopped by ${there.length === 1 ? 'its record' : 'their records'}`,
    );
  try {
    await Promise.all([
      // A copy that had died: what its launch left is ended, as the host
      // job would have had it ended at its next look.
      ...died.map(end),
      // A copy that may run: the grace to leave in, and then the end,
      // asked whether it left or not.
      ...there.map(async (copy) => {
        await goneWithin(copy.recorded.pid, Math.max(0, deadline - wallElapsedMs()), (pid) =>
          by.present(pid),
        );
        await end(copy);
      }),
    ]);
  } finally {
    // Every end is made: a word still on its way has nobody to reach,
    // and is given up. Its mark stands on the record.
    cut.abort();
    await Promise.all(words);
  }
  if (would.length === 0 && unverified.length === 0 && unmade.length === 0) return;
  throw new Error(
    [
      ...(would.length === 0 ? [] : [`processes that would not go: ${would.join('; ')}`]),
      ...(unverified.length === 0
        ? []
        : [`could not be verified and were sent no signal: ${unverified.join('; ')}`]),
      ...(unmade.length === 0 ? [] : [`could not be ended: ${unmade.join('; ')}`]),
    ].join('. '),
  );
}
