// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// HTTP status and body travel as structured fields of a recorded
// failure. The caller and the gateway see the original message.

/** What a thrown error declares: an integer status in the http range
 * and, when the error carries one, a body. */
interface DeclaredAnswer {
  status: number;
  body?: unknown;
}

/** The declared answer a thrown value carries, when it carries one:
 * an object (an Error or not) with an integer `status` from 100 to
 * 599; `body` is taken as it is when present. */
export function declaredAnswerOf(error: unknown): DeclaredAnswer | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const status = (error as { status?: unknown }).status;
  if (typeof status !== 'number' || !Number.isInteger(status) || status < 100 || status > 599) {
    return undefined;
  }
  const body = (error as { body?: unknown }).body;
  return body === undefined ? { status } : { status, body };
}
