// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { setTimeout as pause } from 'node:timers/promises';
import { isCernantoError } from '../language/errors.js';
import { wallElapsedMs } from '../kernel/clock.js';

export const PLANE_PATIENCE_MS = 600_000;
const ASK_PATIENCE_MS = 20_000;
const ASK_PAUSE_MS = 2_000;
export const MATERIALIZE_PATIENCE_MS = 10 * 60_000;

export function say(line: string): void {
  process.stderr.write(`cernanto-agent: ${line}\n`);
}

/** Asks the plane again while it does not answer: a server that
 * reboots has no store until its disk is up, and a copy that crashed on
 * that moment (the host job's bring-up set above all, whose controller
 * nobody starts again) would leave the plane with nobody to act for it.
 * Says once that it waits; gives up after the patience, in words. */
export async function askingAgain<T>(what: string, ms: number, ask: () => Promise<T>): Promise<T> {
  const deadline = wallElapsedMs() + ms;
  let said = false;
  for (;;) {
    try {
      return await within(what, ASK_PATIENCE_MS, ask());
    } catch (error) {
      // A store that answered with a terminal refusal (including an
      // incompatible format) cannot be made ready by another attempt.
      if (isCernantoError(error) && error.kind === 'terminal') throw error;
      const text = error instanceof Error ? error.message : String(error);
      if (wallElapsedMs() > deadline)
        throw new Error(
          `${what} did not answer within ${String(Math.round(ms / 1000))} s: ${text}`,
        );
      if (!said) {
        say(`waiting for ${what}: ${text}`);
        said = true;
      }
      await pause(ASK_PAUSE_MS);
    }
  }
}

/** Waits for a promise within a patience, in words. */
export async function within<T>(what: string, ms: number, pending: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      pending,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${what} did not answer within ${String(Math.round(ms / 1000))} s`));
        }, ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
