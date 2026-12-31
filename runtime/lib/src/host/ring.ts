// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { setTimeout as pause } from 'node:timers/promises';
import { wallElapsedMs } from '../kernel/clock.js';
import { SEAM, type ReadsOf, type SendsOf } from '../kernel/seam.js';
import type { callNamed } from '../language/core.js';
import type { MachineFacts } from './place.js';
import { say } from './waiting.js';

const RING_PAUSE_MS = 5000;

/** Rings the host job's `serve` for the life of the host: one call with the
 * host named, awaited for as long as it runs; rung again five seconds
 * after it ends for any reason but the host's own end, `stopped` (the
 * host's stop word obeyed) or `upgraded` (the host ends for its unit to
 * start it again under the highest release installed), on which this
 * process exits. The call rides the plane like any call. */
export async function ringServe(call: typeof callNamed, machine: MachineFacts): Promise<void> {
  const started = wallElapsedMs();
  const { agentId, function: functionName } = SEAM.host.serve;
  const sends: SendsOf<typeof SEAM.host.serve> = {};
  for (;;) {
    let ended: string;
    try {
      const answer = (await call(agentId, functionName, sends, { host: machine.id })) as {
        result?: Partial<ReadsOf<typeof SEAM.host.serve>> | null;
      };
      ended = typeof answer.result?.ended === 'string' ? answer.result.ended : 'answered';
    } catch (error) {
      ended = `failed: ${error instanceof Error ? error.message : String(error)}`;
    }
    // The first ring may beat the host job's own heartbeat, or the entry of
    // the host job the bring-up lands on a fresh plane: a call that
    // fails in the first minute is rung again at once, without a word.
    if (ended.startsWith('failed: ') && wallElapsedMs() - started < 60_000) {
      await pause(1_000);
      continue;
    }
    say(`the host job's serve ended: ${ended}`);
    if (ended === 'stopped' || ended === 'upgraded') {
      // A moment for the last traces to leave, then the exit the unit
      // reads: the host's stop, or its restart under the highest release.
      await pause(1_000);
      process.exit(0);
    }
    await pause(RING_PAUSE_MS);
  }
}
