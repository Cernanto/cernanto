// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Both runtime readers use this lookup for a deployed agent's entry and optional contract. The
// controller splits the agents record into parts. The key and record definitions live in
// seam.ts.

import { CernantoError } from '../language/errors.js';
import { AGENTS_RECORD, agentContractKey, agentPartKey } from './seam.js';
import type { AgentContract, AgentEntry, AgentNames, AgentPart } from './seam.js';

/** Look up a record by key. */
interface RecordsRead {
  read(key: string): Promise<{ value: string | null }>;
}

/** Retry from the names index if a concurrent deployment replaces the part or contract. */
const ROUNDS = 3;

/** A deployed entry and, if requested and available, its contract text. */
interface DeployedAgent {
  entry: AgentEntry;
  contract?: string;
}

/**
 * Read the entry and contract from the same revision of the names index. If either referenced
 * record disappears during the read, start over. Only a missing index or an absent agent means
 * the agent isn't deployed. Propagate store errors and report repeated replacements as
 * retryable errors so callers never mistake an incomplete read for a missing agent.
 */
export async function deployedAgent(
  records: RecordsRead,
  agentId: string,
  withContract = false,
): Promise<DeployedAgent | undefined> {
  for (let round = 0; round < ROUNDS; round += 1) {
    const names = await records.read(AGENTS_RECORD);
    if (names.value === null) return undefined;
    const line = (JSON.parse(names.value) as AgentNames).agents?.find(
      (one) => one.agentId === agentId,
    );
    if (line === undefined) return undefined;
    const part = await records.read(agentPartKey(agentId, line.part));
    if (part.value === null) continue;
    const entry = (JSON.parse(part.value) as AgentPart).agent;
    if (entry === undefined) return undefined;
    if (!withContract || line.contract === undefined) return { entry };
    const held = await records.read(agentContractKey(agentId, line.contract));
    if (held.value === null) continue;
    const { text } = JSON.parse(held.value) as AgentContract;
    return text === undefined ? { entry } : { entry, contract: text };
  }
  throw new CernantoError({
    kind: 'retryable',
    message: `The entry for ${agentId} changed during ${String(ROUNDS)} consecutive reads. Try again.`,
  });
}

/** Return the agent's entry if the names index lists it. */
export async function entryOfAgent(
  records: RecordsRead,
  agentId: string,
): Promise<AgentEntry | undefined> {
  return (await deployedAgent(records, agentId))?.entry;
}

// A normal version is published in its agent's part before it can serve.
// Bootstrap copies may precede the controller. Missing or replaced parts
// require discovery from the actual assignments for this batch.
export async function portsOfAgents(
  records: RecordsRead,
  wanted: ReadonlySet<string>,
): Promise<Map<string, number[]> | undefined> {
  const names = await records.read(AGENTS_RECORD);
  if (!names.value) return undefined;
  const lines = (JSON.parse(names.value) as AgentNames).agents?.filter((line) =>
    wanted.has(line.agentId),
  );
  if (!lines || lines.length !== wanted.size) return undefined;
  const parts = await Promise.all(
    lines.map((line) => records.read(agentPartKey(line.agentId, line.part))),
  );
  const ports = new Map<string, number[]>();
  for (const [i, line] of lines.entries()) {
    const raw = parts[i]?.value;
    if (!raw) return undefined;
    const { versions } = JSON.parse(raw) as AgentPart;
    if (
      !versions?.length ||
      versions.some(
        (v) => v.agentId !== line.agentId || !Number.isSafeInteger(v.port) || v.port < 1,
      )
    )
      return undefined;
    ports.set(
      line.agentId,
      versions.map((v) => v.port),
    );
  }
  return ports;
}
