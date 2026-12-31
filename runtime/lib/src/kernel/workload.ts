// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The copy's workload, as it answers for itself on its call server's
// `/workload` road: the calls it holds now, counted from memory at the
// moment of the ask, each under the agent whose code holds it, as the
// totals count a call: the copy's own agent, and each module linked
// into it.
//
// A call in of the copy's agent is a request taken in the copy's own
// log and not answered there, and a request waiting in a service's mailbox for its
// program to take it. A call in of a module is a linked call into it in
// flight. A call out is a request sent from a body of those logs that
// somebody waits for and that is not answered, a call a body without a
// journal (a job's) waits on, and a linked call in flight, each the
// call of the agent whose code made it, the copy's own or a linked
// module's.
//
// Left out, as the totals leave them: a run the plane itself started
// for the life of its process (a worker's, the host job's `serve`),
// and a call nobody waits for.

import { admissionState } from './admission.js';
import { holdingOf, restNow } from './holds.js';
import { journalBytesSinceMark } from './journal.js';
import type { LoadMeter } from './load.js';
import { isWorkerRun } from './status.js';
import { agentOfWholeId } from '../language/naming.js';

import { heldCalls } from './active-calls.js';
import type { RequestSent, RequestAck } from './log.js';
import { HOST_AGENT } from './seam.js';
import type { ServedUnit } from './units.js';

/** The calls an agent holds now. */
interface ActiveCalls {
  /** The calls made of it that it has not answered. */
  incomingActive: number;
  /** The calls it made and still waits on. */
  outgoingActive: number;
}

/** What a copy answers of itself, grouped by subject, so a later group
 * breaks no reader of today's. */
export interface Workload {
  /** The calls of the copy's own agent. */
  calls: ActiveCalls;
  /** The calls of each module linked into the copy that holds one now,
   * by the module's id as its namespace writes it, which is the copy's
   * own or the platform's, so no two modules of a copy share one; a
   * module it does not name holds none here. */
  modules: Record<string, ActiveCalls>;
}

/** The function `cernanto-agent` rings on the host job for the life of the
 * host. */
const HOST_RUN = 'serve';

/** Whether a request is a run the plane itself started, which lasts as
 * long as its process and is no call anybody made of the agent: a
 * worker's own run, and on the host job its
 * `serve`. */
function isOwnRun(ack: RequestAck, hostJob: boolean): boolean {
  return isWorkerRun(ack.request) || (hostJob && ack.function === HOST_RUN);
}

export function incomingActiveOf(incoming: RequestAck[], hostJob = false): number {
  let active = 0;
  for (const ack of incoming) if (!isOwnRun(ack, hostJob)) active++;
  return active;
}

export function outgoingActiveOf(outgoing: RequestSent[], own: string): Map<string, number> {
  const active = new Map<string, number>();
  for (const sent of outgoing) {
    const agentId = sent.caller?.agentId ?? own;
    active.set(agentId, (active.get(agentId) ?? 0) + 1);
  }
  return active;
}

/** The workload of a served agent's process, now. */
export function workloadOf(unit: ServedUnit): Workload {
  const own = unit.agentId;
  const hostJob = own === HOST_AGENT;
  const incoming = new Map<string, number>();
  const outgoing = new Map<string, number>();
  const add = (counts: Map<string, number>, agentId: string, more: number): void => {
    if (more !== 0) counts.set(agentId, (counts.get(agentId) ?? 0) + more);
  };
  add(incoming, own, unit.program?.queuedCalls() ?? 0);
  const journal = unit.journal;
  if (journal !== undefined) {
    const calls = journal.activeCalls();
    add(incoming, own, incomingActiveOf(calls.incoming, hostJob));
    for (const [agentId, count] of outgoingActiveOf(calls.outgoing, own))
      add(outgoing, agentId, count);
  }
  const held = heldCalls();
  for (const [agentId, count] of held.incoming) add(incoming, agentId, count);
  for (const [agentId, count] of held.outgoing) add(outgoing, agentId, count);
  const callsOf = (agentId: string): ActiveCalls => ({
    incomingActive: incoming.get(agentId) ?? 0,
    outgoingActive: outgoing.get(agentId) ?? 0,
  });
  const modules: Record<string, ActiveCalls> = {};
  for (const agentId of new Set([...incoming.keys(), ...outgoing.keys()]))
    if (agentId !== own) modules[agentOfWholeId(agentId).agentId] = callsOf(agentId);
  return { calls: callsOf(own), modules };
}

// The host needs process counters only. Unlike a listing, a poll must
// take constant time even when the copy has a long journal.
export function processReport(unit: ServedUnit, load: LoadMeter) {
  const cpu = process.cpuUsage();
  const { holdsNothing, rests } = restNow();
  return {
    cpuMs: Math.round((cpu.user + cpu.system) / 1000),
    cpuMillicores: load.cpuMillicores,
    rssMi: Math.round(process.memoryUsage.rss() / (1024 * 1024)),
    inFlight: admissionState().inFlight,
    calls: holdingOf(unit).taken,
    holdsNothing,
    rests,
    journalSince: unit.journal?.sinceMark() ?? 0,
    journalBytesSince: journalBytesSinceMark(),
    load: load.report(),
  };
}
