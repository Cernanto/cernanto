// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Double the delay after a failed connection, starting at one second and capping it at 30
// seconds. A successful connection resets the delay.

/** The first wait. */
export const FIRST_WAIT_MS = 1000;
/** Maximum delay between reconnect attempts. */
export const LONGEST_WAIT_MS = 30_000;

/**
 * Calculate the next reconnect delay.
 * @param waited - Previous delay in milliseconds. Pass 0 after a successful connection.
 * @returns Delay in milliseconds before reconnecting.
 */
export function nextWait(waited: number): number {
  return Math.min(waited <= 0 ? FIRST_WAIT_MS : waited * 2, LONGEST_WAIT_MS);
}

/**
 * The plane sends a ping every 15 seconds. After three missed pings, reconnect even if the
 * browser hasn't reported a disconnect, as can happen after sleep or a network change.
 */
export const SILENCE_MS = 45_000;

/**
 * Limit the initial wait for a stream to open. If the plane doesn't respond, reconnect. Once
 * the stream opens, use the time since the last ping to detect a stall.
 */
export const OPENING_MS = 10_000;
