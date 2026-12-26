// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// What a copy holds: the one count its leave rests on. A copy leaves
// only when nobody waits for anything it has, so every way a copy can
// still owe somebody something is counted here, from the books the
// kernel keeps already:
//
// - a post of a call it is receiving or taking, from its first byte
//   (the call server's count);
// - a request it took, until its body has run to its end (the logs'
//   acked and unanswered, the takes on their way, a service's queue,
//   the calls in flight and the holds on the drain);
// - an answer its caller has not confirmed, and a request nobody waits
//   for whose sender has not confirmed that it was taken (the logs);
// - a request it sent that nobody acknowledged (the logs);
// - a connection the world holds open on its fixed port (the
//   listeners);
// - a snapshot of it being taken or restored (the pause).
//
// A command one of its calls started is held with that call: the call
// is in flight until its body ends. A command a finished call left
// running, and a tool's server the copy keeps between calls, are held
// by nothing and end with the copy.
import { admissionState } from './admission.js';
import { arrivingCalls } from './call-server.js';
import { onIdleChange } from './idle-signal.js';
import { fixedPortConnections } from './listeners.js';
import { snapshotUnderWay } from './pause.js';
import type { ServedUnit } from './units.js';

/** What a copy holds, by kind. */
export interface Holding {
  /** The posts of a call it is receiving or taking. */
  arriving: number;
  /** The requests it took and has not run to their end. */
  taken: number;
  /** The answers and the takings its callers have not confirmed. */
  unconfirmed: number;
  /** The requests it sent that nobody acknowledged. */
  sent: number;
  /** The connections open on its fixed port. */
  connections: number;
  /** Whether a snapshot of it is being taken or restored. */
  snapshot: boolean;
}

/** What the copy holds now, read off the kernel's own books. */
export function holdingOf(unit: ServedUnit): Holding {
  const { inFlight, holds } = admissionState();
  let logged = 0;
  let unconfirmed = 0;
  let sent = 0;
  for (const journal of unit.openJournals()) {
    const held = journal.holding();
    logged += held.taken;
    unconfirmed += held.unconfirmed;
    sent += held.sent;
    // A worker's own run that was cut stands in the log taken and
    // never answered: nobody called it and nobody waits for it, so it
    // is no request the copy holds.
    const run = unit.runRequest;
    if (
      run !== undefined &&
      !unit.bodies.has(run) &&
      journal.takenOf(run) !== undefined &&
      journal.takenOf(run)?.response === undefined
    )
      logged -= 1;
  }
  // A request is counted where it stands: a take on its way, a call a
  // service queued, a request a log acked and has not answered, a body
  // in flight, a body that answered and has not let its hold go. One
  // request can stand in two of these at once, and the count is only
  // ever read against zero, so the largest reading of each side is
  // taken and nothing is subtracted.
  const waiting = unit.starting.size + (unit.program?.queuedCalls() ?? 0);
  // A service's program holds the drain for the life of its loop: that
  // hold is the loop's own and stands for no request.
  const requestHolds = Math.max(0, holds - (unit.program?.loopHolds() ?? 0));
  const taken = Math.max(logged + waiting, inFlight + waiting, requestHolds);
  return {
    arriving: arrivingCalls(),
    taken,
    unconfirmed,
    sent,
    connections: fixedPortConnections(),
    snapshot: snapshotUnderWay(),
  };
}

/** Whether what a copy holds is nothing. */
function nothingIn(held: Holding): boolean {
  return (
    held.arriving === 0 &&
    held.taken === 0 &&
    held.unconfirmed === 0 &&
    held.sent === 0 &&
    held.connections === 0 &&
    !held.snapshot
  );
}

/** Whether the copy holds nothing: nobody waits for anything it has. */
export function holdsNothing(unit: ServedUnit): boolean {
  return nothingIn(holdingOf(unit));
}

/** THE COPY'S REST: whether it holds nothing now, and the how-manieth
 * time that is. The count goes up each time the copy comes to hold
 * nothing, so whoever counts how long a copy has rested knows that the
 * rest it counts is still the same one, and starts again when a call
 * came and went between two of its looks. */
const rest: { resting: boolean; rests: number; holding?: Holding } = { resting: false, rests: 0 };

/** Follows the copy's rest from now on, at every change of its books;
 * answers what ends the following. */
export function trackRest(unit: ServedUnit): () => void {
  const look = (): void => {
    const held = holdingOf(unit);
    const nothing = nothingIn(held);
    if (nothing && !rest.resting) rest.rests += 1;
    rest.resting = nothing;
    if (nothing) delete rest.holding;
    else rest.holding = held;
  };
  look();
  return onIdleChange(look);
}

/** The copy's rest as its report says it, with what it holds, by kind,
 * while it holds something: whoever reads why a closed copy has not
 * left reads it here. */
export function restNow(): { holdsNothing: boolean; rests: number; holding?: Holding } {
  return {
    holdsNothing: rest.resting,
    rests: rest.rests,
    ...(rest.holding === undefined ? {} : { holding: rest.holding }),
  };
}
