// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The words the plane says to a copy, taken at its call server: `stop`
// (the copy finishes the calls it holds and exits) and `draining` (the
// one copy of an agent leaves a host that is emptied: no new call
// lands, the calls held finish, then the exit). Each is a drain of the
// process with its own words for why. A copy that is closed is told
// its gate instead, and leaves by itself (`leave.ts`). The boot check catches a word issued before the
// server opened. After boot the host sends stop to a displaced tenure.
// An idle copy can miss that word and never try another journal write.
// WAL writes are conditional on the owner throughout the drain.

import { copyRecordAt, stopStandsFor } from './copy-record.js';
import { planeStore } from './connection.js';
import type { Journal } from './journal.js';
import { serviceOfLog } from './log.js';
import { LEASE_MS, processFacts } from './facts.js';
import type { HolderFacts } from './facts.js';
import { closeCallServer } from './call-server.js';
import { closeListeners } from './listeners.js';
import { ownEntryKey } from './copy-entry.js';
import { kernelSay } from '../traces/observe.js';

/** A word the plane said to the copy. */
export type Word = 'stop' | 'draining';

/** What a reading of the record found: confirmed, a word, or fenced. */
export type Reading = 'confirmed' | { word: Word; why: string } | { fenced: string };

/** What a reading is made against. */
export interface Watched {
  holder: HolderFacts | undefined;
  /** The attempt this copy was launched under, when it was. */
  attempt: string | undefined;
  /** The record the words are read on: the copy's own. */
  key: string | undefined;
}

/** One reading of the record and the words on it. A record the plane
 * removed is a fence for a placed copy: its place on the plane is gone
 * (its version retired, its count lowered), and a copy that served
 * on would take calls it cannot finish. */
export async function readWords(watched: Watched): Promise<Reading> {
  const { holder } = watched;
  if (watched.key === undefined) return 'confirmed';
  const record = await copyRecordAt(watched.key);
  if (record === undefined) {
    return holder === undefined
      ? 'confirmed'
      : { fenced: `the record ${watched.key} was removed: this copy's place on the plane is gone` };
  }
  const { host: held, epoch, process: launched } = record;
  if (holder !== undefined && held !== undefined && held !== holder.host)
    return { fenced: `the record ${watched.key} is held by ${held}, not by ${holder.host}` };
  if (holder !== undefined && epoch !== undefined && epoch > holder.epoch)
    return {
      fenced: `the record ${watched.key} is held at epoch ${String(epoch)}, past this copy's ${String(holder.epoch)}`,
    };
  if (
    watched.attempt !== undefined &&
    launched?.attempt !== undefined &&
    launched.attempt !== watched.attempt &&
    launched.restores !== watched.attempt
  )
    return {
      fenced: `the record ${watched.key} runs the attempt ${launched.attempt} now, not this copy's ${watched.attempt}`,
    };
  // A stop word naming no attempt is for the copies running when it was
  // said: one said before this copy's own launch was superseded by the
  // launch, as the host job's words have it, and stops nobody now.
  if (stopStandsFor(record, watched.attempt))
    return { word: 'stop', why: `the record ${watched.key} says stop` };
  if (record.draining === true)
    return { word: 'draining', why: `the record ${watched.key} says draining` };
  return 'confirmed';
}

let onWord: ((word: Word, why: string) => void) | undefined;
let onDrain: ((why: string, code: number) => void) | undefined;
const said = new Set<Word>();

/** Installs what the words do in this process; answers what uninstalls
 * them. `drain` is the process's own drain (the intake stopped, the
 * calls in flight finished, the process gone with the code), asked on a
 * fence with the code 2; `word` is asked once per word the plane says. */
export function installWords(options: {
  drain: (why: string, code: number) => void;
  word: (word: Word, why: string) => void;
}): () => void {
  onWord = options.word;
  onDrain = options.drain;
  said.clear();
  return () => {
    onWord = undefined;
    onDrain = undefined;
  };
}

let onGate: ((closed: boolean, why: string) => void) | undefined;

/** Installs what the copy does when it is told its gate; answers what
 * uninstalls it. */
export function installGate(listener: (closed: boolean, why: string) => void): () => void {
  onGate = listener;
  return () => {
    onGate = undefined;
  };
}

/** Takes the gate the plane told this copy: closed, or open again. It
 * is no word: nothing drains on it, and it may be told any number of
 * times in either direction. What the copy does at last rests on its
 * record and never on what it was told. Answers whether the process
 * takes a gate (one the plane does not run takes none). */
export function takeGate(closed: boolean, why: string): boolean {
  const listener = onGate;
  if (listener === undefined) return false;
  listener(closed, why);
  return true;
}

/** Takes a word the plane posted to this copy: said once, and the
 * process drains on it. Answers whether the process takes words (one
 * the plane does not run takes none). */
export function takeWord(word: Word, why: string): boolean {
  const listener = onWord;
  if (listener === undefined) return false;
  if (said.has(word)) return true;
  said.add(word);
  kernelSay(`${word}: ${why}\n`, 'info');
  listener(word, why);
  return true;
}

/** A takeover is durable even when the old host was unreachable. Read
 * only the log head once per lease, also after a slot has disappeared.
 * A missing answer or a drain alone says nothing about ownership. */
export function watchOwnership(
  journal: Pick<Journal, 'log' | 'life' | 'launch' | 'attempt'>,
): () => void {
  const holder = processFacts().holder;
  if (!holder) return () => {};
  const { log, life } = journal;
  const service = serviceOfLog(log);
  let stopped = false;
  let timer: NodeJS.Timeout;
  const check = async (): Promise<void> => {
    const { attempt, launch } = journal;
    try {
      const head = await (await planeStore()).logsOf(service, life).head(log);
      if (
        !stopped &&
        head &&
        head.launch > launch &&
        head.owner !== attempt &&
        journal.attempt === attempt &&
        journal.launch === launch
      ) {
        fence(`another copy has taken over the journal ${log}`);
        return;
      }
    } catch {
      // Store outages are inconclusive. Try again after the next lease.
    }
    if (!stopped) schedule();
  };
  const schedule = (): void => {
    timer = setTimeout(() => {
      void check();
    }, holder.leaseMs).unref();
  };
  schedule();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

// Stop both kinds of intake immediately. Give a pipe a short chance to
// deliver the last line, including when its reader stopped answering.
export async function exitFenced(why: string): Promise<never> {
  closeListeners();
  void closeCallServer().catch(() => undefined);
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 100);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    try {
      kernelSay('fenced: ' + why + '; the process exits\n', 'error', done);
    } catch {
      done();
    }
  });
  return process.exit(2);
}

/** Fences the copy: the listeners closed first, the reason said, and
 * the drain given a lease before the process exits regardless, so a
 * fenced copy takes nothing more and whoever runs it has every fact it
 * needs. */
export function fence(why: string): void {
  const drain = onDrain;
  if (drain === undefined) {
    void exitFenced(why);
    return;
  }
  closeListeners();
  kernelSay(
    `fenced: ${why}; the listeners are closed, the calls in flight finish within a lease and the process exits\n`,
  );
  drain(why, 2);
  const leaseMs = processFacts().holder?.leaseMs ?? LEASE_MS;
  setTimeout(() => {
    void exitFenced('a lease passed with calls still in flight');
  }, leaseMs).unref();
}

/** Reads the copy's own record once, at its boot, and acts on what it
 * says: a word said before the copy could be posted it is taken, and a
 * place that is no longer the copy's own fences it. A record that
 * cannot be read this moment decides nothing. */
export async function readWordsAtBoot(): Promise<void> {
  const facts = processFacts();
  const key = ownEntryKey();
  if (key === undefined) return;
  let found: Reading;
  try {
    found = await readWords({ holder: facts.holder, attempt: facts.attempt, key });
  } catch {
    return;
  }
  if (typeof found === 'object' && 'fenced' in found) {
    fence(found.fenced);
    return;
  }
  if (typeof found === 'object' && 'word' in found) takeWord(found.word, found.why);
}
