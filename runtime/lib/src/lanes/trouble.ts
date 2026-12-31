// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { CernantoError } from '../language/errors.js';

// What an http answer says of trouble that may pass, read the same way
// by the two lanes: which statuses are asked again, and the wait a
// server asked for. What each lane does with them stays that lane's:
// the words of its failure, and whether its ladder keeps the wait.

/** Whether a status is trouble that may pass: a timeout, a request
 * come too early, too many requests, or a failure of the server's own.
 * The request is asked again, where any other refusal will not change
 * on a retry. */
export function statusMayPass(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

/** The wait a server asked for before the next request, in
 * milliseconds: its `retry-after`, where it gives seconds above zero. */
export function retryAfterMsOf(response: Response): number | undefined {
  const header = response.headers.get('retry-after');
  if (header === null) return undefined;
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : undefined;
}

/** Only the transport can say an operation was not dispatched or was
 * explicitly declined. A retryable error alone says neither. */
export class DeclinedAttempt extends CernantoError {
  constructor(message: string, retryAfterMs?: number) {
    super({ kind: 'retryable', message, ...(retryAfterMs === undefined ? {} : { retryAfterMs }) });
  }
}

export function declined(status: number, delay: number | undefined): boolean {
  return (
    status === 408 || status === 425 || status === 429 || (status === 503 && delay !== undefined)
  );
}

/** A connect failure precedes delivery. A timeout waiting for an
 * answer, a reset and a truncated response leave the outcome open. */
export function neverConnected(error: unknown): boolean {
  if (error instanceof AggregateError)
    return error.errors.length > 0 && error.errors.every(neverConnected);
  if (!(error instanceof Error)) return false;
  const code = (error as NodeJS.ErrnoException).code;
  return (
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'ENETUNREACH' ||
    code === 'EHOSTUNREACH' ||
    code === 'UND_ERR_CONNECT_TIMEOUT' ||
    (error instanceof TypeError && error.cause instanceof Error && neverConnected(error.cause))
  );
}

// A redirected write stays inside its original attempt and deadline. Once
// a provider replies with a redirect, even a refused connection at the
// next address cannot authorize the caller to resubmit the original write.
export async function fetchWrite(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
): Promise<{ response: Response; followed: boolean }> {
  let request: RequestInit = { ...init, redirect: 'manual' };
  let response = await fetchFn(url, request);
  if (![303, 307, 308].includes(response.status)) return { response, followed: false };

  const visited = new Set<string>();
  try {
    let current = new URL(url);
    current.hash = '';
    while ([303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel();
      visited.add(String(request.method) + ' ' + current.href);
      if (!location || visited.size > 10) throw redirectFailure();
      const next = new URL(location, current);
      next.hash = '';
      if (
        !['http:', 'https:'].includes(next.protocol) ||
        next.username ||
        next.password ||
        (current.protocol === 'https:' && next.protocol !== 'https:')
      )
        throw redirectFailure();
      const headers = new Headers(request.headers);
      request = { ...request, headers };
      if (response.status === 303) {
        request.method = 'GET';
        delete request.body;
        for (const name of [
          'content-type',
          'content-encoding',
          'content-language',
          'content-location',
          'content-length',
          'transfer-encoding',
        ])
          headers.delete(name);
      }
      // Custom API keys and MCP session identifiers can be carried in
      // arbitrary headers. Only pass representation headers to a new origin.
      if (next.origin !== current.origin) {
        for (const name of [...headers.keys()]) {
          if (name !== 'content-type' && name !== 'accept') headers.delete(name);
        }
      }
      if (visited.has(String(request.method) + ' ' + next.href)) throw redirectFailure();
      current = next;
      response = await fetchFn(current.href, request);
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw redirectFailure();
    }
    return { response, followed: true };
  } catch {
    // Do not expose locations, auth challenges or transport errors to
    // the retry logic for the original operation.
    throw redirectFailure();
  }
}

export function redirectFailure(): CernantoError {
  return new CernantoError({
    kind: 'retryable',
    message: 'the provider did not confirm the redirected operation',
  });
}
