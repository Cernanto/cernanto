// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Each process that sends or receives calls opens one HTTP server on the lowest free port in
// the plane's range. Bind to loopback on a laptop or the host's private address on a server.
// Copies publish the address in their record. Other processes include it in their reply
// inbox.
//
// Every post to a copy includes its record key and epoch. Reject stale addresses so the
// caller can look up the current copy. New requests to `/call` wait for startup. During a
// drain, answer known requests from the journal. `/reply` delivers a response or control
// message to the local inbox. The host job uses `/stop` and `/drain` to retire the copy.
//
// `/stream` follows a `callId` or all calls if no ID is supplied. Send the trace setting
// first, then records still pending in memory, new records and completion events. Disconnect
// slow readers so they can resume from their cursor. `/workload` reports live counters by
// agent and module, or just the process counters for a launch named by the host.
//
// The router forwards any HTTP method to `/openapi` with the original path. A copy that's
// leaving or has no document refuses before reading the body. A dedicated header
// distinguishes this from a response sent by an agent, so the router can try another copy.
// Once accepted, a request must finish before the copy drains. Streams end with the copy.
//
// The server belongs to the process. Close it before a pause and rebind to an available port
// on resume.

import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { Socket } from 'node:net';

import { holdDrain, isDraining } from './admission.js';
import { noteIdleChange } from './idle-signal.js';
import { ownInbox } from './connection.js';
import { ownEntryKey, sayEntry } from './copy-entry.js';
import type { CallAddress } from './copy-entry.js';
import { outsideExecution } from './execution.js';
import { processFacts } from './facts.js';
import type { Word } from './fence.js';
import { ownedByKernel } from './listeners.js';
import { COPY_ROADS } from './seam.js';
import { tracesOf } from './trace-facts.js';
import type { RecordedError } from './log.js';
import type { CallLane } from './units.js';
import { kernelSay } from '../traces/observe.js';

/** The roads a word to the copy comes by, each its word. */
const WORD_ROADS: Record<string, Word> = {
  [COPY_ROADS.stop]: 'stop',
  [COPY_ROADS.drain]: 'draining',
};

/** The road the copy is told its gate by. */
const GATE_ROAD = COPY_ROADS.gate;

/** The road a follower of the copy's traces comes by. */
const STREAM_ROAD = COPY_ROADS.stream;

/** How much a follower may fall behind, in bytes waiting to be sent,
 * before it is let go: a watcher never slows a copy. */
const STREAM_BEHIND_BYTES = 8 * 1024 * 1024;

/** What follows this process's own traces, set at its boot when it
 * keeps them on the plane: a story (every one when none), where each
 * line goes and what is told once the story is over and stored whole;
 * answers the end of the follow. */
type TraceFollow = (
  story: string | undefined,
  send: (text: string) => void,
  done: () => void,
) => (() => void) | undefined;

let traceFollow: TraceFollow | undefined;
let flushStory: ((id: string) => Promise<boolean>) | undefined;

/** Hands the server what follows this process's traces. */
export function setTraceFollow(
  follow: TraceFollow | undefined,
  flush?: (id: string) => Promise<boolean>,
): void {
  traceFollow = follow;
  flushStory = flush;
}

/** The road a copy is asked its own workload by. */
const WORKLOAD_ROAD = COPY_ROADS.workload;

/** What answers this process's workload, set at its boot when it serves
 * an agent. */
let workloadNow: ((report: boolean) => unknown) | undefined;

/** Hands the server what answers this process's workload. */
export function setWorkload(workload: typeof workloadNow): void {
  workloadNow = workload;
}

/** The road a request of the world comes by, its own path after it. */
const OPENAPI_ROAD = COPY_ROADS.openapi;

/** The header a refusal of that road carries: the copy ran nothing of
 * the request. An answer of the agent's own never carries it. */
const REFUSED_HEADER = 'x-cernanto-refused';

/** Answers a request by the document the agent implements: false when
 * the path is none of the document's. `streaming` is told once the
 * answer is a stream. */
export type ServeDocument = (
  request: IncomingMessage,
  response: ServerResponse,
  streaming: () => void,
) => Promise<boolean>;

let serveDocument: ServeDocument | undefined;

/** Hands the server what answers a request by the agent's document. */
export function setDocument(serve: ServeDocument | undefined): void {
  serveDocument = serve;
}

/** Whether a road is the document's: the road itself, or a path or a
 * query after it. */
function documentRoad(road: string): boolean {
  if (!road.startsWith(OPENAPI_ROAD)) return false;
  const next = road.charAt(OPENAPI_ROAD.length);
  return next === '' || next === '/' || next === '?';
}

/** The plane's range of call ports, a rule of the runtime: a copy's
 * server binds the lowest free one. */
export const CALL_PORTS = { from: 20000, to: 20999 };

/** The address a copy binds when the facts name none: the loopback. */
export const DEFAULT_CALL_ADDRESS = '127.0.0.1';

/** The longest body a post may carry: a call and its answer ride the
 * wire whole, whatever their size, and a body past this is no call. */
const BODY_LIMIT_BYTES = 256 * 1024 * 1024;

/** A call, its answer, a control word or confirmation of a publish. */
type MessageKind = 'call' | 'answer' | 'word' | 'publish confirmed';

/** One message as the road carries it. */
export interface CallMessage {
  /** The message's own id: a post of the same id again is the same ask. */
  id: string;
  kind: MessageKind;
  /** The inbox the sender takes its own messages at, for an answer;
   * empty for a call nobody waits for. */
  from: string;
  body: unknown;
}

/** What a post answers: acked (the request is taken, its ack durable,
 * with the response beside it when one stands; a response is recorded
 * by the caller), refused in words (the called agent serves no such function:
 * the request's outcome), or not taken, with an optional retry delay. */
export type PostAnswer =
  | { acked: true; response?: { outcome: unknown } | undefined }
  | {
      acked: false;
      retryInMs?: number | undefined;
      stopped?: true;
      draining?: true;
      stale?: true;
      refused?: RecordedError | undefined;
      error?: string;
    };

/** A message as the server hands it over: taken (the process holds
 * what it carries, with the response when one stands), refused in
 * words, or released (not taken here: its sender posts again after the
 * pause). */
export interface HandedMessage extends CallMessage {
  release(delayMs?: number): void;
  taken(response?: { outcome: unknown }): void;
  refuse(error: RecordedError): void;
}

let server: Server | undefined;
let bound: CallAddress | undefined;
let opening: Promise<CallAddress | undefined> | undefined;
// A caller needs only a desk. A served copy also accepts calls and
// control words on that same listener.
export interface CallIntake {
  lane: CallLane;
  takeGate: (closed: boolean, why: string) => boolean;
  takeWord: (word: Word, why: string) => boolean;
}
type ReplyDesk = { hand(message: HandedMessage): void };
let intake: CallIntake | undefined;
/** How many calls of this process wait for an answer at the server. */
let holders = 0;

/** Where this process's server listens, when it does. */
export function callServerAddress(): CallAddress | undefined {
  return bound;
}

/** The connections the server took, held as the server is: a post that
 * lingers on a kept-alive connection (another process's resend to an
 * address this port once was) keeps no plain process alive. */
const connections = new Set<Socket>();

/** Whether the server keeps the process alive: a copy's always, since
 * the copy serves at it; a plain process's (a tool, a proof) only while
 * a call of its waits for an answer there, so the process ends when
 * its work does. */
function keeping(): boolean {
  return intake !== undefined || holders > 0;
}

function keepAlive(): void {
  if (server === undefined) return;
  const keep = keeping();
  if (keep) server.ref();
  else server.unref();
  for (const socket of connections) {
    if (keep) socket.ref();
    else socket.unref();
  }
}

/** Holds the server open for a call that waits for its answer; answers
 * what lets it go, once. */
export function holdCallServer(): () => void {
  holders += 1;
  keepAlive();
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    holders -= 1;
    keepAlive();
  };
}

const MESSAGE_KINDS: readonly MessageKind[] = ['call', 'answer', 'word', 'publish confirmed'];

/** The message a post's body carries, when it is one. */
function messageOf(body: unknown): CallMessage | undefined {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return undefined;
  const { id, kind, from } = body as Record<string, unknown>;
  if (typeof id !== 'string' || id === '') return undefined;
  if (typeof kind !== 'string' || !MESSAGE_KINDS.includes(kind as MessageKind)) return undefined;
  if (typeof from !== 'string') return undefined;
  return {
    id,
    kind: kind as MessageKind,
    from,
    body: (body as { body?: unknown }).body,
  };
}

function header(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name];
  if (typeof value === 'string') return value;
  return Array.isArray(value) ? value[0] : undefined;
}

function answer(response: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  response.writeHead(status, {
    'content-type': 'application/json',
    'content-length': Buffer.byteLength(text),
  });
  response.end(text);
}

// A sender can time out while a post sits unread. End incomplete internal
// posts well before the journal can drop an answered request at a cut.
// A document upload has its own path and a stream can outlive the request.
const KERNEL_BODY_MS = 15_000;

/** Reads a request's body as JSON, up to the bound. */
function readJson(request: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => request.destroy(new Error('incomplete kernel post')),
      KERNEL_BODY_MS,
    );
    const done = (): void => {
      clearTimeout(timer);
    };
    request.once('end', done);
    request.once('close', done);
    const chunks: Buffer[] = [];
    let length = 0;
    request.on('data', (chunk: Buffer) => {
      length += chunk.length;
      if (length > BODY_LIMIT_BYTES) {
        reject(new Error(`the body is longer than ${String(BODY_LIMIT_BYTES)} bytes`));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
    request.on('error', reject);
  });
}

/** A post's message as the lanes and the desk take it, and the answer
 * they come to: the first word counts. */
function handedOf(message: CallMessage): { handed: HandedMessage; decided: Promise<PostAnswer> } {
  let settle: (decision: PostAnswer) => void = () => undefined;
  const decided = new Promise<PostAnswer>((resolve) => {
    settle = resolve;
  });
  let open = true;
  const once = (decision: PostAnswer): void => {
    if (!open) return;
    open = false;
    settle(decision);
  };
  return {
    handed: {
      ...message,
      release: (delayMs = 0) => {
        once({ acked: false, retryInMs: delayMs });
      },
      taken: (response) => {
        once({ acked: true, ...(response === undefined ? {} : { response }) });
      },
      refuse: (error) => {
        once({ acked: false, refused: error });
      },
    },
    decided,
  };
}

/** A follow of the copy's own traces: the response kept open, a line per
 * record and per word that a story is over, until the follower goes or
 * falls behind, the process closes its server, or the story followed
 * is over and this copy holds nothing of it the store has not taken. */
function followTraces(response: ServerResponse, story: string | undefined): void {
  if (traceFollow === undefined) {
    answer(response, 404, { error: 'this process keeps no traces to follow' });
    return;
  }
  response.writeHead(200, {
    'content-type': 'application/x-ndjson',
    'cache-control': 'no-cache',
  });
  const watch: { open: boolean; end: (() => void) | undefined } = { open: true, end: undefined };
  const close = (): void => {
    if (!watch.open) return;
    watch.open = false;
    watch.end?.();
    response.end();
  };
  response.on('close', close);
  // The first line says the stream is open, and what the traces of the
  // copy's own agent stand at: a follower holds what comes after it and
  // reads the store once it has it, and one that reads `off` knows no
  // line of the agent's own will come.
  const agentId = processFacts().agentId;
  response.write(
    `${JSON.stringify({
      open: true,
      callId: story ?? null,
      ...(agentId === undefined ? {} : { traces: tracesOf(agentId) }),
    })}\n`,
  );
  watch.end = traceFollow(
    story,
    (text) => {
      if (!watch.open) return;
      response.write(`${text}\n`);
      if (response.writableLength > STREAM_BEHIND_BYTES) close();
    },
    close,
  );
  // A watcher dropped while the follow told what it held is let go
  // here, its follow made after the close that dropped it.
  if (!watch.open) watch.end?.();
}

/** A refusal of the document's road: nothing of the request ran here. */
function refuseDocument(
  response: ServerResponse,
  status: number,
  why: string,
  error: string,
): void {
  response.setHeader(REFUSED_HEADER, why);
  answer(response, status, { error });
}

/** One request of the world, answered by the agent's document. The
 * path it is handed is the request's own, the road taken off it. */
async function handleDocument(
  request: IncomingMessage,
  response: ServerResponse,
  road: string,
): Promise<void> {
  const serve = serveDocument;
  if (serve === undefined) {
    refuseDocument(response, 404, 'no-document', 'this copy serves no document');
    return;
  }
  if (isDraining()) {
    refuseDocument(response, 503, 'leaving', 'this copy is leaving and takes no request');
    return;
  }
  // The request holds the copy up until its answer left for the wire,
  // or its sender went: an answer only handed to the response would be
  // cut by the server's close. A stream lets go the moment it begins.
  const release = holdDrain();
  response.once('finish', release);
  response.once('close', release);
  if (header(request, 'expect')?.toLowerCase() === '100-continue') response.writeContinue();
  const path = road.slice(OPENAPI_ROAD.length);
  request.url = path.startsWith('/') ? path : `/${path}`;
  // The request is the world's and no call's: what it calls is a call
  // of its own, whatever stood when the server opened.
  if (await outsideExecution(() => serve(request, response, release))) return;
  answer(response, 404, {
    error: { message: `no operation at ${request.method ?? 'GET'} ${request.url}` },
  });
}

/** The posts of a call this process is receiving or taking now. */
let arriving = 0;

/** How many posts of a call this process is receiving or taking: each
 * counts from its first byte until its answer left for the wire or its
 * sender went. A request the post brought is the log's from its ack
 * on, so between the two counts no moment has a request in neither. */
export function arrivingCalls(): number {
  return arriving;
}

/** Counts one post of a call for as long as it is under way. */
function countArriving(response: ServerResponse): void {
  arriving += 1;
  noteIdleChange();
  let over = false;
  const end = (): void => {
    if (over) return;
    over = true;
    arriving -= 1;
    noteIdleChange();
  };
  response.once('finish', end);
  response.once('close', end);
}

/** One post: refused when it is not for this process, else handed over
 * and answered with what the process came to. */
async function handle(
  request: IncomingMessage,
  response: ServerResponse,
  desk: ReplyDesk,
): Promise<void> {
  try {
    const road = request.url ?? '';
    if (request.method === 'POST' && road === '/call') countArriving(response);
    const word = WORD_ROADS[road];
    const asksDocument = documentRoad(road);
    if (
      !asksDocument &&
      (request.method !== 'POST' ||
        (road !== '/call' &&
          road !== '/reply' &&
          road !== STREAM_ROAD &&
          road !== WORKLOAD_ROAD &&
          road !== GATE_ROAD &&
          word === undefined))
    ) {
      answer(response, 404, { error: 'no such road' });
      return;
    }
    // A post to a copy names the copy's record and its epoch, or it is
    // not for this copy: one that names none is refused as a stale one
    // is.
    const own = ownEntryKey();
    const askedKey = header(request, 'x-cernanto-key');
    if (own !== undefined && askedKey !== own) {
      if (asksDocument) response.setHeader(REFUSED_HEADER, 'stale');
      answer(response, 410, {
        acked: false,
        stale: true,
        error: `this copy is ${own}, not ${askedKey ?? 'the copy the post names (none)'}`,
      });
      return;
    }
    const epoch = processFacts().holder?.epoch;
    const askedEpoch = header(request, 'x-cernanto-epoch');
    if (epoch !== undefined && (askedEpoch === undefined || Number(askedEpoch) !== epoch)) {
      if (asksDocument) response.setHeader(REFUSED_HEADER, 'stale');
      answer(response, 410, {
        acked: false,
        stale: true,
        error: `this copy holds its record at epoch ${String(epoch)}, not ${askedEpoch ?? 'the epoch the post names (none)'}`,
      });
      return;
    }
    if (asksDocument) {
      await handleDocument(request, response, road);
      return;
    }
    // Every other road's post is read whole, so a sender that waits for
    // the word to go on is told at once.
    if (header(request, 'expect')?.toLowerCase() === '100-continue') response.writeContinue();
    if (road === STREAM_ROAD) {
      // The request followed, by the id its records carry as `callId`;
      // everything the copy runs when the body names none.
      const asked = (await readJson(request)) as { callId?: unknown; flush?: unknown };
      if (asked.flush === true) {
        const known =
          typeof asked.callId === 'string' &&
          flushStory !== undefined &&
          (await flushStory(asked.callId));
        answer(response, 200, { known });
        return;
      }
      followTraces(response, typeof asked.callId === 'string' ? asked.callId : undefined);
      return;
    }
    if (road === WORKLOAD_ROAD) {
      // Answered from memory, whatever the body says.
      request.resume();
      if (workloadNow === undefined) {
        answer(response, 404, { error: 'this process serves no agent' });
        return;
      }
      const attempt = header(request, 'x-cernanto-report');
      if (attempt !== undefined && attempt !== processFacts().attempt) {
        answer(response, 410, { stale: true });
        return;
      }
      answer(response, 200, workloadNow(attempt !== undefined));
      return;
    }
    if (road === GATE_ROAD) {
      const told = (await readJson(request)) as {
        closed?: unknown;
        why?: unknown;
        attempt?: unknown;
      };
      if (told.attempt !== undefined && told.attempt !== processFacts().attempt) {
        answer(response, 410, {
          acked: false,
          stale: true,
          error: 'this copy runs another attempt',
        });
        return;
      }
      if (typeof told.closed !== 'boolean') {
        answer(response, 400, { acked: false, error: 'the gate is told as closed: true or false' });
        return;
      }
      const why =
        typeof told.why === 'string' && told.why !== ''
          ? told.why
          : `the plane says ${told.closed ? 'closed' : 'open'}`;
      if (!intake?.takeGate(told.closed, why)) {
        answer(response, 404, { acked: false, error: 'this process takes no gate of the plane' });
        return;
      }
      answer(response, 200, { acked: true, closed: told.closed });
      return;
    }
    if (word !== undefined) {
      const said = (await readJson(request)) as { why?: unknown; attempt?: unknown };
      if (said.attempt !== undefined && said.attempt !== processFacts().attempt) {
        answer(response, 410, {
          acked: false,
          stale: true,
          error: 'this copy runs another attempt',
        });
        return;
      }
      const why =
        typeof said.why === 'string' && said.why !== '' ? said.why : `the plane says ${word}`;
      if (!intake?.takeWord(word, why)) {
        answer(response, 404, { acked: false, error: 'this process takes no words of the plane' });
        return;
      }
      answer(response, 200, { acked: true });
      return;
    }
    const body = (await readJson(request)) as {
      inbox?: unknown;
      message?: unknown;
    };
    const message = messageOf(body.message);
    if (message === undefined || typeof body.inbox !== 'string' || body.inbox === '') {
      answer(response, 400, { acked: false, error: 'the body is no message' });
      return;
    }
    if (road === '/call') {
      // A draining copy declines what it does not hold, in the lane: a
      // request it holds already is handed over and answered from the
      // log, so a decline proves the request was never accepted here.
      const lane = intake?.lane;
      if (lane === undefined || lane.inbox !== body.inbox) {
        answer(response, 404, { acked: false, error: `this copy takes no calls of ${body.inbox}` });
        return;
      }
      const { handed, decided } = handedOf(message);
      const disconnected = new AbortController();
      const leave = (): void => {
        disconnected.abort();
      };
      response.once('close', leave);
      const handing = await lane.hand(handed, disconnected.signal);
      response.off('close', leave);
      if (handing === 'left') return;
      if (handing !== 'handed') {
        const decision = await decided;
        answer(response, 503, {
          ...decision,
          ...(handing === 'starting' ? {} : isDraining() ? { draining: true } : { stopped: true }),
        });
        return;
      }
      // The post is acked only once the request's ack is durable,
      // however long that takes; a sender whose patience ends first
      // posts again, and the post is the same request.
      answer(response, 200, await decided);
      return;
    }
    if (body.inbox !== ownInbox()) {
      // Said as a stale post is: the process that stands at this
      // address is not the one the post names.
      answer(response, 404, {
        acked: false,
        stale: true,
        error: `this process's inbox is not ${body.inbox}`,
      });
      return;
    }
    const { handed, decided } = handedOf(message);
    desk.hand(handed);
    answer(response, 200, await decided);
  } catch (error) {
    // An answer already begun cannot be told another: its sender reads
    // the connection's end.
    if (response.headersSent) {
      response.destroy();
      return;
    }
    answer(response, 500, {
      acked: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Tries one port; answers the bound server, or nothing when the port
 * is taken. Any other failure of the bind is thrown. */
function tryPort(host: string, port: number, desk: ReplyDesk): Promise<Server | undefined> {
  return new Promise((resolve, reject) => {
    const created = createServer(
      {
        headersTimeout: 10_000,
        connectionsCheckingInterval: 1000,
        requestTimeout: 0,
        keepAliveTimeout: 10_000,
      },
      (request, response) => {
        void handle(request, response, desk);
      },
    );
    // The kernel's own server: no listener of the agent's, so the
    // observer neither lists it nor ends the copy when a port of the
    // range is another copy's.
    ownedByKernel(created);
    // A request that asks before it sends its body comes the same way:
    // the document's road says go on only once it takes the request.
    created.on('checkContinue', (request: IncomingMessage, response: ServerResponse) => {
      void handle(request, response, desk);
    });
    created.on('connection', (socket: Socket) => {
      connections.add(socket);
      socket.once('close', () => connections.delete(socket));
      if (!keeping()) socket.unref();
    });
    created.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE' || error.code === 'EACCES') {
        resolve(undefined);
        return;
      }
      reject(error);
    });
    created.listen({ host, port, exclusive: true }, () => {
      resolve(created);
    });
  });
}

/** Opens the process's server on the lowest free port of the plane's
 * range, at the plane's address for copies; `options` names the inbox
 * it hands calls to, and from then on the copy's record says the
 * address. Answers the address, or nothing when no port of the range is
 * free (no call reaches the process then, and it says so). Opened once;
 * a pause closes it and a resume opens it anew. */
export function openCallServer(
  desk: ReplyDesk,
  options?: CallIntake,
): Promise<CallAddress | undefined> {
  if (options !== undefined) {
    intake = options;
    keepAlive();
  }
  if (opening !== undefined) return opening;
  if (server !== undefined) {
    // A server opened before this process knew its address (a call made
    // while its package was materialized, its facts not given yet)
    // moves to the address its facts name now, so its record names a
    // server every caller reaches.
    const host = processFacts().callAddress ?? DEFAULT_CALL_ADDRESS;
    if (bound !== undefined && bound.host !== host)
      return closeCallServer().then(() => openCallServer(desk, options));
    if (options !== undefined) sayEntry({ address: bound });
    return Promise.resolve(bound);
  }
  opening = (async () => {
    const host = processFacts().callAddress ?? DEFAULT_CALL_ADDRESS;
    for (let port = CALL_PORTS.from; port <= CALL_PORTS.to; port += 1) {
      const listening = await tryPort(host, port, desk);
      if (listening === undefined) continue;
      server = listening;
      bound = { host, port };
      keepAlive();
      if (intake !== undefined) sayEntry({ address: bound });
      return bound;
    }
    kernelSay(
      `no call port is free between ${String(CALL_PORTS.from)} and ${String(CALL_PORTS.to)} on ${host}; no call reaches this process\n`,
    );
    return undefined;
  })().finally(() => {
    opening = undefined;
  });
  return opening;
}

/** Closes the process's server: no post reaches it any more, and the
 * copy's record says it has no call server until one opens anew. */
export async function closeCallServer(): Promise<void> {
  const closing = server;
  server = undefined;
  if (bound !== undefined) {
    bound = undefined;
    if (intake !== undefined) sayEntry({ address: undefined });
  }
  if (closing === undefined) return;
  await new Promise<void>((resolve) => {
    closing.close(() => {
      resolve();
    });
    closing.closeAllConnections();
  });
}
