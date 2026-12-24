// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The copy's own leave. A copy is open or closed, as its record says:
// a caller that looks for a copy passes a closed one by, and nothing
// else changes for it. It runs on and takes whatever still reaches it.
// A CLOSED COPY LEAVES BY ITSELF, at the first moment it holds nothing
// (`holds.ts`), in three acts:
//
// 1. it stops taking: a post that comes from now on is answered "ask
//    again", and nothing of it is recorded;
// 2. it writes on its record that it has left, by a write that lands
//    only while the record says closed and is still this process's own;
// 3. once the write has landed, it exits.
//
// The check that it holds nothing and the first act are one turn of the
// process, so no request comes between them. If the record says the
// copy was opened again in the meantime, the write does not land, the
// first act is called off and the copy takes calls as before. If the
// store cannot be reached, it asks again, and goes on answering "ask
// again". A COPY NEVER LEAVES ON WHAT IT WAS TOLD: the gate it is told
// only makes it look, and what it does rests on its record.
//
// WHAT A KIND DOES OF ITS OWN WHEN ITS COPY IS CLOSED. A worker's run is
// cut, as the plane stops a worker with its version. A copy closed for
// a newer version stops listening on its fixed port, which the copy in
// its place then takes, and a service's calls that wait on its memory
// are answered that the version is replaced. A copy closed to park
// writes at its leave that it is parked, and its record stays. A COPY
// THAT IS CLOSED ALREADY IS TOLD A NEW REASON LIKE A FIRST ONE: one
// closed to park and then for a newer version does what a copy closed
// for a version does. THE COPY SAYS THE REASON IT KNOWS on its record,
// and says it only once what the reason asks of it is done: a worker
// whose run was cut says so when the run has ended, so the copy that
// takes its place starts no run beside one that still unwinds.
import { isDraining, setClosedFor, setLeaving } from './admission.js';
import { ownEntryKey, sayEntry, sayLeft } from './copy-entry.js';
import type { LeftWrite } from './copy-entry.js';
import { copyRecordAt } from './copy-record.js';
import type { CopyRead } from './copy-record.js';
import { installGate, takeGate } from './fence.js';
import { holdsNothing } from './holds.js';
import { abortCalls } from './lifetime.js';
import { stopListeningOnFixedPorts } from './listeners.js';
import { CLOSED_FOR } from './seam.js';
import { onIdleChange } from './idle-signal.js';
import type { ServedUnit } from './units.js';
import { kernelSay } from '../traces/observe.js';

/** How long the copy waits before it asks a store again that could not
 * be reached for the second act. */
const ASK_AGAIN_MS = 1000;

/** Whether this copy knows itself closed: told so, or read so on its
 * record at its start. */
let closed = false;
/** Why, as it was told: its record's `closed`, which its host job
 * tells it and which it says back on its record as the gate it knows. */
let closedWhy: string | undefined;

/** Whether this copy knows itself closed. */
export function knowsItselfClosed(): boolean {
  return closed;
}

/** Installs the copy's leave on a served unit: the gate it is told is
 * kept, and whenever the books change while it is closed, it looks
 * whether it holds nothing and leaves if so. `exit` is the process's
 * own end once the copy has left, with the words for why. Answers what
 * uninstalls it. */
export function installLeave(unit: ServedUnit, exit: (why: string) => void): () => void {
  const life = { ended: false };
  /** Whether the leave was uninstalled, read anew at each look. */
  const over = (): boolean => life.ended;
  let acting = false;
  const act = async (): Promise<void> => {
    for (;;) {
      let came: LeftWrite;
      try {
        came = await sayLeft();
      } catch (error) {
        if (over()) return;
        kernelSay(
          `the copy could not write that it has left: ${error instanceof Error ? error.message : String(error)}; asking again\n`,
        );
        await new Promise<void>((done) => {
          setTimeout(done, ASK_AGAIN_MS).unref();
        });
        if (over()) return;
        continue;
      }
      if (came === 'open') {
        // Opened again in the meantime: the opening landed first, so
        // the copy never left, and it takes calls as before.
        closed = false;
        closedWhy = undefined;
        sayEntry({ gate: 'open' });
        acting = false;
        setLeaving(false);
        kernelSay('the copy was opened again as it was leaving; it takes calls as before\n');
        return;
      }
      exit(
        came === 'left'
          ? 'left: the copy was closed and holds nothing'
          : came === 'parked'
            ? 'parked: the copy was closed to park and holds nothing'
            : "left: the copy's record is no longer its own",
      );
      return;
    }
  };
  const consider = (): void => {
    if (over() || acting || !closed || isDraining()) return;
    if (!holdsNothing(unit)) return;
    // The check and the first act are this one turn: from here on a
    // post is answered "ask again" and nothing is taken.
    acting = true;
    setLeaving(true);
    void act();
  };
  /** What ends the wait for a cut run's end, while one is waited for. */
  let endWait: (() => void) | undefined;
  const endGate = installGate((isClosed, why) => {
    const reason = isClosed ? why : undefined;
    // A first closing, or a new reason for a copy closed already.
    const anew = isClosed && (!closed || reason !== closedWhy);
    if (closed !== isClosed || anew)
      kernelSay(`the gate is ${isClosed ? 'closed' : 'open'}: ${why}\n`);
    closed = isClosed;
    closedWhy = reason;
    setClosedFor(isClosed ? why : undefined);
    if (anew) ownRuleWhenClosed(unit, why);
    endWait?.();
    endWait = undefined;
    const say = (): void => {
      sayEntry({ gate: closed ? (closedWhy ?? 'closed') : 'open' });
    };
    // A worker's run was cut: the copy says that it knows only once the
    // run has ended, since the plane starts the copy in its place on
    // that word.
    if (isClosed && unit.definition.kind === 'worker' && unit.bodies.size > 0) {
      const ended = onIdleChange(() => {
        if (unit.bodies.size > 0) return;
        ended();
        endWait = undefined;
        say();
      });
      endWait = ended;
    } else say();
    consider();
  });
  const endListening = onIdleChange(consider);
  return () => {
    life.ended = true;
    endWait?.();
    endGate();
    endListening();
  };
}

/** What a kind does of its own in the moment its copy is closed, before
 * the copy says on its record that it knows: by then the fixed port is
 * free, the worker's run is cut and the service's waits are being
 * answered, so the plane may start the copy that serves in its place. */
function ownRuleWhenClosed(unit: ServedUnit, why: string): void {
  if (unit.definition.kind === 'worker') abortCalls();
  if (why !== CLOSED_FOR.version) return;
  stopListeningOnFixedPorts();
  void unit.program?.answerWaitingReplaced().catch(() => undefined);
}

/** Reads the copy's own record once, before it serves, and takes the
 * gate it says: a copy that is started again, or restored, comes back
 * closed when its record says so, whatever it remembers. A record that
 * cannot be read this moment decides nothing: the copy is told again. */
export async function readGateAtBoot(): Promise<CopyRead | undefined> {
  const key = ownEntryKey();
  if (key === undefined) return undefined;
  let record;
  try {
    record = await copyRecordAt(key);
  } catch {
    return undefined;
  }
  if (record === undefined) return undefined;
  takeGate(record.closed !== undefined, record.closed ?? 'the record says open');
  return record;
}
