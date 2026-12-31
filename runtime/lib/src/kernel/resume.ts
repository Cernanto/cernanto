// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// THE CLEANUP OF THE LOGS NO COPY OWNS ANY MORE. A copy leaves for good
// only when nobody waits for anything it has, and its record is removed
// after it, so a log whose copy has no record holds nothing anybody is
// owed. Nobody reads such a log to answer from it: a copy answers from
// its own log alone. The cleanup retires its rows a day after its last
// one, against the head it read, and leaves one whose records still
// show work unfinished, which a copy that left never leaves behind.

import { wallNowMs } from './clock.js';
import { planeStore } from './connection.js';
import { processFacts } from './facts.js';
import type { Entry } from './log.js';
import {
  DEAD_LOG_RETENTION_MS,
  destinationOfLog,
  entryOf,
  serviceLogsPrefix,
  stateOf,
  unfinishedWork,
} from './log.js';
import { copyKey } from './store.js';
import type { ServedUnit } from './units.js';
import { kernelSay } from '../traces/observe.js';

/** The life this process's agent runs under, whose logs the cleanup
 * reaches: a log of another life is never this one's. */
function ownLifeId(): string {
  const life = processFacts().life;
  if (life === undefined) throw new Error('this process runs under no life yet');
  return life;
}

/** THE CLEANUP, asked once at a copy's boot: every log of this service
 * whose copy has no record and whose last row is older than the
 * retention is retired against the head the sweep read; the head stays.
 * The copy's own log is its to keep. Answers the logs retired. */
export async function sweepDeadLogs(
  unit: Pick<ServedUnit, 'agentId' | 'journal'>,
): Promise<string[]> {
  const handles = await planeStore();
  const logs = handles.logsOf(unit.agentId, ownLifeId());
  const retired: string[] = [];
  const own = unit.journal?.log;
  const now = wallNowMs();
  for (const { log, head } of await logs.list(serviceLogsPrefix(unit.agentId))) {
    if (log === own || head.last === 0) continue;
    const named = destinationOfLog(log);
    if (named === undefined) continue;
    const slot = await handles.records.read(copyKey(Number(named.version), named.copy));
    if (slot.value !== null) continue;
    const tail = await logs.read(log, head.last);
    const last = tail.rows.at(-1);
    if (last === undefined) {
      // Retired already: the head stays with nothing under it.
      continue;
    }
    let at = 0;
    try {
      at = (JSON.parse(last.text) as { at?: number }).at ?? 0;
    } catch {
      at = 0;
    }
    if (now - at < DEAD_LOG_RETENTION_MS) continue;
    // A log with work unfinished (a request taken and not answered, a
    // request sent and not acked) is retired by nobody.
    const entries: Entry[] = [];
    // Observations do not decide unfinished work. Exclude them before
    // the store reads potentially large external provider responses.
    await logs.scan(
      log,
      0,
      (row) => {
        entries.push(entryOf(row));
      },
      (type) => type !== 'observed',
    );
    const state = stateOf(entries);
    if (unfinishedWork(state)) continue;
    if (await logs.retire(log, { launch: head.launch, last: head.last })) retired.push(log);
  }
  if (retired.length > 0)
    kernelSay(
      `${unit.agentId}: ${String(retired.length)} dead logs retired: ${retired.join(', ')}\n`,
      'info',
    );
  return retired;
}
