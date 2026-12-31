// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Track calls for the drain and the CPU meter. An outstanding call
// stays in flight even while every one of its operations is waiting.
// SIGTERM is a drain: the intake stops,
// every call the process holds finishes under the code that started it
// and records, the trace sinks flush, then the process exits. The
// host job's grace is the one bound on that: a call that never finishes
// is ended by the host job's kill. A crash can catch an effect sent but
// not yet journaled and replay it twice; a drain leaves every effect
// journaled.

import { CernantoError } from '../language/errors.js';
import { CLOSE_MS } from './facts.js';
import { noteIdleChange, onIdleChange } from './idle-signal.js';
import { abortCalls, retirementPending } from './lifetime.js';

let inFlightCalls = 0;
/** The calls in flight that only wait for another agent's answer. */
let waitingCalls = 0;
let drainHolds = 0;
let draining = false;
const drainWaiters: (() => void)[] = [];

/** Wakes the drain once nothing is in flight any more. */
function wakeDrainWhenEmpty(): void {
  if (inFlightCalls === 0 && drainHolds === 0) {
    for (const wake of drainWaiters.splice(0)) wake();
  }
}
export function admissionState(): {
  inFlight: number;
  waiting: number;
  holds: number;
  draining: boolean;
} {
  return {
    inFlight: inFlightCalls,
    waiting: waitingCalls,
    holds: drainHolds,
    draining,
  };
}

/** The calls at work: the ones in flight that do not only wait. */
function atWork(): number {
  return inFlightCalls - waitingCalls;
}

/** How many calls of this process are at work now. */
export function callsAtWork(): number {
  return Math.max(0, atWork());
}

/** Told, in the very turn, when a call is at work where none was: a
 * call that starts, or one that goes on after a wait. */
let workListener: (() => void) | undefined;

/** Hears each time work begins in a process that had none at work. */
export function onWorkBegins(listener: (() => void) | undefined): void {
  workListener = listener;
}

/** One more call is at work: said when it is the first. */
function workBegan(): void {
  if (atWork() === 1) workListener?.();
}

// Count a body as waiting once, even with several parallel waits.
export function trackCall(): { waits(): () => void; over(): void } {
  let open = 0;
  let ended = false;
  const waits = (): (() => void) => {
    if (ended) return () => undefined;
    open += 1;
    if (open === 1) {
      waitingCalls += 1;
    }
    let closed = false;
    return () => {
      if (closed || ended) return;
      closed = true;
      open -= 1;
      if (open === 0) {
        waitingCalls -= 1;
        workBegan();
      }
    };
  };
  return {
    waits,
    over: () => {
      if (ended) return;
      ended = true;
      if (open > 0) waitingCalls -= 1;
      open = 0;
    },
  };
}

/** Whether the process is draining: it takes no new call. */
export function isDraining(): boolean {
  return draining;
}

/** Whether the process is in the middle of leaving by itself: it has
 * stopped taking, and writes on its record that it has left. A post
 * that comes meanwhile is answered "ask again" and nothing of it is
 * taken. Unlike a drain this can be called off: a copy whose record
 * says it was opened again takes calls as before. */
let leavingNow = false;

export function isLeaving(): boolean {
  return leavingNow;
}

/** Begins or calls off the leave's first act. */
export function setLeaving(on: boolean): void {
  leavingNow = on;
}

/** Why this copy knows itself closed, as its record says it
 * (`CLOSED_FOR`), and nothing while it is open. A closed copy runs on
 * and takes what reaches it; what its kind does of its own when it is
 * closed reads this. */
let closedWhy: string | undefined;

/** Why the copy is closed; nothing for an open copy. */
export function closedFor(): string | undefined {
  return closedWhy;
}

/** The copy's gate, as it was told it or read it on its record. */
export function setClosedFor(why: string | undefined): void {
  closedWhy = why;
}

// A drain stops new takes. Every accepted call still starts unless the
// process has lost the right to run it.
export function admit(functionName: string): void {
  if (retirementPending()) {
    throw new CernantoError({
      kind: 'retryable',
      message: `this process retires and starts no call to ${functionName}; its next start takes it from the log`,
    });
  }
  inFlightCalls += 1;
  workBegan();
  noteIdleChange();
}

export function release(): void {
  inFlightCalls -= 1;
  if (inFlightCalls < 0) inFlightCalls = 0;
  wakeDrainWhenEmpty();
  noteIdleChange();
}

/**
 * Holds the drain for work that is neither an incoming function nor a wait: a
 * request the gateway is answering (a document read, a call
 * proxied through it). A process that exits with such
 * a request in flight hands its caller a dead socket, and a fetch that
 * died without an answer is terminal for the caller's attempt.
 */
export function holdDrain(): () => void {
  drainHolds += 1;
  noteIdleChange();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    drainHolds -= 1;
    if (drainHolds < 0) drainHolds = 0;
    wakeDrainWhenEmpty();
    // The last hold let go is a change of the books like any other:
    // whoever waits for the process to hold nothing hears it.
    noteIdleChange();
  };
}

/**
 * Holds one in-flight call for the drain, outside admission's refusals
 * and waiting: the caller already owns the work (a program's call
 * is out of its mailbox before its body starts), but a draining
 * process must still wait for it to finish and to record.
 */
export function holdInFlight(): () => void {
  inFlightCalls += 1;
  workBegan();
  noteIdleChange();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    release();
  };
}

/** What a drain may be told beyond the runtime's own rules. */
interface DrainOptions {
  /** How the process leaves; the drain test hands its own. */
  exit?: (code: number) => void;
  /** The closers' budget. */
  closeMs?: number;
  /** The code a signal's drain leaves with: zero where every call
   * finishes, a worker's own where the drain cuts its run. */
  signalCode?: number;
  /** Whether the process still holds a request on its way in: one it
   * is receiving, or one it acknowledged and has not started yet. The
   * drain waits for these as for a call in flight. */
  arriving?: () => boolean;
}

export type Closer = () => void | Promise<void>;

// One budget for the copy. A failed release must not skip later releases.
// At the deadline the host takes over. Do not start work after it.
export async function closeInOrder(steps: readonly Closer[], budget = CLOSE_MS): Promise<void> {
  let expired = false;
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      expired = true;
      resolve();
    }, budget);
    timer.unref();
  });
  const closing = async (): Promise<void> => {
    for (const close of steps) {
      if (expired) break;
      try {
        await close();
      } catch {
        continue;
      }
    }
  };
  try {
    await Promise.race([closing(), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** Installs the SIGTERM and SIGINT drain: no new calls (the intake
 * stopped), every call in flight finishes and records, the closers run
 * (the trace sinks, the store connection), then the process exits
 * with the code given (zero for a drain; a finished worker's run hands
 * its own; a signal's drain, the code it was installed with). The
 * returned function is the drain itself, for a run that ends its
 * process. */
export function installGracefulShutdown(
  stopIntake: () => void,
  closers: readonly Closer[],
  options: DrainOptions = {},
): (code?: number) => void {
  const exit =
    options.exit ??
    ((code: number): void => {
      process.exit(code);
    });
  const closeMs = options.closeMs ?? CLOSE_MS;
  const signalCode = options.signalCode ?? 0;
  const shutdown = (code = 0): void => {
    if (draining) return;
    draining = true;
    // A worker's run is the one call the drain ends: it keeps its
    // own time and resumes from its journal when its version's
    // process comes back. Every other call runs to its end; the
    // host job's grace ends one that never does.
    abortCalls();
    stopIntake();
    const quiet = (): boolean =>
      inFlightCalls === 0 && drainHolds === 0 && options.arriving?.() !== true;
    const settled = new Promise<void>((done) => {
      let over = false;
      let unlisten: () => void = () => undefined;
      const look = (): void => {
        if (over) return;
        if (!quiet()) {
          drainWaiters.push(look);
          return;
        }
        over = true;
        unlisten();
        done();
      };
      // A request on its way in ends with no call ending, so the
      // drain also looks whenever the process's books change.
      unlisten = onIdleChange(() => {
        if (!over && quiet()) look();
      });
      look();
    });
    void settled
      .then(() => closeInOrder(closers, closeMs))
      .finally(() => {
        exit(code);
      });
  };
  process.once('SIGTERM', () => {
    shutdown(signalCode);
  });
  process.once('SIGINT', () => {
    shutdown(signalCode);
  });
  return shutdown;
}
