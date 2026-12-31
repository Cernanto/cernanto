// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import type { ServedUnit } from './units.js';
import type { Journal } from './journal.js';
import type { Outcome } from './log.js';
import { closedFor, isDraining } from './admission.js';
import { wallNowMs } from './clock.js';
import { sayEntry } from './copy-entry.js';
import { RECORDING_SHAPE, RUN_CUT_EXIT } from './facts.js';
import { noteIdleChange } from './idle-signal.js';
import { sleepMs } from './lifetime.js';
import { meetTaken } from './serve.js';
import { workerRunId, isWorkerRun } from './status.js';
import { kernelSay } from '../traces/observe.js';

// Only the worker owns a top-level run. The controller assigns its number.
// A restored copy must resume that run or return its recorded exit code.
export class WorkerRun {
  request?: string;
  readonly cutExit = RUN_CUT_EXIT;
  private ended = false;
  private exit?: (code: number) => void;

  interrupted(request: string): boolean {
    if (!isWorkerRun(request)) return false;
    this.request = request;
    if (closedFor() === undefined) return false;
    noteIdleChange();
    return true;
  }

  finish(request: string, outcome: Outcome): void {
    if (this.request !== request || this.ended) return;
    this.ended = true;
    const code = 'error' in outcome ? 1 : 0;
    sayEntry({ exitCode: code });
    this.exit?.(code);
  }

  start(
    unit: ServedUnit,
    journal: Journal,
    version: string,
    number: number | undefined,
    exit: (code: number) => void,
  ): void {
    this.exit = exit;
    if (number === undefined || closedFor() !== undefined) return;
    const request = workerRunId(unit.agentId, version, number);
    this.request = request;
    void untilServed(`the run of ${unit.agentId}`, async () => {
      const taken = journal.takenOf(request);
      if (taken?.response) {
        this.finish(request, taken.response.outcome);
        return;
      }
      if (taken || unit.bodies.has(request) || closedFor() !== undefined) return;
      const written = await journal.take({
        request,
        function: 'run',
        args: {},
        shape: RECORDING_SHAPE,
        at: wallNowMs(),
      });
      if (!written) return;
      const live = journal.takenOf(request);
      if (live) meetTaken(unit, journal, live);
    });
  }
}

/** Runs a boot-time ask until it settles: a store away at boot only
 * delays it, and a draining process lets it go. */
async function untilServed(what: string, ask: () => Promise<void>): Promise<void> {
  for (let attempt = 1; !isDraining(); attempt += 1) {
    try {
      await ask();
      return;
    } catch (error) {
      kernelSay(
        `${what}: ${error instanceof Error ? error.message : String(error)}; asking again\n`,
      );
    }
    await sleepMs(Math.min(1000 * 2 ** (attempt - 1), 30_000));
  }
}
