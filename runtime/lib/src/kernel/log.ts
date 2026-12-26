// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The vocabulary of a copy's log and the rules that read it: the seven
// records as the text of a row spells them, the state a log holds (the
// requests taken and answered here, the requests sent and answered to
// here, the newest mark and what it carries), the two sets the resend
// and the dedup read off that state, the open state a mark carries, and
// the body a replay reads. Pure: no store, no transport, no process.
// The runtime's journal and the model of the proofs follow these rules
// alone, so what the model proves is what the runtime does.

import { freshUUID } from './entropy.js';
import { HOST_AGENT } from './seam.js';
import { encodeJson } from './json.js';
import { storyOf } from '../traces/story.js';
import { isLogType } from './store.js';
import type { LogRow, LogType } from './store.js';

/** How often an unacked record is sent again while any stands. */
export const RESEND_EVERY_MS = 10_000;

/** How long the id of a request nobody waits for is remembered after
 * its sender confirmed the taking, and how long a log with no record
 * of its copy is left before it is retired. */
export const DEAD_LOG_RETENTION_MS = 24 * 60 * 60 * 1000;

/** Retain an acknowledged caller's id for several resend intervals.
 * A confirmed publish uses the longer dead-log retention window. */
export const CLOSED_KEPT_FOR_MS = 60_000;

/** The logical destination of a request: the one copy chosen before
 * the first send and kept by every resend. */
export interface Destination {
  service: string;
  version: string;
  copy: number;
  /** The life the copy runs under, when its record names one: the copy
   * takes a request for its own life alone. */
  life?: string | undefined;
}

/** The name of a copy's log: its inbox name. */
export function logNameOf(destination: Destination): string {
  return `${destination.service}/${destination.version}/${String(destination.copy)}`;
}

/** The copy a log's name spells, when it spells one. */
export function destinationOfLog(log: string): Destination | undefined {
  const parts = log.split('/');
  if (parts.length < 3) return undefined;
  const copy = Number(parts[parts.length - 1]);
  const version = parts[parts.length - 2];
  const service = parts.slice(0, -2).join('/');
  if (!Number.isSafeInteger(copy) || version === undefined || version === '' || service === '')
    return undefined;
  return { service, version, copy };
}

/** The agent a log is of, by its name: whatever stands before the
 * version and the copy. */
export function serviceOfLog(log: string): string {
  const named = destinationOfLog(log);
  if (named === undefined) throw new Error(`the log ${log} names no agent`);
  return named.service;
}

/** The logs of one version's copies, by prefix. */
export function versionLogsPrefix(service: string, version: string): string {
  return `${service}/${version}/`;
}

/** The logs of every copy of a service, by prefix. */
export function serviceLogsPrefix(service: string): string {
  return `${service}/`;
}

/** A request id, minted once by the caller: the call id and sixteen
 * hex digits of the kernel's own randomness. */
export function requestIdFor(callId: string): string {
  return `${callId}:${freshUUID().replaceAll('-', '').slice(0, 16)}`;
}

/** The story a request a log holds is in the traces: its call's handle
 * at the copy the log is named by, the destination its caller chose,
 * and the request's own part. */
export function storyOfLog(log: string, request: string): string {
  const named = destinationOfLog(log);
  return named === undefined ? request : storyOf(named, request);
}

/** The call a request belongs to. */
export function callIdOfRequest(request: string): string {
  const at = request.lastIndexOf(':');
  return at === -1 ? request : request.slice(0, at);
}

/** A failure as a record carries it. */
export interface RecordedError {
  kind: string;
  message: string;
  status?: number;
  body?: unknown;
  stack?: string;
  /** The failure came out of a secret call: whoever reads it back keeps
   * its words out of the records. */
  secret?: true;
  /** The call was cancelled: a replay of a program ends the body at
   * this record, as it was ended live. */
  cancelled?: true;
  /** Refusal before the destination durably took the request. */
  refused?: true;
  /** The version that held the call is replaced: a replay of a program
   * ends the body at this record, as it was ended live. */
  replaced?: true;
  /** The kind the code is handed, where the record's own kind is final:
   * an answer of the road, which stands in the log and reads to the
   * code as the road said it. A final application failure also carries its
   * original kind here when that kind would instruct a transport retry. */
  said?: string;
}

/** What a call came to: its result, or the failure it ended in. */
export type Outcome = { result: unknown } | { error: RecordedError };

/** The outcome as a response record carries it. */
export type ResponseOutcome = Outcome;

/** The caller of a request, for attribution: the agent and the call
 * the calling code ran in and, for a linked module, the host whose
 * journal it wrote. */
interface CallerIdentity {
  agentId: string;
  callId: string;
  hostAgentId?: string | undefined;
  hostCallId?: string | undefined;
  /** The agent a verification form stands for, stated by the two forms
   * alone. */
  target?: string | undefined;
  /** The story the call is a child of in the traces. */
  story?: string | undefined;
  /** The agent a model request made under the call is charged to, and
   * its life. */
  charge?: { agentId: string; life: string } | undefined;
}

/** The interface a request is bound through. */
export interface Binding {
  interface: string;
  sha: string;
}

/** A prepared call requires an exact match. The package digest proves
 * the match at a receiver that predates this check. */
export interface PreparedCall {
  contractHash: string;
  digest: string;
  interface?: string | undefined;
}

// What the caller asked, independently of the chosen copy and request nonce.
export interface CallParameters {
  service: string;
  function: string;
  args?: unknown;
  invalid?: true;
  waits: boolean;
  host?: string;
  bound?: Binding;
  prepared?: PreparedCall;
  key?: string;
  notify?: true;
}

export interface AcceptanceCopy {
  key: string;
  epoch?: number;
  address: { host: string; port: number };
}

export function callParametersOf(sent: RequestSent): CallParameters {
  return {
    service: sent.to.service,
    function: sent.function,
    waits: sent.replyTo !== undefined,
    ...(sent.args === undefined ? {} : { args: sent.args }),
    ...(sent.host === undefined ? {} : { host: sent.host }),
    ...(sent.bound === undefined ? {} : { bound: sent.bound }),
    ...(sent.prepared === undefined ? {} : { prepared: sent.prepared }),
    ...(sent.keyed ? { key: callIdOfRequest(sent.request) } : {}),
    ...(sent.notify ? { notify: true } : {}),
  };
}

/** `request sent`, the caller's: the request as it leaves, written
 * before the post. A request nobody waits for carries no `replyTo`. */
export interface RequestSent {
  keyed?: true;
  /** A reply alone proves acceptance, including before the caller resumes. */
  notify?: AcceptanceCopy;
  /** Carried with an outstanding request at the checkpoint cut. */
  notified?: true;
  request: string;
  parent: string;
  ordinal: number;
  to: Destination;
  /** The host the call was named to, when it was: the copy of the
   * agent on that host alone takes it, so the resend and the sibling
   * road stay on that host and reach no other host's copy. */
  host?: string;
  function: string;
  args?: unknown;
  replyTo?: string;
  caller?: CallerIdentity;
  credentials?: string[];
  bound?: Binding;
  prepared?: PreparedCall;
  at: number;
}

/** `request ack`, the called agent's: the request as it arrived, the caller's
 * inbox in `from` (empty for one nobody waits for). It is the take: the
 * body runs under it, and a replay runs it again from here. */
export interface RequestAck {
  /** The sender confirmed acceptance before this open publish was checkpointed. */
  publishConfirmed?: true;
  /** Folded from a cancellation into an open take at a checkpoint. */
  cancelled?: true;
  request: string;
  from: string;
  function: string;
  args?: unknown;
  replyTo?: string;
  /** For a request nobody waits for, the inbox of the process that
   * sent it: its taking is said there until the sender confirmed it,
   * as an answer is said to its caller. A sender that names none can
   * be told nothing, and is owed nothing once its post was answered. */
  sender?: string;
  caller?: CallerIdentity;
  credentials?: string[];
  bound?: Binding;
  prepared?: PreparedCall;
  /** A pointer, not an acceptance: the log of the live sibling that
   * took the request as its own when it was named to this log and
   * never taken here (a service's road, program.ts), so the next
   * sibling to answer for this log finds the taker's log, where the
   * request's own ack and its answer stand. The newest pointer names
   * the taker. */
  takenBy?: string;
  /** The shape the taker's runtime records a body in: a body is
   * replayed by the changed code of a runtime of that shape alone. A
   * take that names none is of the first shape. */
  shape?: number;
  at: number;
}

/** `response sent`, the called agent's: the body's terminal record, with the
 * caller's inbox the response is posted to (absent for a request nobody
 * waits for, which is posted to nobody). */
export interface ResponseSent {
  /** Replacing a published service call transfers delivery in the
   * same write that ends it here. The normal resend owns this request. */
  forward?: RequestSent;
  request: string;
  outcome: ResponseOutcome;
  /** How many commands the body had asked when it came to this answer
   * by itself: the end of the body's path, which a replay is held to.
   * An answer given from outside the body says none. */
  asked?: number;
  replyTo?: string;
  at: number;
}

/** What a publish, a request nobody waits for, came to: a copy took it
 * (the called agent's ack), or none did, with the failure that ended it. */
export type Acceptance = { accepted: true } | { accepted: false; error: RecordedError };

/** `response ack`, the caller's: the completion of the recorded
 * command. A call's is its outcome; a publish's says whether a copy
 * took it. `request` names the request completed, and is empty for a
 * call that ended for good before it made one. */
export interface ResponseAck {
  /** Only a refusal before destination selection has no request row. */
  call?: CallParameters;
  request: string;
  parent: string;
  ordinal: number;
  outcome: ResponseOutcome | Acceptance;
  at: number;
}

/** What the copy observes of its own: a random draw (one record, the
 * value), a timer in two phases (armed with its due moment, then fired
 * or cleared), an external operation (a write intent where required,
 * then the result or failure), the
 * cancellation it asked for (`cancel`), or consecutive clock samples. */
export interface Observed {
  parent: string;
  ordinal: number;
  kind: 'random' | 'timer' | 'lane' | 'cancel' | 'clock' | 'cancelled' | 'accepted';
  /** A synchronous read must match the site at its operation number. */
  site?: string;
  phase?: 'armed' | 'fired' | 'cleared' | 'started';
  /** Identity committed before an external mutation is dispatched. */
  operationId?: string;
  ask?: unknown;
  answer?: unknown;
  error?: RecordedError;
  at: number;
  /** The place in the code that armed a timer numbered among its
   * body's commands: a replay holds the timer it arms at that number to
   * it, and another timer there is a body off the path of its log. */
  place?: string;
}

// Closed calls expire after a grace period. A publish stays protected
// until the sender confirms it has stopped retrying this request.
export interface Closed {
  request: string;
  expiresAt: number | null;
}

/** What a mark carries of everything a log still remembers: every
 * request acked and not yet answered, every response sent and not yet
 * acked, every request sent and not yet answered, each whole, and the
 * id alone of every request answered a moment ago that is owed to
 * nobody (absent when there is none). */
interface OpenState {
  acked: RequestAck[];
  owed: ResponseSent[];
  sent: RequestSent[];
  closed?: Closed[];
}

/** `checkpoint started`: the mark at the quiet moment. */
export interface CheckpointStarted {
  at: number;
  open: OpenState;
}

/** `checkpoint done`: the archive's name, absent for a logical mark. */
interface CheckpointDone {
  at: number;
  snapshot?: string;
  /** The mark this done completes, by its position: a done written
   * after a newer mark landed names the older mark and completes
   * nothing newer. A done that names none completes the newest mark. */
  mark?: number;
}

/** The mark a done completes, among the marks a log holds: the one it
 * names, or the newest when it names none. Nothing when the named
 * mark is not held (truncated, or never this log's). */
function completed(
  done: CheckpointDone,
  marks: ReadonlyMap<number, CheckpointStarted>,
  newest: number | undefined,
): { seq: number; data: CheckpointStarted } | undefined {
  const seq = done.mark ?? newest;
  if (seq === undefined) return undefined;
  const data = marks.get(seq);
  return data === undefined ? undefined : { seq, data };
}

/** One record, by its type. */
export type LogRecord =
  | { type: 'request sent'; data: RequestSent }
  | { type: 'request ack'; data: RequestAck }
  | { type: 'response sent'; data: ResponseSent }
  | { type: 'response ack'; data: ResponseAck }
  | { type: 'observed'; data: Observed }
  | { type: 'checkpoint started'; data: CheckpointStarted }
  | { type: 'checkpoint done'; data: CheckpointDone };

/** One row of a log as the kernel keeps it: the record at its position. */
export type Entry = LogRecord & { seq: number };

/** The row of a record: its type and its text. */
export function rowOf(record: LogRecord): { type: LogType; text: string } {
  // The row's text is the wire's spelling: bytes as base64, so a value
  // read back from the log is the value a live reply would carry.
  return { type: record.type, text: encodeJson(record.data) };
}

/** A row as an entry; a row whose text is no record is refused. */
export function entryOf(row: LogRow): Entry {
  if (!isLogType(row.type)) throw new Error(`the row ${String(row.seq)} carries no type`);
  let data: unknown;
  try {
    data = JSON.parse(row.text);
  } catch {
    throw new Error(`the row ${String(row.seq)} of type ${row.type} carries no record`);
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data))
    throw new Error(`the row ${String(row.seq)} of type ${row.type} carries no record`);
  return { seq: row.seq, type: row.type, data } as Entry;
}

/** Whether an outcome only says "again": no result of the call. The
 * command that holds the request asks again where it stands. */
export function saysAgain(outcome: ResponseAck['outcome']): boolean {
  const failed = failureIn(outcome);
  return (
    failed !== undefined && (failed.kind === 'retryable' || failed.kind === 'target-unavailable')
  );
}

/** The failure a request ended with, when it ended with one: a call's
 * own error, or what a publish that no copy took was refused with. A
 * result of nothing is spelled as no field, so an end without an error
 * is none. */
export function failureIn(outcome: ResponseAck['outcome']): RecordedError | undefined {
  return 'error' in outcome ? outcome.error : undefined;
}

/** The place of a body's command: its body and its ordinal there. */
export function commandKey(parent: string, ordinal: number): string {
  return `${parent}#${String(ordinal)}`;
}

/** A request this log took: its ack, and its response once answered.
 * One from a mark's open state carries the mark's position. */
export interface Taken {
  ack: RequestAck | undefined;
  ackSeq: number;
  response: ResponseSent | undefined;
  responseSeq: number | undefined;
  /** The ack came from the mark's open state: its history before the
   * mark is the snapshot's. */
  fromMark: boolean;
}

/** A request this log sent: the record, and the caller's ack once the
 * response came. */
export interface Sent {
  sent: RequestSent;
  seq: number;
  ack: ResponseAck | undefined;
  ackSeq: number | undefined;
  /** A later request of the same command stands: this one is resent no
   * more, and its response, should it come, is acked and dropped. */
  superseded: boolean;
}

/** What a log holds, read from its rows at and above the floor. */
export interface LogState {
  /** The newest mark, when one stands: the one a done can follow. */
  mark: { seq: number; data: CheckpointStarted } | undefined;
  /** Whether the newest mark has its done. */
  done: boolean;
  /** The recovery boundary: the newest mark whose done stands, below
   * which the rows are gone or going. A mark without a done (a pause
   * whose snapshot never came) is an orphan: the rows below it stand, and
   * they are read, so nothing of theirs is taken for lost. */
  boundary: { seq: number; data: CheckpointStarted } | undefined;
  /** Every mark the log holds, by its position, for the done that
   * names one. */
  marks: Map<number, CheckpointStarted>;
  /** The requests taken here, by request. */
  taken: Map<string, Taken>;
  /** The requests answered here that the boundary's mark carries by
   * their id alone, each with the moment its retention ends:
   * what it was asked and what it answered are gone, and a post of it
   * that comes late is known. */
  closed: Map<string, number | null>;
  /** The requests sent from here, by request. */
  sent: Map<string, Sent>;
  /** The newest request of each command, by its key. */
  current: Map<string, string>;
}

/** The state of a log from its entries, in order: the newest mark
 * seeds the sets with its open state, and the records after it move
 * them; without a mark every record counts from the start. */
export function stateOf(entries: readonly Entry[]): LogState {
  let mark: LogState['mark'];
  let boundary: LogState['boundary'];
  let done = false;
  const marks = new Map<number, CheckpointStarted>();
  for (const entry of entries) {
    if (entry.type === 'checkpoint started') {
      mark = { seq: entry.seq, data: entry.data };
      marks.set(entry.seq, entry.data);
      done = false;
    } else if (entry.type === 'checkpoint done') {
      // The done completes the mark it names (a done landing after a
      // newer mark completes its own, older one, which the boundary
      // moves to when it is past the boundary standing; the newer mark
      // stays an orphan until its own done), or the newest when it
      // names none.
      const of = completed(entry.data, marks, mark?.seq);
      if (of === undefined) continue;
      if (boundary === undefined || of.seq > boundary.seq) boundary = of;
      if (mark !== undefined && of.seq === mark.seq) done = true;
    }
  }
  const state: LogState = {
    mark,
    done,
    boundary,
    marks,
    taken: new Map(),
    closed: new Map(),
    sent: new Map(),
    current: new Map(),
  };
  if (boundary !== undefined) {
    for (const closed of boundary.data.open.closed ?? [])
      state.closed.set(closed.request, closed.expiresAt ?? null);
    for (const ack of boundary.data.open.acked)
      state.taken.set(ack.request, {
        ack,
        ackSeq: boundary.seq,
        response: undefined,
        responseSeq: undefined,
        fromMark: true,
      });
    for (const owed of boundary.data.open.owed)
      state.taken.set(owed.request, {
        ack: undefined,
        ackSeq: boundary.seq,
        response: owed,
        responseSeq: boundary.seq,
        fromMark: true,
      });
    for (const sent of boundary.data.open.sent) noteSent(state, sent, boundary.seq);
  }
  for (const entry of entries) {
    if (boundary !== undefined && entry.seq <= boundary.seq) continue;
    applyEntry(state, entry);
  }
  return state;
}

/** Moves a state by one entry: what `stateOf` does for each record
 * past the boundary, in order, and what a live journal does as it
 * appends. A done that moves the boundary moves the mark's words here
 * and nothing else: what stood below the new boundary is the mark's
 * open state from there on, which `stateOf` reads from the entries,
 * so whoever applies such a done reads the state again. */
export function applyEntry(state: LogState, entry: Entry): void {
  switch (entry.type) {
    case 'request ack': {
      const known = state.taken.get(entry.data.request);
      // A pointer is replaced by a newer pointer (the taker died between
      // its pointer and its own take, and another sibling took the
      // request) and by an acceptance (the slot came back and took the
      // request as its own); an acceptance is replaced by nothing.
      if (known === undefined || known.ack === undefined || known.ack.takenBy !== undefined)
        state.taken.set(entry.data.request, {
          ack: entry.data,
          ackSeq: entry.seq,
          response: known?.response,
          responseSeq: known?.responseSeq,
          fromMark: false,
        });
      return;
    }
    case 'response sent': {
      const known = state.taken.get(entry.data.request);
      if (known?.response === undefined && entry.data.forward !== undefined)
        noteSent(state, entry.data.forward, entry.seq);
      if (known === undefined)
        state.taken.set(entry.data.request, {
          ack: undefined,
          ackSeq: entry.seq,
          response: entry.data,
          responseSeq: entry.seq,
          fromMark: false,
        });
      else if (known.response === undefined) {
        known.response = entry.data;
        known.responseSeq = entry.seq;
      }
      return;
    }
    case 'request sent':
      noteSent(state, entry.data, entry.seq);
      return;
    case 'response ack': {
      const known = state.sent.get(entry.data.request);
      if (known === undefined) return;
      if (known.ack === undefined) {
        known.ack = entry.data;
        known.ackSeq = entry.seq;
      }
      return;
    }
    case 'checkpoint started':
      state.mark = { seq: entry.seq, data: entry.data };
      state.marks.set(entry.seq, entry.data);
      state.done = false;
      return;
    case 'checkpoint done': {
      const of = completed(entry.data, state.marks, state.mark?.seq);
      if (of === undefined) return;
      if (state.boundary === undefined || of.seq > state.boundary.seq) state.boundary = of;
      if (state.mark !== undefined && of.seq === state.mark.seq) state.done = true;
      return;
    }
    case 'observed': {
      if (entry.data.kind === 'accepted') {
        const request = state.current.get(commandKey(entry.data.parent, entry.data.ordinal));
        const sent = request === undefined ? undefined : state.sent.get(request);
        if (sent) sent.sent = { ...sent.sent, notified: true };
      }
      if (entry.data.kind === 'cancelled') {
        const take = state.taken.get(entry.data.parent);
        if (take?.ack !== undefined && take.response === undefined)
          take.ack = { ...take.ack, cancelled: true };
      }
      return;
    }
  }
}

function noteSent(state: LogState, sent: RequestSent, seq: number): void {
  const key = commandKey(sent.parent, sent.ordinal);
  const before = state.current.get(key);
  if (before !== undefined && before !== sent.request) {
    const earlier = state.sent.get(before);
    if (earlier !== undefined) earlier.superseded = true;
  }
  state.current.set(key, sent.request);
  const known = state.sent.get(sent.request);
  if (known === undefined)
    state.sent.set(sent.request, {
      sent,
      seq,
      ack: undefined,
      ackSeq: undefined,
      superseded: false,
    });
}

// A durable request remains owed until acknowledged. The parent's
// lifetime controls local delivery, not the outgoing WAL.
function stillUnacked(entry: Sent): boolean {
  return entry.ack === undefined && !entry.superseded;
}

/** Whether a response is still posted: a caller named, and its ack not
 * heard. AN ANSWER IS OWED UNTIL ITS CALLER HAS IT, for as long as that
 * takes: the copy holds it and posts it again, and its log keeps it. */
function stillOwed(response: ResponseSent | undefined, acked: Heard): response is ResponseSent {
  if (response === undefined || acked.has(response.request)) return false;
  return response.replyTo !== undefined;
}

/** THE UNACKED, the requests' half: every request sent with no
 * response ack, the newest of its command. */
export function unackedRequests(state: LogState): RequestSent[] {
  const due: RequestSent[] = [];
  for (const entry of state.sent.values()) if (stillUnacked(entry)) due.push(entry.sent);
  return due;
}

/** Whether one request is among THE UNACKED now. */
export function requestUnacked(state: LogState, request: string): boolean {
  const entry = state.sent.get(request);
  return entry !== undefined && stillUnacked(entry);
}

/** The responses whose caller's ack was heard, each with the moment it
 * was heard: what a process remembers of the acks, in memory. */
export type Heard = ReadonlyMap<string, number>;

/** THE UNACKED, the responses' half: every response sent whose caller's
 * ack was not heard (`acked` holds the ones heard, in memory). */
export function owedResponses(state: LogState, acked: Heard): ResponseSent[] {
  const owed: ResponseSent[] = [];
  for (const entry of state.taken.values())
    if (stillOwed(entry.response, acked)) owed.push(entry.response);
  return owed;
}

/** Whether the response of one request is among THE UNACKED now. */
export function responseOwed(state: LogState, acked: Heard, request: string): boolean {
  return stillOwed(state.taken.get(request)?.response, acked);
}

/** WHAT A LOG KNOWS OF A REQUEST, read one way by whoever is posted
 * it, of the copy's own log and of every log it answers for: answered
 * (its response stands), taken (its body not answered yet), a pointer
 * (a sibling took it as its own, and that sibling's log answers), or
 * closed (answered a moment ago and owed to nobody, the mark carrying
 * its id alone). A log that knows a request runs nothing for a post of
 * it. */
export type Known =
  | { as: 'answered'; response: ResponseSent }
  | { as: 'taken'; ack: RequestAck }
  | { as: 'pointer'; takenBy: string }
  | { as: 'closed' };

/** What a log's state knows of a request; nothing for one it never
 * saw, or knows no more. */
export function knownOf(state: LogState, request: string): Known | undefined {
  const taken = state.taken.get(request);
  if (taken?.response !== undefined) return { as: 'answered', response: taken.response };
  const ack = taken?.ack;
  if (ack !== undefined)
    return ack.takenBy === undefined
      ? { as: 'taken', ack }
      : { as: 'pointer', takenBy: ack.takenBy };
  return state.closed.has(request) ? { as: 'closed' } : undefined;
}

/** THE OPEN STATE A MARK CARRIES IS WHAT THE LOG REMEMBERS FROM THE
 * MARK ON, and nothing is remembered beside it. Every request acked
 * and not answered, and every request sent and not answered, the
 * newest of its command, each whole. Of a request answered: its
 * response whole while its caller is owed it (a caller named, its ack
 * not heard), for as long as that takes. A caller's acknowledgement
 * starts the short retention for a
 * closed id. A publish stays until its sender confirms acceptance,
 * plus a day for delayed posts. Losing a confirmation only delays GC. */
export function openOf(state: LogState, acked: Heard, now: number): OpenState {
  const open: OpenState = { acked: [], owed: [], sent: [] };
  const closed: Closed[] = [];
  function remember(request: string, expiresAt: number | null): void {
    if (expiresAt === null || now < expiresAt) closed.push({ request, expiresAt });
  }
  for (const [request, expiresAt] of state.closed) {
    const heard = acked.get(request);
    remember(request, expiresAt ?? (heard === undefined ? null : heard + DEAD_LOG_RETENTION_MS));
  }
  for (const entry of state.taken.values()) {
    const response = entry.response;
    if (response === undefined) {
      const ack = entry.ack;
      if (ack)
        open.acked.push(
          ack.replyTo === undefined && acked.has(ack.request)
            ? { ...ack, publishConfirmed: true }
            : ack,
        );

      continue;
    }
    const heard = acked.get(response.request);
    if (response.replyTo === undefined) {
      const confirmed = entry.ack?.publishConfirmed || heard !== undefined;
      remember(
        response.request,
        confirmed ? Math.max(response.at, heard ?? 0) + DEAD_LOG_RETENTION_MS : null,
      );
    } else if (heard !== undefined) {
      remember(response.request, heard + CLOSED_KEPT_FOR_MS);
    } else open.owed.push(response);
  }
  if (closed.length > 0) open.closed = closed;
  open.sent = unackedRequests(state);
  return open;
}

/** How a fresh process meets each request its log took and never
 * answered: run again from its records (the ack and its pairs are in
 * the tail), continued by the snapshot when the record names one, or lost
 * with the snapshot when its history lay in the snapshot alone. */
export type Recovery = 'run' | 'continued' | 'lost';

export function recoveryOf(taken: Taken, snapshotHeld: boolean): Recovery {
  if (taken.response !== undefined) return 'continued';
  if (!taken.fromMark) return 'run';
  return snapshotHeld ? 'continued' : 'lost';
}

/** The words a request gets when its history lay in a snapshot that is
 * gone. */
export function lostSnapshotWords(service: string, functionName: string, request: string): string {
  return `the history of ${service}/${functionName} ${callIdOfRequest(request)} is continued by a snapshot that is gone: the call is lost`;
}

/** The words a job's call gets when the process running it died
 * mid-body. */
export function deadJobWords(agentId: string, functionName: string, request: string): string {
  return `the process running "${functionName}" of ${agentId} ended before it answered (call ${callIdOfRequest(request)}); a job's call is not run again`;
}

export function cancelledOutcome(request: string, service: string, fn: string): RecordedError {
  return {
    kind: 'terminal',
    message: `the call ${callIdOfRequest(request)} of ${service}/${fn} was cancelled`,
    cancelled: true,
  };
}

/** The words a call that waited on a replaced version's memory is
 * answered with: a service's request taken and never answered by a
 * copy that is gone, or by a version that drained. */
export function replacedWords(service: string, request: string): string {
  return `the version of ${service} that held the call ${callIdOfRequest(request)} is replaced: the caller asks the newer one`;
}

/** The answer of a call that waited on a replaced version's memory, as
 * a record carries it: it says again, so its caller asks the newer
 * version, and it says what it is by its own mark. The words are for
 * whoever reads them, and no decision rests on them. */
export function replacedOutcome(service: string, request: string): RecordedError {
  return { kind: 'retryable', message: replacedWords(service, request), replaced: true };
}

/** Whether a recorded failure is the answer of a replaced version: by
 * its mark, or, for a record written before the mark was, by the words
 * such a record was written with. Those words are kept here as they
 * were then, apart from the ones written today, so a change of
 * today's reads no older record another way. */
export function saysReplaced(error: RecordedError, service: string, request: string): boolean {
  if (error.replaced === true) return true;
  return (
    error.kind === 'retryable' &&
    error.message ===
      `the version of ${service} that held the call ${callIdOfRequest(request)} is replaced: the caller asks the newer one`
  );
}

/** WHAT A LOG HOLDS FOR ITS COPY, in three counts. `taken`: the
 * requests acked here and not answered (a pointer to a taker's log is
 * none of this log's). `unconfirmed`: the answers whose caller has not
 * said it has them, and the requests nobody waits for whose sender has
 * not said it knows they were taken, what is owed to a host's job
 * aside. `sent`: the requests sent from
 * here that nobody acknowledged, a word named to a host aside. A copy whose logs hold none of the
 * three owes nobody anything. */
export function holdingOf(
  state: LogState,
  acked: Heard,
): { taken: number; unconfirmed: number; sent: number } {
  let taken = 0;
  let unconfirmed = 0;
  for (const entry of state.taken.values()) {
    if (heldTaken(entry)) taken += 1;
    else if (heldUnconfirmed(entry, acked)) unconfirmed += 1;
  }
  let sent = 0;
  for (const entry of state.sent.values()) if (heldSent(entry)) sent += 1;
  return { taken, unconfirmed, sent };
}

/** Whether a request taken here is held as taken: acked here as this
 * log's own and not answered. */
function heldTaken(entry: Taken): boolean {
  return entry.response === undefined && entry.ack !== undefined && entry.ack.takenBy === undefined;
}

/** Whether a request answered here is held as unconfirmed: its answer,
 * or its taking where nobody waits for it, is owed to somebody who has
 * not confirmed it, a host's job aside. */
function heldUnconfirmed(entry: Taken, acked: Heard): boolean {
  const { ack, response } = entry;
  if (response === undefined) return false;
  if (response.replyTo === undefined)
    return takingUnconfirmed(entry, acked) && !ofHostJob(ack?.sender);
  return !acked.has(response.request) && !ofHostJob(response.replyTo);
}

/** Whether a request sent from here is held: nobody acknowledged it,
 * and it is named to no host. A request named to a host is the plane's
 * own word to that host's job, told again at every pass of the
 * controller: a host that is gone never takes it, and a copy that
 * waited for it would never leave. */
function heldSent(entry: Sent): boolean {
  return stillUnacked(entry) && entry.sent.host === undefined;
}

/** WHAT A LOG HOLDS, KEPT AS THE LOG MOVES: the three counts of
 * `holdingOf`, kept beside the log's state by whoever holds the state
 * and the acks heard. A log that is never cut keeps every request it
 * ever took, a process that opens one has heard no ack of what stands
 * in it, and a copy asks what it holds at every change of its books:
 * so the counts are moved by what moves them and read at no cost,
 * where a walk over the log costs its whole length at every ask.
 *
 * What a request taken here counts for changes with a record of that
 * request (its ack, its answer) and with the ack heard of its answer,
 * and with nothing else; whoever writes either says so here. A request
 * sent from here counts until it is acknowledged or a later request of
 * its command stands, both for good, so the ones that still count are
 * looked at again at each ask and let go there. A state read again
 * from its entries starts the counts again. */
export class LogHolding {
  /** The requests taken here that count now: as taken, or as unconfirmed. */
  private readonly counted = new Map<string, 'taken' | 'unconfirmed'>();
  private taken = 0;
  private unconfirmed = 0;
  /** The requests sent from here that may still count. */
  private readonly sent = new Set<string>();

  /** Starts again from a state and the acks heard: every request the
   * state holds is counted anew. */
  startFrom(state: LogState, acked: Heard): void {
    this.counted.clear();
    this.taken = 0;
    this.unconfirmed = 0;
    this.sent.clear();
    for (const request of state.taken.keys()) this.recount(state, acked, request);
    for (const request of state.sent.keys()) this.sent.add(request);
  }

  /** An entry moved the state: the requests it speaks of are counted anew. */
  note(state: LogState, acked: Heard, entry: Entry): void {
    if (entry.type === 'request ack') this.recount(state, acked, entry.data.request);
    else if (entry.type === 'response sent') {
      this.recount(state, acked, entry.data.request);
      if (entry.data.forward !== undefined) this.sent.add(entry.data.forward.request);
    } else if (entry.type === 'request sent') this.sent.add(entry.data.request);
  }

  /** The ack of a request's answer was heard: the request is counted anew. */
  heard(state: LogState, acked: Heard, request: string): void {
    this.recount(state, acked, request);
  }

  /** What the log holds for its copy now. */
  holding(state: LogState): { taken: number; unconfirmed: number; sent: number } {
    let sent = 0;
    for (const request of this.sent) {
      const entry = state.sent.get(request);
      if (entry === undefined || !stillUnacked(entry)) this.sent.delete(request);
      else if (heldSent(entry)) sent += 1;
    }
    return { taken: this.taken, unconfirmed: this.unconfirmed, sent };
  }

  private recount(state: LogState, acked: Heard, request: string): void {
    const entry = state.taken.get(request);
    const now =
      entry === undefined
        ? undefined
        : heldTaken(entry)
          ? 'taken'
          : heldUnconfirmed(entry, acked)
            ? 'unconfirmed'
            : undefined;
    const before = this.counted.get(request);
    if (before === now) return;
    if (before === 'taken') this.taken -= 1;
    else if (before === 'unconfirmed') this.unconfirmed -= 1;
    if (now === 'taken') this.taken += 1;
    else if (now === 'unconfirmed') this.unconfirmed += 1;
    if (now === undefined) this.counted.delete(request);
    else this.counted.set(request, now);
  }
}

/** Whether an inbox is a host job's copy's. WHAT IS OWED TO A HOST'S JOB
 * IS SAID AGAIN AND IS NOT HELD: its words are the plane's own, said
 * again as they stand, and its record never leaves its host, so a copy
 * that waited for the job of a host that left the plane would never
 * leave. */
function ofHostJob(inbox: string | undefined): boolean {
  return inbox?.startsWith(`${HOST_AGENT}/`) === true;
}

/** Whether the taking of a request nobody waits for is still to be
 * confirmed: it ran to its end, its sender named an inbox, and neither
 * a mark nor this process heard the sender's confirmation. */
function takingUnconfirmed(entry: Taken, acked: Heard): boolean {
  const { ack, response } = entry;
  if (ack === undefined || response === undefined || response.replyTo !== undefined) return false;
  if (ack.sender === undefined) return false;
  return ack.publishConfirmed !== true && !acked.has(response.request);
}

/** THE TAKINGS TO CONFIRM: for each request nobody waits for whose
 * sender has not confirmed that it knows of the taking, the request and
 * the sender's inbox. The copy says the taking there until the sender
 * has it, or is owed nothing. */
export function unconfirmedTakings(
  state: LogState,
  acked: Heard,
): { request: string; sender: string }[] {
  const takings: { request: string; sender: string }[] = [];
  for (const entry of state.taken.values()) {
    const sender = entry.ack?.sender;
    if (sender !== undefined && entry.ack !== undefined && takingUnconfirmed(entry, acked))
      takings.push({ request: entry.ack.request, sender });
  }
  return takings;
}

/** Whether a log holds work unfinished: a request taken and not
 * answered (a pointer to a taker's log is not work of this log's), or
 * an unacknowledged outgoing request. */
export function unfinishedWork(state: LogState): boolean {
  for (const taken of state.taken.values())
    if (taken.ack !== undefined && taken.ack.takenBy === undefined && taken.response === undefined)
      return true;
  return unackedRequests(state).length > 0;
}
