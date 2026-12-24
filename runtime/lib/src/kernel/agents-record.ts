// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The agents record, read: one agent's entry and its contract's text,
// off the names, the agent's part and its contract, for the two places
// of the runtime that read a deployed agent's facts. The controller
// keeps the record in parts, and the seam says their keys and their
// shapes.

import { CernantoError } from '../language/errors.js';
import { AGENTS_RECORD, agentContractKey, agentPartKey } from './seam.js';
import type { AgentContract, AgentEntry, AgentNames, AgentPart } from './seam.js';

/** The reads of the plane's records this file makes: a record by its
 * key. */
interface RecordsRead {
  read(key: string): Promise<{ value: string | null }>;
}

/** How many times an agent is read again from the names when its part
 * or its contract was replaced under the read. */
const ROUNDS = 3;

/** A deployed agent as the agents record keeps it: its entry, and its
 * contract's text when it was asked for and the entry has one. */
export interface DeployedAgent {
  entry: AgentEntry;
  contract?: string;
}

/** An agent as the agents record keeps it, or nothing when the record
 * names no entry of it: the agent's line in the names, then the part
 * the line names, and the contract it names when the text is asked
 * for. The part and the contract are the ones one text of the names
 * names, so they are of one moment. One gone under the read was
 * replaced by a change that landed meanwhile, and the agent is read
 * again from the names. NOTHING IS ANSWERED FOR AN AGENT THAT COULD NOT
 * BE READ: nothing means that the record names no entry of the agent,
 * and nothing else. A read the store failed fails as the store did,
 * and an agent whose part was replaced under every one of the reads
 * fails as a read to be made again: whoever asked would otherwise take
 * a deployed agent for one that is not there. */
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
    message: `the agents record's part of ${agentId} was replaced under ${String(ROUNDS)} reads in a row; read it again`,
  });
}

/** The entry of an agent, or nothing when the record names none. */
export async function entryOfAgent(
  records: RecordsRead,
  agentId: string,
): Promise<AgentEntry | undefined> {
  return (await deployedAgent(records, agentId))?.entry;
}
