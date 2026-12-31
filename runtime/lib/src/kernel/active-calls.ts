// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Count active calls that have no journal entry, including linked calls and outgoing calls a
// job is waiting for. Attribute each call to the agent whose code made it, just as the totals
// do. workload.ts counts the remaining calls from journal state.

const incoming = new Map<string, number>();
const outgoing = new Map<string, number>();

/** Increment the count and return a function that decrements it at most once. */
function hold(counts: Map<string, number>, agentId: string): () => void {
  counts.set(agentId, (counts.get(agentId) ?? 0) + 1);
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    const left = (counts.get(agentId) ?? 1) - 1;
    if (left > 0) counts.set(agentId, left);
    else counts.delete(agentId);
  };
}

/** Track an outgoing call while an agent without a journal waits for it. */
export function holdCallOut(agentId: string): () => void {
  return hold(outgoing, agentId);
}

/**
 * A linked call counts as outgoing for the caller and incoming for the module. Release both
 * counts when it finishes.
 */
export function holdLinkedCall(moduleId: string, callerId: string): () => void {
  const into = hold(incoming, moduleId);
  const outOf = hold(outgoing, callerId);
  return () => {
    into();
    outOf();
  };
}

/** Current in-memory call counts by agent. */
export function heldCalls(): {
  incoming: ReadonlyMap<string, number>;
  outgoing: ReadonlyMap<string, number>;
} {
  return { incoming, outgoing };
}
