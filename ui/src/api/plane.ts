// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  DEFAULT_NAMESPACE,
  isPlatformAgent,
  NAMESPACE_FORM,
} from '@cernanto/package-format/browser';

import { createClient, createConfig } from '../gateway/client/index.js';
import type { Client } from '../gateway/client/index.js';
import type { ErrorEnvelope } from '../gateway/types.gen.js';
import { HERE } from '../state/namespace.js';
import type { PageNamespace } from '../state/namespace.js';

// The plane this page was served by: the UI speaks to the gateway at
// its own origin and to nothing else, through the functions made from
// the gateway's own document.

/** Where the page stands. Outside a browser there is no page, and the
 * address is a local plane's. */
const here: { origin: string; host: string } =
  typeof window === 'undefined'
    ? { origin: 'http://127.0.0.1:7434', host: '127.0.0.1:7434' }
    : window.location;

/** The address the browser reached the plane at. */
export const PLANE_ORIGIN: string = here.origin;

/** The address as a reader says it: the host and the port. */
export const PLANE_ADDRESS: string = here.host;

/** Where the plane's API stands under the plane's address: the gateway
 * is an agent of the plane like any other, reached through the plane's
 * router at the address of its namespace and its id. The paths of its
 * document follow. */
export const GATEWAY_PATH = '/api/cernanto/api';

/** The address every operation of the gateway's document is asked at. */
export const PLANE_API = `${PLANE_ORIGIN}${GATEWAY_PATH}`;

/** A path of the gateway's own document, read off the path of an
 * address of the plane; nothing for an address that is no operation of
 * the gateway. */
function operationPath(pathname: string): string | undefined {
  return pathname.startsWith(`${GATEWAY_PATH}/`) ? pathname.slice(GATEWAY_PATH.length) : undefined;
}

// WHETHER THE PLANE IS REACHED is known from what the page asks of it,
// and from nothing asked for that alone: every request the page makes
// of the plane is heard. One that gets no answer says the plane is not
// reached, and the next that gets one, of any kind, says it is again.

/** Whether the plane answered the last thing this page asked of it. */
export interface PlaneReach {
  answered: boolean;
  /** What the browser said of the request that got no answer. */
  cause?: string;
}

let reach: PlaneReach = { answered: true };
const reachHeard = new Set<() => void>();

function tellReach(next: PlaneReach): void {
  if (next.answered === reach.answered && next.cause === reach.cause) return;
  reach = next;
  for (const listener of reachHeard) listener();
}

/** The reach as it stands. */
export function planeReach(): PlaneReach {
  return reach;
}

/** Hears every change of the reach, and answers the way to stop hearing. */
export function onPlaneReach(listener: () => void): () => void {
  reachHeard.add(listener);
  return () => {
    reachHeard.delete(listener);
  };
}

/** The words of a request the plane did not answer. */
export function unansweredWords(cause: string): string {
  return `The plane did not answer${cause === '' ? '' : ` (${cause})`}.`;
}

// EVERY REQUEST IS MADE IN THE PAGE'S NAMESPACE. The page stands in one
// namespace, and an operation of the plane that names or lists agents
// acts in the one its `namespace` parameter names, `default` when it
// carries none. So the parameter is put on each such request here, at
// the one place every request of the page passes, and no screen says a
// namespace of its own. A page that shows every namespace at once asks
// its listings for all of them.

/** The operations that act in a namespace, by their paths in the
 * gateway's document. The stream
 * of a namespace's calls is one of them: it is followed in the
 * namespace the calls are read in. */
const IN_A_NAMESPACE =
  /^\/v1\/(?:(?:ls|agents|history|calls|calls\/stream|land|compile|deploy|config|notebooks|notebook)$|agents\/|auth\/(?:accounts$|asks\/)|config\/(?:get|set)$|assistant\/(?:fill|stop|changes)$|notebook\/(?:write|remove)$|workspace\/(?:files|file|file\/(?:write|remove))$|git\/)/;

/** The operations that list, which take every namespace at once. */
const LISTS = /^\/v1\/(?:ls|agents|history|calls|auth\/accounts|config|git\/status)$/;

/**
 * The address a request of the page is made at: its own, with the
 * page's namespace on an operation that acts in one. A request that
 * names a namespace itself, or asks for every one, is left as it is,
 * and so is a request in `default`, which reads as it always did.
 * @param address - The address the page asked.
 * @param method - The request's method.
 * @param page - The namespace the page stands in, and whether it shows every one.
 * @returns The address to ask.
 * @example addressInNamespace('http://127.0.0.1:7434/api/cernanto/api/v1/ls', 'GET', { namespace: 'staging', all: false });
 */
export function addressInNamespace(
  address: string,
  method: string,
  page: PageNamespace = HERE,
): string {
  let url: URL;
  try {
    url = new URL(address, PLANE_ORIGIN);
  } catch {
    return address;
  }
  const asked = operationPath(url.pathname);
  if (
    url.origin !== new URL(PLANE_ORIGIN).origin ||
    asked === undefined ||
    !IN_A_NAMESPACE.test(asked)
  ) {
    return address;
  }
  if (url.searchParams.has('namespace') || url.searchParams.has('allNamespaces')) return address;
  if (page.all) {
    if (method.toUpperCase() !== 'GET' || !LISTS.test(asked)) return address;
    // A listing of one agent, or of one place, is that agent's own.
    if (url.searchParams.has('agent') || url.searchParams.has('place')) return address;
    url.searchParams.set('allNamespaces', 'true');
    return url.toString();
  }
  if (page.namespace === DEFAULT_NAMESPACE) return address;
  url.searchParams.set('namespace', page.namespace);
  return url.toString();
}

/** What a page of every namespace is refused with. */
export const ACTS_IN_NONE =
  'this page shows every namespace at once and acts in none: choose a namespace in the bar';

/** What a page whose address names no namespace's name is refused with. */
export function namesNoNamespace(said: string): string {
  return `"${said}" is no namespace's name: ${NAMESPACE_FORM}; choose a namespace in the bar`;
}

/** The agent an operation's path names, when it names one. */
function agentOfPath(pathname: string): string | undefined {
  const found = /^\/v1\/agents\/([^/]+)/.exec(pathname);
  if (found?.[1] === undefined) return undefined;
  try {
    return decodeURIComponent(found[1]);
  } catch {
    return undefined;
  }
}

/**
 * What a request of the page is refused with BEFORE IT LEAVES, or
 * nothing. A PAGE THAT STANDS IN NO ONE NAMESPACE SENDS NOTHING THAT
 * ACTS IN ONE: with no namespace on it the plane would act in
 * `default`, which the reader of such a page never chose. So a request
 * that acts in a namespace and names none is refused here, in words,
 * from a page whose address names no namespace's name, whatever it
 * asks; and from the page of every namespace unless it is one of the
 * listings, which are asked for all of them, or names a platform
 * agent, which is the platform's from every namespace. A request that
 * names its own namespace passes: an agent's newest call is asked in
 * the agent's own.
 * @param address - The address the page asked.
 * @param method - The request's method.
 * @param page - Where the page stands.
 * @returns The refusal's words, or nothing for a request that may leave.
 */
export function refusedOfPage(
  address: string,
  method: string,
  page: PageNamespace = HERE,
): string | undefined {
  if (!page.all && page.refused === undefined) return undefined;
  let url: URL;
  try {
    url = new URL(address, PLANE_ORIGIN);
  } catch {
    return undefined;
  }
  const asked = operationPath(url.pathname);
  if (
    url.origin !== new URL(PLANE_ORIGIN).origin ||
    asked === undefined ||
    !IN_A_NAMESPACE.test(asked)
  ) {
    return undefined;
  }
  if (url.searchParams.has('namespace') || url.searchParams.has('allNamespaces')) return undefined;
  if (page.refused !== undefined) return namesNoNamespace(page.refused);
  const listing =
    method.toUpperCase() === 'GET' &&
    LISTS.test(asked) &&
    !url.searchParams.has('agent') &&
    !url.searchParams.has('place');
  if (listing) return undefined;
  const about = agentOfPath(asked);
  if (about !== undefined && isPlatformAgent(about)) return undefined;
  return ACTS_IN_NONE;
}

/** The plane's own shape of a refusal, for one the page makes itself. */
function refusedHere(words: string): Response {
  return new Response(JSON.stringify({ error: { kind: 'terminal', message: words } }), {
    status: 400,
    headers: { 'content-type': 'application/json' },
  });
}

/** A request of the page, made in the page's namespace. A request made
 * again at another address carries its body as the bytes it is: a body
 * handed on as a stream would be sent as one, which a browser sends over
 * HTTP/2 alone, and a plane on a laptop speaks HTTP/1.1. */
async function inNamespace(
  input: Parameters<typeof fetch>[0],
  init: Parameters<typeof fetch>[1],
): Promise<Parameters<typeof fetch>[0]> {
  if (input instanceof Request) {
    const address = addressInNamespace(input.url, input.method);
    if (address === input.url) return input;
    const body = input.body === null ? undefined : await input.arrayBuffer();
    return new Request(address, {
      method: input.method,
      headers: input.headers,
      signal: input.signal,
      credentials: input.credentials,
      cache: input.cache,
      redirect: input.redirect,
      keepalive: input.keepalive,
      ...(body === undefined ? {} : { body }),
    });
  }
  const asked = typeof input === 'string' ? input : input.toString();
  const address = addressInNamespace(asked, init?.method ?? 'GET');
  return address === asked ? input : address;
}

// A SCREEN'S FIRST READS LEAVE ALONE. Every page asks the plane, for its
// bar, what it holds as a whole: its agents, the platform's, their
// figures, the namespaces, where the namespace stands in git. On a plane
// of many namespaces those reads take seconds, and while the plane works
// on them it answers nothing else quickly: a read of a few milliseconds
// asked beside them takes as long as they do. So a screen that knows
// what it shows first asks for it through `planeFirst`, and tells the
// seam: the page's other requests leave once those reads have answered,
// or after a moment at most, so a read that hangs holds nothing up.

/** What the page's other requests wait for: nothing, unless a screen's first reads are out. */
let firstReads: Promise<void> = Promise.resolve();

/** How long the page's other requests wait for a screen's first reads, at most. */
const FIRST_READS_MOST_MS = 1500;

/**
 * Tells the seam that a screen's first reads are out: the page's other
 * requests leave once they have answered, well or not, or once the wait
 * has lasted its most.
 * @param reads - The first reads, made through `planeFirst`.
 */
export function afterFirstReads(reads: Promise<unknown>): void {
  const settled = reads.then(
    () => undefined,
    () => undefined,
  );
  const most = new Promise<void>((done) => {
    globalThis.setTimeout(done, FIRST_READS_MOST_MS);
  });
  const before = firstReads;
  firstReads = Promise.race([settled, most]).then(() => before);
}

/**
 * Asks the plane as `fetch` does, in the page's namespace, and hears
 * what came of it: an answer of any kind says the plane is reached, and
 * a request that got none says it is not. A request the page itself
 * gave up says nothing.
 * @param first - Whether the request is one of a screen's first reads, which waits for no other.
 */
function asking(first: boolean): typeof fetch {
  return async (asked, init) => {
    // A page that stands in no one namespace is answered here for what
    // would act in one: nothing leaves, and the plane's reach is untold.
    const refused =
      asked instanceof Request
        ? refusedOfPage(asked.url, asked.method)
        : refusedOfPage(
            typeof asked === 'string' ? asked : asked.toString(),
            init?.method ?? 'GET',
          );
    if (refused !== undefined) return refusedHere(refused);
    if (!first) await firstReads;
    return sendToPlane(asked, init);
  };
}

/** Sends one request to the plane, in the page's namespace, and tells whether the plane was reached. */
async function sendToPlane(
  asked: Parameters<typeof fetch>[0],
  init: Parameters<typeof fetch>[1],
): Promise<Response> {
  const input = await inNamespace(asked, init);
  try {
    const response = await globalThis.fetch(input, init);
    tellReach({ answered: true });
    return response;
  } catch (error) {
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    if (signal?.aborted !== true) {
      tellReach({ answered: false, cause: error instanceof Error ? error.message : '' });
    }
    throw error;
  }
}

/** Asks the plane as `fetch` does: the way of every request of the page but a screen's first reads. */
export const askPlane: typeof fetch = asking(false);

/** The client every generated function is called with. */
export const plane: Client = createClient(
  createConfig({ baseUrl: PLANE_API, throwOnError: false, fetch: askPlane }),
);

/** The client of a screen's first reads, which leave before the page's other requests. */
export const planeFirst: Client = createClient(
  createConfig({ baseUrl: PLANE_API, throwOnError: false, fetch: asking(true) }),
);

/** A failure the plane answered, or the failure to reach it. */
export class PlaneError extends Error {
  /** The plane's own kind, absent when it named none. */
  readonly kind: ErrorEnvelope['kind'];
  /** The status the plane answered; 0 when nothing came back. */
  readonly status: number;
  /** The agents that depend on one whose removal was refused. */
  readonly consumers: string[];

  constructor(
    message: string,
    options: { kind?: ErrorEnvelope['kind']; status?: number; consumers?: string[] } = {},
  ) {
    super(message);
    this.name = 'PlaneError';
    this.kind = options.kind;
    this.status = options.status ?? 0;
    this.consumers = options.consumers ?? [];
  }

  /** Whether the plane did not answer at all. */
  get unreachable(): boolean {
    return this.status === 0;
  }
}

/** What a generated function answers. */
export interface GatewayResult<T> {
  data?: T | undefined;
  error?: unknown;
  response?: Response | undefined;
}

interface ErrorBody {
  error?: { kind?: ErrorEnvelope['kind']; message?: string };
  consumers?: string[];
}

/** The failure a refusal's body and status say, in the plane's own
 * words when it gave any. */
export function refusalOf(status: number, body: unknown, what: string): PlaneError {
  const envelope = (typeof body === 'object' && body !== null ? body : {}) as ErrorBody;
  return new PlaneError(
    envelope.error?.message ?? `The plane answered ${String(status)} for ${what}.`,
    {
      status,
      ...(envelope.error?.kind === undefined ? {} : { kind: envelope.error.kind }),
      ...(envelope.consumers === undefined ? {} : { consumers: envelope.consumers }),
    },
  );
}

/**
 * The answer of a request the plane accepted. A refusal is thrown with
 * the plane's own kind and words; a plane that did not answer is
 * thrown as unreachable.
 */
export function unwrap<T>(result: GatewayResult<T>, what: string): T {
  const response = result.response;
  if (response === undefined) {
    const cause = result.error instanceof Error ? result.error.message : '';
    throw new PlaneError(unansweredWords(cause));
  }
  if (response.ok && result.error === undefined) return result.data as T;
  if (response.ok) {
    throw new PlaneError(`The plane's answer for ${what} could not be read.`, {
      status: response.status,
      kind: 'retryable',
    });
  }
  throw refusalOf(response.status, result.error, what);
}

/** The words of any failure, for a line on the screen. */
export function wordsOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === 'string' ? error : 'Something went wrong.';
}
