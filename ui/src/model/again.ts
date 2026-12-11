// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// HOW LONG A STREAM THAT ENDED BY ITSELF WAITS before it is asked for
// again: a second, then two, then four, to half a minute at the most.
// A stream that opened starts from a second again.

/** The first wait. */
export const FIRST_WAIT_MS = 1000;
/** The longest wait before a stream is asked for again. */
export const LONGEST_WAIT_MS = 30_000;

/**
 * The wait before a stream is asked for again.
 *
 * @param waited - The wait before the last asking; 0 when the stream was open since.
 * @returns The wait before the next one.
 */
export function nextWait(waited: number): number {
  return Math.min(waited <= 0 ? FIRST_WAIT_MS : waited * 2, LONGEST_WAIT_MS);
}

/**
 * HOW LONG A STREAM MAY SAY NOTHING. The plane writes a ping into
 * every stream it holds open, one every fifteen seconds, so a stream
 * that said nothing for three of them is a connection that is gone
 * with no word: a machine that slept, a network that changed.
 */
export const SILENCE_MS = 45_000;

/**
 * HOW LONG THE PLANE MAY TAKE TO OPEN A STREAM IT KEEPS OPEN. The plane
 * opens such a stream within a few seconds of the asking; a connection
 * that has answered nothing by then is one that will not, and is ended
 * as a stream that broke is, so that it is asked for again and nothing
 * that waits for its opening waits for good. Once it opened, the
 * silence between its pings is what tells that it is gone.
 */
export const OPENING_MS = 10_000;
