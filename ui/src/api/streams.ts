// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { answeredCheck } from '@cernanto/package-format/browser';

import type {
  AgentCallStreamEvent,
  AssistantAnswer,
  AssistantAskBody,
  CallStreamEvent,
  ErrorEnvelope,
  LiveRecord,
  TraceRecord,
} from '../gateway/types.gen.js';
import { OPENING_MS, SILENCE_MS } from '../model/again.js';
import { askPlane, PLANE_API, PlaneError, refusalOf } from './plane.js';

// The gateway's streams, read with `fetch` and a reader: the browser's
// own event source can send neither a bearer nor a POST, and a call
// that answers as a stream is a POST. Each is asked through the
// one way the page asks the plane, so a stream that cannot be opened
// says the plane is not reached, and one that opens says it is.

const enc = encodeURIComponent;

/** The zone the plane writes its clocks in for this reader. */
function zoneOf(utc: boolean): string | undefined {
  if (utc) return undefined;
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/** What a reader is told when the stream said nothing for too long. */
const SILENT = Symbol('silent');

/** Reads a response's server-sent events, one parsed `data:` frame at
 * a time, until the stream ends or the signal aborts. A STREAM THAT
 * SAYS NOTHING IS A STREAM THAT ENDED: the plane writes a ping into
 * every stream it holds open, so a silence of three pings is a
 * connection that went with no word, and the read fails in words, as
 * a stream that broke does. */
async function readEvents(response: Response, onData: (data: unknown) => void): Promise<void> {
  const body = response.body;
  if (body === null) return;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    let watch: ReturnType<typeof setTimeout> | undefined;
    const silence = new Promise<typeof SILENT>((resolve) => {
      watch = setTimeout(() => {
        resolve(SILENT);
      }, SILENCE_MS);
    });
    let step: Awaited<ReturnType<typeof reader.read>> | typeof SILENT;
    try {
      step = await Promise.race([reader.read(), silence]);
    } finally {
      clearTimeout(watch);
    }
    if (step === SILENT) {
      void reader.cancel().catch(() => undefined);
      throw new PlaneError(
        `The plane said nothing on this stream for ${String(SILENCE_MS / 1000)} seconds.`,
      );
    }
    const { done, value } = step;
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    for (;;) {
      const end = buffer.indexOf('\n\n');
      if (end < 0) break;
      const frame = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (frame.startsWith('data: ')) onData(JSON.parse(frame.slice(6)));
    }
  }
}

/**
 * Asks the plane for a stream it keeps open, and holds the opening to
 * its deadline: a connection that answered nothing in time is ended, in
 * words, as a stream that broke is, and its request is let go. The
 * page's own stop lets the request and the stream go at any moment, and
 * is told by nothing.
 *
 * @param address - The stream's address.
 * @param stop - The page's own stop of the stream.
 * @param what - The stream, in the words of a failure.
 * @returns The plane's answer, its body the stream.
 */
async function openStream(address: string, stop: AbortSignal, what: string): Promise<Response> {
  // The request's own signal: the page's stop and the deadline both end it.
  const request = new AbortController();
  if (stop.aborted) request.abort();
  else {
    stop.addEventListener(
      'abort',
      () => {
        request.abort();
      },
      { once: true },
    );
  }
  const opening = { late: false };
  const deadline = setTimeout(() => {
    opening.late = true;
    request.abort();
  }, OPENING_MS);
  try {
    return await askPlane(address, {
      signal: request.signal,
      headers: { accept: 'text/event-stream' },
    });
  } catch (error) {
    if (opening.late && !stop.aborted) {
      throw new PlaneError(
        `The plane did not open ${what} within ${String(OPENING_MS / 1000)} seconds.`,
      );
    }
    throw error;
  } finally {
    clearTimeout(deadline);
  }
}

/** The failure a stream's refusal says. */
async function refused(response: Response, what: string): Promise<PlaneError> {
  const text = await response.text().catch(() => '');
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  return refusalOf(response.status, body, what);
}

/** The statuses the gateway's document gives a refusal under. */
const REFUSAL_STATUSES: ReadonlySet<number> = new Set([
  400, 401, 403, 404, 409, 413, 422, 500, 503,
]);

/**
 * The gateway's own refusal of a request that acts, or nothing where
 * the failed answer is none of the gateway's. A REFUSAL SAYS THAT
 * NOTHING WAS STARTED, so it is told from the answer itself: one in the
 * document's form, under a status the document gives. Any other failed
 * answer came from something between the page and the plane, a proxy's
 * page among them, behind which the request may have been taken.
 *
 * @param status - The status of the answer.
 * @param text - The answer's body, as text.
 * @param what - The request, in the words of a failure.
 * @returns The refusal, or undefined for an answer that is no refusal of the gateway's.
 * @example gatewayRefusal(404, '{"error":{"message":"no agent"}}', 'the call')?.message; // 'no agent'
 * @example gatewayRefusal(502, '<html>Bad Gateway</html>', 'the call'); // undefined
 */
export function gatewayRefusal(status: number, text: string, what: string): PlaneError | undefined {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return undefined;
  }
  return refusalOfAnswer(status, body, what);
}

/**
 * The gateway's own refusal that an answer's status and its body, read
 * already, say; nothing for an answer that is none of the gateway's.
 *
 * @param status - The status of the answer.
 * @param body - The answer's body, read as JSON.
 * @param what - The request, in the words of a failure.
 * @example refusalOfAnswer(400, { error: { message: 'no such package' } }, 'the landing')?.message; // 'no such package'
 */
export function refusalOfAnswer(
  status: number,
  body: unknown,
  what: string,
): PlaneError | undefined {
  if (!REFUSAL_STATUSES.has(status)) return undefined;
  if (typeof body !== 'object' || body === null) return undefined;
  const error = (body as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return undefined;
  if (typeof (error as { message?: unknown }).message !== 'string') return undefined;
  return refusalOf(status, body, what);
}

/** How a stream is followed. */
export interface StreamHandle {
  /** Stops the read. */
  stop: () => void;
}

/** What a view's reading takes. A conversation is told by several
 * readers (the agent's stream, a sent call's own request, a call read
 * again in detail or for its export) and keeps the first telling of a
 * record, so every reader of lines says the clock and the debug lines
 * it reads by: neither is left out. */
export interface ViewOptions {
  /** The view's detailed reading: contexts, reasoning, whole values. */
  details?: boolean;
  /** The agent's own debug lines too: read wherever the agent's traces
   * stand at debug. */
  debug: boolean;
  /** Clocks in UTC rather than this machine's zone. */
  utc: boolean;
}

function viewQuery(query: URLSearchParams, view: string, options: ViewOptions): void {
  query.set('view', view);
  if (options.details === true) query.set('details', 'true');
  if (options.debug) query.set('debug', 'true');
  const zone = zoneOf(options.utc);
  if (zone !== undefined) query.set('zone', zone);
}

/**
 * Follows an agent's records as they are made, each with the lines the
 * trace view reads it as. `onOpen` hears the stream connect, `onEnd`
 * hears it close, with the failure when it broke.
 */
export function followAgent(
  agentId: string,
  options: ViewOptions & {
    /** How many recent records to tell first. */
    backlog?: number;
    /** The moment the stream reads from. */
    since?: string;
    onOpen?: () => void;
    onEnd?: (error?: unknown) => void;
  },
  onRecord: (record: TraceRecord, lines: string[]) => void,
): StreamHandle {
  const controller = new AbortController();
  const query = new URLSearchParams();
  if (options.backlog !== undefined) query.set('backlog', String(options.backlog));
  if (options.since !== undefined) query.set('since', options.since);
  viewQuery(query, 'live', options);
  const what = `the stream of ${agentId}`;
  void (async () => {
    const response = await openStream(
      `${PLANE_API}/v1/agents/${enc(agentId)}/calls/stream?${query.toString()}`,
      controller.signal,
      what,
    );
    if (!response.ok) throw await refused(response, what);
    options.onOpen?.();
    await readEvents(response, (data) => {
      const event = data as LiveRecord;
      onRecord(event.record, event.lines);
    });
  })().then(
    () => {
      if (!controller.signal.aborted) options.onEnd?.();
    },
    (error: unknown) => {
      if (!controller.signal.aborted) options.onEnd?.(error);
    },
  );
  return {
    stop: () => {
      controller.abort();
    },
  };
}

/**
 * Follows the calls of every agent of the page's namespace as they
 * begin and end, over one connection: a browser keeps a handful of
 * connections to one address, and a namespace holds more agents than
 * that. Each event is a record of a call, cut to what says that it
 * began or ended. The stream tells from the moment it opens, and it
 * opens once the copies that run are followed: `onOpen` hears that
 * moment, and what is read of the plane after it is no older than the
 * stream.
 */
export function followNamespace(
  options: {
    onOpen?: () => void;
    onEnd?: (error?: unknown) => void;
  },
  onRecord: (record: TraceRecord) => void,
): StreamHandle {
  const controller = new AbortController();
  void (async () => {
    const what = "the stream of the namespace's calls";
    const response = await openStream(`${PLANE_API}/v1/calls/stream`, controller.signal, what);
    if (!response.ok) throw await refused(response, what);
    options.onOpen?.();
    await readEvents(response, (data) => {
      onRecord(data as TraceRecord);
    });
  })().then(
    () => {
      if (!controller.signal.aborted) options.onEnd?.();
    },
    (error: unknown) => {
      if (!controller.signal.aborted) options.onEnd?.(error);
    },
  );
  return {
    stop: () => {
      controller.abort();
    },
  };
}

/**
 * Follows one call as the gateway tells it, however large: each call
 * entered, each record with its lines, until the call is told.
 */
export function followCall(
  callId: string,
  options: ViewOptions & {
    /** The calls this call caused as well, each entered before its records. */
    tree?: boolean;
    /** The reading asked for beside the records. */
    view?: 'live' | 'conversation';
    onOpen?: () => void;
    onEnd?: (error?: unknown) => void;
  },
  onEvent: (event: CallStreamEvent) => void,
): StreamHandle {
  const controller = new AbortController();
  const query = new URLSearchParams();
  if (options.tree === true) query.set('tree', 'true');
  if (options.view !== undefined) viewQuery(query, options.view, options);
  const suffix = query.size === 0 ? '' : `?${query.toString()}`;
  void (async () => {
    const response = await askPlane(`${PLANE_API}/v1/calls/${enc(callId)}/stream${suffix}`, {
      signal: controller.signal,
      headers: { accept: 'text/event-stream' },
    });
    if (!response.ok) throw await refused(response, 'the stream of this call');
    options.onOpen?.();
    await readEvents(response, (data) => {
      onEvent(data as CallStreamEvent);
    });
  })().then(
    () => {
      if (!controller.signal.aborted) options.onEnd?.();
    },
    (error: unknown) => {
      if (!controller.signal.aborted) options.onEnd?.(error);
    },
  );
  return {
    stop: () => {
      controller.abort();
    },
  };
}

/** How a call that was sent ended. */
export type SendOutcome<Result = unknown> =
  | { state: 'completed'; result: Result; callId?: string }
  | { state: 'failed'; error: ErrorEnvelope; callId?: string }
  | { state: 'refused'; error: PlaneError }
  | { state: 'lost'; callId?: string; error: unknown };

/** What a sent call is heard with. */
interface SendHearing {
  signal?: AbortSignal | undefined;
  onAccepted?: ((callId: string) => void) | undefined;
  /** Hears the module's standalone agent when this call started the
   * module by itself: the plane has one agent more from that moment. */
  onStarted?: ((standaloneId: string) => void) | undefined;
  onRecord?: ((record: TraceRecord, lines: string[]) => void) | undefined;
}

/**
 * Calls one function and follows the call as it runs: `onAccepted`
 * hears the call's id once a copy took it, `onRecord` each record as
 * the copy makes it, and the answer says how the call ended. A refusal
 * of the gateway's own before any copy took the call is `refused`, in
 * the plane's words; a failed answer that is none of the gateway's, and
 * a stream that broke before the call's end, are `lost`, and the call
 * may have been made or may still run. It is a person's tool, who calls
 * a function by hand: the Trace tab's send box, and a notebook's call
 * cell, which is the same command a terminal takes. What the page
 * offers otherwise goes by an operation of its own.
 */
export async function sendCall(
  agentId: string,
  fn: string,
  args: unknown,
  options: ViewOptions &
    SendHearing & {
      /** For a module's function: the agent to run it inside. */
      in?: string | undefined;
      /** The contract the arguments were laid out against, the sha256 hex
       * of its text: the plane refuses the call when the agent was
       * deployed again since under a contract this one does not fit. */
      contractHash?: string | undefined;
    },
): Promise<SendOutcome> {
  const query = new URLSearchParams();
  viewQuery(query, 'live', options);
  const body = {
    ...(args === undefined ? {} : { args }),
    ...(options.in === undefined ? {} : { in: options.in }),
    ...(options.contractHash === undefined ? {} : { contractHash: options.contractHash }),
  };
  return postAndFollow(
    `${PLANE_API}/v1/agents/${enc(agentId)}/call/${enc(fn)}/stream?${query.toString()}`,
    body,
    `the call of ${fn}`,
    options,
  );
}

/**
 * Asks the plane's coding assistant one turn (`assistantAsk`) and
 * follows it as it runs, heard as a call sent with `sendCall` is: its
 * call's id once a copy took the turn, each record as the copy makes
 * it, and how it ended, its answer the turn's own.
 */
export async function sendAsk(
  turn: AssistantAskBody,
  options: SendHearing,
): Promise<SendOutcome<AssistantAnswer>> {
  return postAndFollow(
    `${PLANE_API}/v1/assistant/ask`,
    turn,
    "the coding assistant's turn",
    options,
  ) as Promise<SendOutcome<AssistantAnswer>>;
}

/**
 * Asks a coding assistant for one word (`assistantCheck`), to know that
 * its model answers before it becomes the plane's.
 *
 * @throws In the coding assistant's own words, when it did not answer.
 */
export async function checkAssistant(assistant: string): Promise<void> {
  const what = "the model's test";
  const outcome = await postAndFollow(`${PLANE_API}/v1/assistant/check`, { assistant }, what, {});
  if (outcome.state === 'failed') throw new PlaneError(outcome.error.message);
  if (outcome.state !== 'completed') throw outcome.error;
  if (!answeredCheck(outcome.result))
    throw new PlaneError('The model answered, and not with the one word it was asked for.');
}

/**
 * Makes one act of the git agent by its own operation, and follows it
 * as it runs, heard as a call sent with `sendCall` is: its call's id
 * once a copy took the act, each record as the copy makes it, and how
 * it ended, its answer the act's own. The act is made under a key drawn
 * for it here, once, so a request the browser makes again is the same
 * act. A disconnect is a delete, and names what it takes in its address.
 * AN ACT IS OF THE PAGE'S NAMESPACE unless it names another: a clone
 * that a notebook's cell makes may bring a repository into a namespace
 * the page does not stand in, and says so with `namespace`.
 */
export async function sendGitAct<Result>(
  operation: string,
  body: Record<string, unknown>,
  options: SendHearing & { method?: 'POST' | 'DELETE'; namespace?: string } = {},
): Promise<SendOutcome<Result>> {
  const idempotencyKey = crypto.randomUUID();
  const named =
    options.namespace === undefined ? '' : `?namespace=${encodeURIComponent(options.namespace)}`;
  if (options.method === 'DELETE') {
    const query = new URLSearchParams();
    if (options.namespace !== undefined) query.set('namespace', options.namespace);
    for (const [name, value] of Object.entries({ ...body, idempotencyKey })) {
      if (typeof value === 'string') query.set(name, value);
    }
    return postAndFollow(
      `${PLANE_API}/v1/git/${operation}?${query.toString()}`,
      undefined,
      `git ${operation}`,
      options,
      'DELETE',
    ) as Promise<SendOutcome<Result>>;
  }
  return postAndFollow(
    `${PLANE_API}/v1/git/${operation}${named}`,
    { ...body, idempotencyKey },
    `git ${operation}`,
    options,
  ) as Promise<SendOutcome<Result>>;
}

/** Posts a body to an operation that answers as the stream of a call,
 * and reads the stream to the call's end. */
async function postAndFollow(
  address: string,
  body: unknown,
  what: string,
  options: SendHearing,
  method: 'POST' | 'DELETE' = 'POST',
): Promise<SendOutcome> {
  let callId: string | undefined;
  const withCall = (): { callId?: string } => (callId === undefined ? {} : { callId });
  let response: Response;
  try {
    response = await askPlane(address, {
      method,
      headers:
        body === undefined
          ? { accept: 'text/event-stream' }
          : { 'content-type': 'application/json', accept: 'text/event-stream' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    });
  } catch (error) {
    return { state: 'lost', error };
  }
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    const own = gatewayRefusal(response.status, text, what);
    if (own !== undefined) return { state: 'refused', error: own };
    return {
      state: 'lost',
      error: new PlaneError(
        `What came back for ${what} is no answer of the plane's gateway (${String(response.status)}): the request may have been taken.`,
        { status: response.status },
      ),
    };
  }
  let outcome: SendOutcome | undefined;
  try {
    await readEvents(response, (data) => {
      const event = data as AgentCallStreamEvent;
      if (event.accepted !== undefined) {
        callId = event.accepted.callId;
        if (event.accepted.started !== undefined) options.onStarted?.(event.accepted.started);
        options.onAccepted?.(callId);
      } else if (event.record !== undefined) {
        options.onRecord?.(event.record, event.lines ?? []);
      } else if (event.error !== undefined) {
        outcome = { state: 'failed', error: event.error, ...withCall() };
      } else if (event.lines === undefined && event.traces === undefined) {
        // The answer. The word that the agent's traces are off
        // (`traces`) is none: the answer follows it.
        outcome = { state: 'completed', result: event.result, ...withCall() };
      }
    });
  } catch (error) {
    return outcome ?? { state: 'lost', error, ...withCall() };
  }
  return (
    outcome ?? {
      state: 'lost',
      error: new PlaneError("The stream ended before the call's answer."),
      ...withCall(),
    }
  );
}
