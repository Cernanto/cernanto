// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// A copy's journal: its log as the process holds it, and the replay
// engine over it. The log is one table the copy owns by a grant
// (log.ts, store.ts): every record this process writes is
// appended under the head, serialized, write-ahead, and refused for
// good once another process owns the log. The journal keeps the state
// the records make (the requests taken and answered here, the
// requests sent and answered to here, the newest mark), the two sets
// the resend and the dedup read off it, and the open state a mark
// carries.
//
// WHAT THE JOURNAL REMEMBERS OF ITS LOG IS WHAT THE ROWS SAY. A record
// enters the memory as the reading of the row it was written as, never
// as the object the code handed over, and whatever is sent of it is
// sent from that reading. A value that leaves the journal for the code
// (a command settled from its record) is a reading of the code's own,
// so the code that changes what it was handed changes no history. And
// when a done completes a mark, the memory is read again from the
// mark, as a process opening the log then would read it: of the
// records below, the journal and its engine keep those of the bodies
// still active here, which the snapshot holds and the log no longer does.
//
// The code's durable operations are commands, numbered in the order the
// code creates them inside one body (the lane named by the request the
// body runs under; the program's own takes in the root lane). A command
// that must be durable before it acts (a call, a timer) writes its
// creation record (`request sent`, `observed armed`) and every command
// writes a completion (`response ack`, `observed`, `request ack` for a
// take, `response sent` for a body's answer) when it settles. Replay
// drives the same code over the recorded history inside a scope: a
// service's program replays every body in the one order the records
// have, since its bodies share its memory; a task's or a worker's body
// replays alone from its own records. A command the code creates is
// matched to its ordinal's records, completions are released in the
// recorded order and one per macrotask so races settle as they did
// live, and a command the history never completed becomes live again
// only once every recorded completion has been released: the wait for
// a request's response (which the resend keeps posting), the re-arming
// of a timer from its due moment. A request whose response said
// "again" is a closed pair: the next attempt creates the command anew,
// under a new request.

import { debuglog } from 'node:util';
import { setImmediate as nextTurn } from 'node:timers/promises';

import {
  CernantoError,
  errorWords,
  isRoadAnswer,
  isSecretFailure,
  markRoadAnswer,
  markSecretFailure,
} from '../language/errors.js';
import { wallElapsedMs, wallNowMs } from './clock.js';
import { repeatsAttempt, planeStore, storeTrouble } from './connection.js';
import { crashAt } from './faults.js';
import type { FaultPoint } from './faults.js';
import { LEASE_MS, processFacts } from './facts.js';
import { noteIdleChange } from './idle-signal.js';
import { readingOf } from './json.js';
import { attemptEnded, sleepMs } from './lifetime.js';
import {
  applyEntry,
  callIdOfRequest,
  commandKey,
  entryOf,
  knownOf,
  openOf,
  owedResponses,
  requestUnacked,
  responseOwed,
  rowOf,
  saysAgain,
  serviceOfLog,
  stateOf,
  unackedRequests,
} from './log.js';
import type {
  CheckpointStarted,
  Entry,
  Known,
  LogRecord,
  LogState,
  RecordedError,
  RequestAck,
  RequestSent,
  ResponseAck,
  ResponseSent,
  Sent,
  Taken,
} from './log.js';
import { logRefused } from './store.js';
import type { LogHead, Logs, Store } from './store.js';
import { kernelSay } from '../traces/observe.js';

export type { RecordedError } from './log.js';

const debug = debuglog('cernanto-journal');

/** A thrown value as a record carries it. */
export function recordedError(error: unknown): RecordedError {
  const kind =
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { kind?: unknown }).kind === 'string'
      ? (error as { kind: string }).kind
      : 'terminal';
  const message = errorWords(error);
  const status = (error as { status?: unknown } | null)?.status;
  const body = (error as { body?: unknown } | null)?.body;
  // An answer of the road stands in the log: its record's kind is
  // final, and the kind the code reads is kept beside it.
  const answer = isRoadAnswer(error) && (kind === 'retryable' || kind === 'target-unavailable');
  return {
    kind: answer ? 'terminal' : kind,
    message,
    ...(answer ? { said: kind } : {}),
    ...(typeof status === 'number' ? { status } : {}),
    ...(body === undefined ? {} : { body }),
    ...(error instanceof Error && error.stack !== undefined ? { stack: error.stack } : {}),
    ...(isSecretFailure(error) ? { secret: true as const } : {}),
  };
}

/** A recorded failure back as an error the code can catch, with its
 * kind and its declared answer on it. */
export function errorFromRecord(recorded: RecordedError): Error {
  const kinds = new Set([
    'terminal',
    'retryable',
    'judgment-inconclusive',
    'contract-violation',
    'target-unavailable',
  ]);
  // An answer of the road reads to the code as the road said it.
  const said = recorded.said !== undefined && kinds.has(recorded.said) ? recorded.said : undefined;
  const error = new CernantoError({
    kind: (said ??
      (kinds.has(recorded.kind) ? recorded.kind : 'terminal')) as CernantoError['kind'],
    message: recorded.message,
    ...(recorded.status === undefined
      ? {}
      : {
          details: {
            status: recorded.status,
            ...(recorded.body === undefined ? {} : { body: recorded.body }),
          },
        }),
  });
  if (recorded.status !== undefined) {
    Object.assign(error, {
      status: recorded.status,
      ...(recorded.body === undefined ? {} : { body: recorded.body }),
    });
  }
  if (recorded.secret === true) markSecretFailure(error);
  if (said !== undefined) markRoadAnswer(error);
  return error;
}

/** How long a write is asked again through the store's own trouble
 * before it is one of unknown outcome: three leases of the copy's
 * holding (the plane's lease where no holding names one). */
const UNCONFIRMED_PATIENCE_LEASES = 3;

function unconfirmedPatienceMs(): number {
  return UNCONFIRMED_PATIENCE_LEASES * (processFacts().holder?.leaseMs ?? LEASE_MS);
}

/** How many records every journal of this process appended so far,
 * and their bytes: the bound's units. */
let appendsCount = 0;
let appendsBytes = 0;

export function journalAppendBytes(): number {
  return appendsBytes;
}
export function journalAppends(): number {
  return appendsCount;
}

/** What an append to a journal that ended fails with: the log is no
 * longer this process's to write (another process owns it, or this
 * process let it go), so the body it belongs to is cut, never retried
 * here. */
function journalEnded(log: string, words: string): CernantoError {
  return new CernantoError({
    kind: 'retryable',
    message: `the log ${log} is no longer this process's to write: ${words}`,
    details: { fenced: true },
  });
}

/** The error that ends a process whose log another process owns. */
function fencedByOwner(log: string, words: string): CernantoError {
  return new CernantoError({
    kind: 'retryable',
    message: `another process owns the log ${log}; this one stops: ${words}`,
    details: { fenced: true, newerHolder: true },
  });
}

/** Whether an error says another process owns the log it was writing:
 * a refusal that stands, never asked again. */
export function newerHolderOwns(error: unknown): boolean {
  return error instanceof CernantoError && error.details?.['newerHolder'] === true;
}

/** What a logical mark fails with when a body is active in the chain's
 * turn: a take that landed since the look would stand below the mark
 * with no snapshot to continue it. */
function markDeclined(active: number): CernantoError {
  return new CernantoError({
    kind: 'retryable',
    message: `the mark is declined: ${String(active)} ${active === 1 ? 'body is' : 'bodies are'} active`,
  });
}

/** What a response ack's creator throws when a delivery that landed
 * meanwhile acked the response: nothing is written. */
function ackedMeanwhile(): CernantoError {
  return new CernantoError({
    kind: 'retryable',
    message: 'the response was acked meanwhile',
    details: { ackedMeanwhile: true },
  });
}

function isAckedMeanwhile(error: unknown): boolean {
  return error instanceof CernantoError && error.details?.['ackedMeanwhile'] === true;
}

/** What a served process does with a write of unknown outcome: the
 * kernel retires the process, so the next life reads the log as it
 * stands (a response that landed is posted again, a take that never
 * landed is met anew) where this one can neither read nor write it. */
let unsureListener: ((log: string, cause: string) => void) | undefined;

export function onUnsureWrite(listener: ((log: string, cause: string) => void) | undefined): void {
  unsureListener = listener;
}

/** What a command of a body ended by its recorded answer fails with:
 * the body's code runs no further, since the life that answered never
 * reached this command and the memory is rebuilt as that life left it. */
function endedByHistory(): CernantoError {
  return new CernantoError({
    kind: 'retryable',
    message: 'this call ended in the life that answered it: the record is its answer',
    details: { endedByHistory: true },
  });
}

/** Whether a failure is a body's end by its recorded answer. */
export function endedByRecordedAnswer(error: unknown): boolean {
  return error instanceof CernantoError && error.details?.['endedByHistory'] === true;
}

/** A settled command: its answer, whether it came from the journal (a
 * replay) or from the world, and the ordinal it ran under. */
export interface Settled<Done> {
  done: Done;
  replayed: boolean;
  ordinal: number;
}

/** What a command declares. */
export interface JournalCommand<Done> {
  /** The kind names the records: a `call` (request sent, response ack),
   * a `lane` operation, a `timer` (armed, then fired or cleared), a
   * `cancel`, a program's `take` (request ack) and a body's `answered`
   * (response sent). */
  kind: 'call' | 'lane' | 'timer' | 'cancel' | 'take' | 'answered';
  /** The words compared on replay beside the kind (a call's target, a
   * lane's label). */
  label?: string;
  /** A timer's code site: its records in a lane of their own under the
   * body's, matched by their order at that site alone. */
  site?: string;
  /** Mints the creation record the first time the command runs, from
   * the ordinal (a call chooses its destination first); a replay hands
   * the recorded one back instead. A making that fails for good is the
   * command's failure, kept by `failure` like a run's. A command
   * asked again is handed the request of its own that the road closed,
   * as the log holds it, so that it asks what it asked. The signal
   * ends the making, as it ends the run, when a record lands that the
   * command goes on from: a word that closed a request of its place,
   * another life's answer. */
  creation?: (
    ordinal: number,
    closed?: ClosedRequest,
    signal?: AbortSignal,
  ) => LogRecord | Promise<LogRecord>;
  /** Settles the command in the world; the signal ends it when the
   * body's attempt does. A failure that says again stays out of the
   * journal: whoever asks the command tries its run again where it
   * stands, and one that reaches the journal all the same rejects the
   * command and leaves no record. */
  run: (creation: Entry | undefined, signal: AbortSignal) => Promise<Done>;
  /** The record of a failure for good of the command, when the kind
   * keeps one: of its run (a lane operation the world refused, a call
   * nobody waits for that a copy refused) or of the making of its
   * creation (a call whose agent was gone before a request was made).
   * A replay then fails the command from the record instead of running
   * it again. Handed the creation that stands for the command, when
   * one does, so the record names the request it ends. Nothing when
   * the failure is no end of the command (its body's own end). A
   * retryable failure and an attempt's end record nothing. */
  failure?: (error: unknown, ordinal: number, creation: Entry | undefined) => LogRecord | undefined;
  /** The completion as the journal keeps it; nothing when the answer
   * is recorded by another road already (a call's response ack, which
   * the desk records as it takes the response) or records nothing (a
   * take at a drain). Handed the creation that stands for the command,
   * when one does, so the record names the request it completes. */
  completion: (done: Done, ordinal: number, creation: Entry | undefined) => LogRecord | undefined;
  /** The answer from a recorded completion; throws for a recorded
   * failure. The completion is handed as a reading of its own, so the
   * answer made from it may go to the code as it is. The creation that
   * stands for the command comes beside it, the journal's own entry,
   * to be read and never handed on. */
  settle: (entry: Entry, creation: Entry | undefined) => Done;
  /** Called once the completion is in the journal, with it. */
  recorded?: (entry: Entry) => void;
  /** Whether a record that closed the command's request has the
   * command ask again where it stands: the road's word that the
   * version which held a call is replaced. The command then makes its
   * request anew at its place, and the code that waits for it hears
   * nothing. */
  again?: (closing: Entry) => boolean;
  /** The end of the body that asks the command, where the body can end
   * while its scope's attempt goes on: a service's call, cancelled or
   * ended while the program serves the others. An ended body's command
   * writes nothing more. */
  ends?: AbortSignal;
}

/** What the facade's backend needs of a journal: one lane of it. */
export interface CommandJournal {
  readonly log: string;
  readonly lane: string;
  command<Done>(asked: JournalCommand<Done>): Promise<Settled<Done>>;
  /** The call id of the lane's command at an ordinal: the body's own
   * call id and the ordinal, replay-stable. */
  callIdFor(ordinal: number): string;
  isReplaying(): boolean;
  /** One synchronous observation (a random draw of the agent's own
   * code): recorded as its value in a soft lane named by the draw's
   * code site, answered from the record on replay. */
  observe<T extends string | number>(live: () => T, site?: string): T;
  /** Resolves once the log holds every draw made live so far, and
   * rejects when one of them did not land: what a linked module's call
   * waits on before the module runs, so a draw it is handed stands in
   * the log before the module acts on it. */
  drawsLanded(): Promise<void>;
  /** The moment the code's clock reads while this lane's history
   * replays; undefined once the lane's code is live. */
  replayMoment(): number | undefined;
}

interface Pending {
  lane: string;
  created: number;
  ordinal: number;
  command: JournalCommand<unknown>;
  resolve: (settled: Settled<unknown>) => void;
  reject: (error: unknown) => void;
  activated: boolean;
  attempt: number;
  signal: AbortSignal;
  /** The run's own end, and the making's: a completion of the command
   * that landed from elsewhere (another life's record, taken in at a
   * resume), after which the run has nothing left to do and the
   * command settles from the record; a word that closed a request of
   * its place, after which it makes its request anew. */
  own: AbortController;
  letGo?: boolean;
  /** A record closed the command's request with a word the command
   * asks again for: its run is over, and it makes its request anew. */
  again?: boolean;
}

/** What an append's creator throws when the record it would write
 * stands already (another attempt's, or another life's taken in at a
 * resume): the command goes on from the standing record. */
class RecordStands extends Error {
  readonly entry: Entry;

  constructor(entry: Entry) {
    super('the record stands already');
    this.name = 'RecordStands';
    this.entry = entry;
  }
}

/** What an append's creator throws when the request it would write was
 * made from another closed request than the one the log holds for the
 * command's place now (a first life's, taken in at a resume while this
 * one chose its copy): the command makes its request anew, from that
 * one. */
class MadeFromAnother extends Error {
  constructor() {
    super('the request was made from another than the log holds');
    this.name = 'MadeFromAnother';
  }
}

interface Slot {
  creation?: Entry | undefined;
  completion?: Entry | undefined;
  /** The request the slot's pair is of, for a call. */
  request?: string | undefined;
}

/** A command's request that the road closed with a word that only says
 * again: the request as the log holds it, the last of them, and how
 * many of the command's requests ended so. What the log says, so a
 * command that is asked again asks what it asked (the arguments its
 * record holds, the life its first request was of), in the process
 * that heard the word or in the next. */
export interface ClosedRequest {
  creation: Entry;
  times: number;
}

/** One record's place in the engine: its key (the lane and the ordinal
 * there), whether it is a creation, and the request it is of. */
interface Placed {
  key: string;
  lane: string;
  ordinal: number;
  creation: boolean;
  request?: string;
}

/** The lane of a soft record: the body's lane and the site. */
function softLane(mainLane: string, kind: 't' | 'd', site: string): string {
  return `${mainLane}|${kind}:${site}`;
}

function isSoftLane(lane: string): boolean {
  return lane.includes('|t:') || lane.includes('|d:');
}

/** The main lane a soft lane belongs to (itself for a main lane). */
function mainLaneOf(lane: string): string {
  const at = lane.indexOf('|');
  return at === -1 ? lane : lane.slice(0, at);
}

function laneKey(lane: string, ordinal: number): string {
  return `${lane}#${String(ordinal)}`;
}

/** The root lane: the program's own takes. */
export const ROOT_LANE = '';

/** The key of a body's answer in its lane. */
function answeredKey(request: string): string {
  return `${request}#answered`;
}

/** The key a command that waits stands under: a body's answer under
 * its lane's own, every other command under its lane and its place.
 * Whoever takes a waiting command up later (the line, once the history
 * ended) finds it under the key it was asked under. */
function keyOfPending(pending: Pending): string {
  return pending.command.kind === 'answered'
    ? answeredKey(mainLaneOf(pending.lane))
    : laneKey(pending.lane, pending.ordinal);
}

/** The scope of a replay: the lanes replayed together under one
 * attempt, with one pump releasing their records in the recorded
 * order. A service's program is one scope over every lane; a task's or
 * a worker's body is a scope of its own. */
class Scope {
  readonly journal: Journal;
  readonly name: string;
  /** The scope starts live, past the records that stand: a program
   * whose memory was in a snapshot that is gone begins anew, and
   * replays nothing of the history the lost memory continued. */
  liveFromStart = false;
  /** Whether an entry belongs to this scope. */
  private readonly owns: (entry: Entry) => boolean;
  private attempt = 0;
  private attemptSignal: AbortSignal = new AbortController().signal;
  private onDiverge: ((error: Error) => void) | undefined;
  diverged: Error | undefined;
  private readonly counters = new Map<string, number>();
  private created = 0;
  private readonly pending = new Map<string, Pending>();
  private byOrdinal = new Map<string, Slot>();
  private releases: Entry[] = [];
  private releaseIndex = 0;
  private mainReleasesLeft = 0;
  private readonly consumed = new Set<string>();
  private openCreations = new Map<string, Entry>();
  private closedRequests = new Map<string, ClosedRequest>();
  private readonly mainLive = new Set<string>();
  /** The lanes whose bodies this attempt has in hand: the body's take
   * was placed, in the history the attempt began with or as it landed
   * here, and the body's answer is not asked for yet. A record of any
   * other lane is nobody's on this attempt: its body is over (its
   * answer was asked for, so its code asks for nothing more, whatever
   * its lane counted), or the attempt never had it (a program that
   * began anew past a lost snapshot ended it in words; its take left at
   * a cut). */
  private readonly bodies = new Set<string>();
  /** The record of a body's answer at which the line had the body
   * ended: the program is asked once for a record. */
  private endedAt: Entry | undefined;
  private readonly deferred: Pending[] = [];
  /** The lanes that run again on this attempt: let go for good, their
   * commands counted from the first again. */
  private readonly again = new Set<string>();
  /** The recorded completions each lane that runs again is answered
   * from, in their order, and the lanes being handed theirs now. */
  private readonly relived = new Map<string, Entry[]>();
  private readonly reliving = new Set<string>();
  private pumping = false;
  private releasedAtWall = 0;
  private clockBase: number | undefined;
  private lastResumeAt: number | undefined;
  private takes = 0;
  /** The appends of the draws this attempt made live, one after the
   * other: settled once the log holds every one of them. */
  private drawn: Promise<void> = Promise.resolve();
  /** The moment the scope's history begins: the replay clock's base. */
  private readonly startedAt: number | undefined;

  constructor(
    journal: Journal,
    name: string,
    owns: (entry: Entry) => boolean,
    startedAt: number | undefined,
  ) {
    this.journal = journal;
    this.name = name;
    this.owns = owns;
    this.startedAt = startedAt;
  }

  get attemptUnderWay(): number {
    return this.attempt;
  }

  /** The place of an entry in this scope's engine; nothing for a record
   * of the log's own (a mark). The takes are numbered as they are met,
   * in order. */
  private place(entry: Entry, count: { takes: number }): Placed | undefined {
    switch (entry.type) {
      case 'request sent':
        return {
          key: commandKey(entry.data.parent, entry.data.ordinal),
          lane: entry.data.parent,
          ordinal: entry.data.ordinal,
          creation: true,
          request: entry.data.request,
        };
      case 'response ack':
        return {
          key: commandKey(entry.data.parent, entry.data.ordinal),
          lane: entry.data.parent,
          ordinal: entry.data.ordinal,
          creation: false,
          request: entry.data.request,
        };
      case 'observed': {
        const lane =
          entry.data.site === undefined
            ? entry.data.parent
            : softLane(
                entry.data.parent,
                entry.data.kind === 'random' ? 'd' : 't',
                entry.data.site,
              );
        return {
          key: laneKey(lane, entry.data.ordinal),
          lane,
          ordinal: entry.data.ordinal,
          creation: entry.data.phase === 'armed',
        };
      }
      case 'request ack': {
        // The take is the program's command: a body's scope reads its
        // own ack as nothing to release. A pointer (the request taken as
        // its own by a sibling while this slot was gone, program.ts) is
        // no take of this program's: nothing of it runs here.
        if (this.name !== ROOT_LANE || entry.data.takenBy !== undefined) return undefined;
        count.takes += 1;
        noteTakeOrdinal(entry, count.takes);
        return {
          key: laneKey(ROOT_LANE, count.takes),
          lane: ROOT_LANE,
          ordinal: count.takes,
          creation: false,
        };
      }
      case 'response sent':
        // The answer is the program's command in the body's lane; a
        // body's own scope (a task's, a worker's) answers outside the
        // engine, and reads the record as nothing to release.
        if (this.name !== ROOT_LANE) return undefined;
        return {
          key: answeredKey(entry.data.request),
          lane: entry.data.request,
          ordinal: 0,
          creation: false,
          request: entry.data.request,
        };
      case 'checkpoint started':
      case 'checkpoint done':
        return undefined;
    }
  }

  /** Starts the next attempt once everything the attempts before it
   * handed to the log has settled there. */
  async nextAttempt(signal: AbortSignal, onDiverge?: (error: Error) => void): Promise<void> {
    await this.journal.settled();
    this.reset(signal, onDiverge);
  }

  /** Starts an attempt over the recorded history: counters back to
   * the first ordinal, every recorded completion pending release. */
  reset(signal: AbortSignal, onDiverge?: (error: Error) => void): void {
    this.attempt += 1;
    this.attemptSignal = signal;
    this.onDiverge = onDiverge;
    this.diverged = undefined;
    this.counters.clear();
    this.created = 0;
    this.pending.clear();
    this.deferred.length = 0;
    this.releaseIndex = 0;
    this.consumed.clear();
    this.byOrdinal = new Map();
    this.releases = [];
    this.openCreations = new Map();
    this.closedRequests = new Map();
    this.releasedAtWall = wallNowMs();
    this.lastResumeAt = undefined;
    this.takes = 0;
    this.drawn = Promise.resolve();
    const first = this.journal.entries.find((entry) => this.owns(entry));
    this.clockBase = this.startedAt ?? (first === undefined ? undefined : momentOf(first));
    this.mainLive.clear();
    this.bodies.clear();
    this.endedAt = undefined;
    this.again.clear();
    this.relived.clear();
    const count = { takes: 0 };
    for (const entry of this.journal.entries) {
      if (this.liveFromStart) break;
      if (!this.owns(entry)) continue;
      const placed = this.place(entry, count);
      if (placed === undefined) continue;
      if (entry.type === 'request ack') this.bodies.add(entry.data.request);
      this.note(placed, entry, true);
    }
    this.takes = count.takes;
    this.mainReleasesLeft = this.releases.filter(
      (entry) => !isSoftLane(laneOfRelease(entry)),
    ).length;
    for (const [key, slot] of this.byOrdinal) {
      if (slot.creation !== undefined && slot.completion === undefined)
        this.openCreations.set(key, slot.creation);
    }
  }

  /** Notes one placed record in the slots: a creation opens its slot
   * (a newer creation of the same command supersedes the earlier pair),
   * a completion closes it (one that says "again" clears the slot, so the next creation starts anew, and is released to
   * nobody). Answers whether the record is a completion of the current
   * slot, released in its turn. */
  private note(placed: Placed, entry: Entry, atReset: boolean): boolean {
    const slot = this.byOrdinal.get(placed.key);
    if (placed.creation) {
      if (slot !== undefined && slot.request !== undefined && slot.request !== placed.request) {
        // A newer request of the same command: the earlier pair stands
        // superseded, and this slot begins anew.
        this.byOrdinal.set(placed.key, { creation: entry, request: placed.request });
      } else if (slot === undefined) {
        this.byOrdinal.set(placed.key, { creation: entry, request: placed.request });
      } else {
        slot.creation = entry;
        slot.request = placed.request;
      }
      return false;
    }
    // A completion of another request than the slot's (a stale
    // attempt's response, acked for the record) belongs to no command.
    if (
      slot !== undefined &&
      placed.request !== undefined &&
      slot.request !== undefined &&
      slot.request !== placed.request
    )
      return false;
    if (entry.type === 'response ack' && saysAgain(entry.data.outcome)) {
      if (slot?.creation !== undefined)
        this.closedRequests.set(placed.key, {
          creation: slot.creation,
          times: (this.closedRequests.get(placed.key)?.times ?? 0) + 1,
        });
      this.byOrdinal.delete(placed.key);
      return false;
    }
    if (slot === undefined)
      this.byOrdinal.set(placed.key, { completion: entry, request: placed.request });
    else slot.completion = entry;
    // The command at this place has its end: the request of its own
    // that the road closed before it is of use to nobody any more.
    this.closedRequests.delete(placed.key);
    if (atReset) this.releases.push(entry);
    return true;
  }

  /** A record landed in the journal while this scope runs: one of this
   * process's own writes (noted, nothing to release: the command that
   * wrote it settles from it), or the desk's record of a response (the
   * completion of a call in flight here, or of a command the code has
   * not created yet on this attempt: released in order; of a command
   * that is over, the line passes it by; of a lane that runs again,
   * kept for that lane's own line). */
  noticed(entry: Entry, imported = false): void {
    if (!this.owns(entry)) return;
    const count = { takes: this.takes };
    const placed = this.place(entry, count);
    this.takes = count.takes;
    if (placed === undefined) return;
    if (entry.type === 'request ack') this.bodies.add(entry.data.request);
    const waiting = this.pending.get(placed.key);
    const held = this.byOrdinal.get(placed.key)?.request;
    const completion = this.note(placed, entry, false);
    if (!completion) {
      if (placed.creation && !this.pending.has(placed.key))
        this.openCreations.set(placed.key, entry);
      if (
        waiting?.activated === true &&
        entry.type === 'response ack' &&
        saysAgain(entry.data.outcome)
      ) {
        // THE RECORD DECIDES, whichever road brought it, the desk's own
        // write or a tail taken in at a resume: a record that closed
        // the request the command holds with a word the command asks
        // again for has it make its request anew, at its place.
        if (held === placed.request && waiting.command.again?.(entry) === true) {
          waiting.again = true;
          waiting.own.abort();
          return;
        }
        // An answer taken in at a resume that says again, for a command
        // whose run waits here on an answer nobody will hand it: the
        // command hears the recorded failure in its turn of the
        // releases and its attempt asks anew, the pair closed.
        if (imported) {
          waiting.own.abort();
          this.release(placed, entry);
        }
      }
      return;
    }
    this.openCreations.delete(placed.key);
    const pending = this.pending.get(placed.key);
    if (pending?.activated === true) {
      // The command's own run settles from it: nothing to release. A
      // record taken in at a resume is another life's (its answer, its
      // take), which the run, waiting for an answer that life took, may
      // never hear: the command is settled from the record in its turn
      // of the releases, like every recorded completion, and the run,
      // obsolete, is ended where it listens.
      if (!imported) return;
      pending.own.abort();
    }
    // A LANE THAT RUNS AGAIN IS ANSWERED BY ITS OWN LINE. The answer of
    // a call its earlier run asked, landing before the run under way
    // came to the call, is that lane's alone: the run may ask its
    // calls in another order than the earlier one did, or never ask
    // this one, so the record is kept for the lane's own line, which
    // hands it when its command is asked, and it holds no other lane.
    if (
      pending === undefined &&
      (entry.type === 'response ack' || entry.type === 'observed') &&
      this.again.has(placed.lane)
    ) {
      this.keepFor(placed.lane, entry);
      return;
    }
    this.release(placed, entry);
  }

  /** Keeps a recorded completion for the line of a lane that runs
   * again, in the order of the log. */
  private keepFor(lane: string, entry: Entry): void {
    const recorded = this.relived.get(lane);
    if (recorded === undefined) {
      this.relived.set(lane, [entry]);
      return;
    }
    // An answer that lands, and one a line comes to, is nearly always
    // the latest of its lane and goes to the end; an earlier one goes
    // to its place.
    let at = recorded.length;
    while (at > 0 && (recorded[at - 1]?.seq ?? entry.seq) > entry.seq) at -= 1;
    recorded.splice(at, 0, entry);
  }

  /** Queues a recorded completion for the pump, which hands it to its
   * command in the recorded order. */
  private release(placed: Placed, entry: Entry): void {
    this.releases.push(entry);
    if (!isSoftLane(placed.lane)) this.mainReleasesLeft += 1;
    this.pump();
  }

  isReplaying(): boolean {
    return this.mainReleasesLeft > 0;
  }

  private historyAhead(lane: string): boolean {
    if (this.mainReleasesLeft > 0) return true;
    for (const [, record] of this.openCreations) {
      if (mainLaneOf(laneOfRelease(record)) === lane && !this.movedPast(record)) return true;
    }
    return false;
  }

  replayMoment(lane: string): number | undefined {
    if (!this.historyAhead(lane) || this.clockBase === undefined) return undefined;
    return this.clockBase + (wallNowMs() - this.releasedAtWall);
  }

  private resumeAt(entry: Entry): void {
    const index = this.journal.entries.indexOf(entry);
    const next = index === -1 ? undefined : this.journal.entries[index + 1];
    const resumed = next === undefined ? undefined : resumedOf(next);
    this.clockBase = resumed ?? momentOf(entry) ?? this.clockBase;
    this.releasedAtWall = wallNowMs();
  }

  lane(name: string): CommandJournal {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const scope = this;
    return {
      log: scope.journal.log,
      lane: name,
      command: (asked) => scope.command(asked, name),
      callIdFor: (ordinal) => scope.journal.callIdFor(name, ordinal),
      isReplaying: () => scope.isReplaying(),
      observe: (live, site) => scope.observe(live, name, site),
      drawsLanded: () => scope.drawsLanded(),
      replayMoment: () => scope.replayMoment(name),
    };
  }

  /** A command's answer from a record that stands for it: the record
   * as a reading of the command's own, beside the creation the slot
   * holds. What the code is handed of it holds nothing of the
   * journal's memory. */
  private settled<Done>(asked: JournalCommand<Done>, key: string, completion: Entry): Done {
    return asked.settle(readingOf(completion), this.byOrdinal.get(key)?.creation);
  }

  /** THE JOURNAL LET RECORDS GO AT A CUT: the engine lets go of every
   * slot that held nothing else, and of what it counted for the bodies
   * whose answers went with them. Nothing while the history is still
   * being released: a replay's commands are answered from the records
   * the attempt began with, whatever the journal dropped meanwhile. */
  dropRecords(gone: (entry: Entry) => boolean): void {
    if (this.mainReleasesLeft > 0 || this.deferred.length > 0) return;
    this.releases = [];
    this.releaseIndex = 0;
    const ended = new Set<string>();
    for (const [key, slot] of this.byOrdinal) {
      if (this.pending.has(key)) continue;
      if (slot.creation !== undefined && !gone(slot.creation)) continue;
      if (slot.completion !== undefined && !gone(slot.completion)) continue;
      this.byOrdinal.delete(key);
      this.consumed.delete(key);
      this.openCreations.delete(key);
      if (slot.completion?.type === 'response sent') ended.add(slot.completion.data.request);
    }
    for (const [key, closed] of this.closedRequests)
      if (!this.pending.has(key) && gone(closed.creation)) this.closedRequests.delete(key);
    if (ended.size === 0) return;
    for (const lane of [...this.counters.keys()])
      if (ended.has(mainLaneOf(lane))) this.counters.delete(lane);
    for (const lane of ended) {
      this.mainLive.delete(lane);
      this.again.delete(lane);
      this.relived.delete(lane);
    }
  }

  /** Whether the history holds the completion of a lane's answer. */
  answeredInHistory(request: string): boolean {
    return this.byOrdinal.get(answeredKey(request))?.completion !== undefined;
  }

  /** How many durable operations one lane has outstanding. */
  outstanding(lane: string): number {
    let count = 0;
    for (const pending of this.pending.values())
      if (mainLaneOf(pending.lane) === lane && pending.command.kind !== 'take') count += 1;
    return count;
  }

  /** What each main lane has pending, for the idle report: the
   * journaled waits (a call's response awaited, a timer armed) and the
   * work (a lane operation to the world, an answer on its way out); the
   * kernel's own commands count as neither. */
  pendingByLane(): Map<string, { waits: number; work: number }> {
    const lanes = new Map<string, { waits: number; work: number }>();
    for (const pending of this.pending.values()) {
      const main = mainLaneOf(pending.lane);
      const kind = pending.command.kind;
      if (kind === 'take' || kind === 'cancel' || kind === 'answered') continue;
      const lane = lanes.get(main) ?? { waits: 0, work: 0 };
      if (kind === 'call' || kind === 'timer' || !pending.activated) lane.waits += 1;
      else lane.work += 1;
      lanes.set(main, lane);
    }
    return lanes;
  }

  /** Lets a lane of one attempt go: every command of it that has not
   * settled is told that its attempt ended, and writes nothing more. */
  letGo(lane: string, attempt: number, forGood = false): void {
    for (const [key, pending] of [...this.pending]) {
      if (pending.attempt !== attempt || mainLaneOf(pending.lane) !== lane) continue;
      pending.letGo = true;
      this.pending.delete(key);
      const waiting = this.deferred.indexOf(pending);
      if (waiting !== -1) this.deferred.splice(waiting, 1);
      pending.reject(attemptEnded());
    }
    if (!forGood || attempt !== this.attempt) return;
    this.mainLive.delete(lane);
    for (const counted of [...this.counters.keys()]) {
      if (mainLaneOf(counted) === lane) this.counters.delete(counted);
    }
    this.again.add(lane);
    this.runsAgain(lane);
    // What the program's line holds at its head may be this lane's: it
    // waits for the lane no longer.
    this.pump();
  }

  /** A LANE THAT RUNS AGAIN MEETS WHAT IT COMPLETED BEFORE. A body of a
   * program that failed in a way that says again runs again in its
   * lane, in the same process: its commands are counted from the first
   * again, and the ones it completed before stand in the log under
   * those numbers. They are handed to it by a line of the lane's own,
   * one a turn, so every other lane goes on live meanwhile; the answers
   * of its earlier run's calls that land from here on join that line
   * as they land. A completion the program's own replay still holds
   * for release stays in that replay's line until the line comes to
   * it, where it is handed to its command if that waits and kept for
   * the lane's own line if not: the program's line never waits for a
   * lane that runs again. */
  private runsAgain(lane: string): void {
    const ahead = new Set(this.releases.slice(this.releaseIndex));
    const recorded: Entry[] = [];
    for (const slot of this.byOrdinal.values()) {
      const done = slot.completion;
      if (done === undefined || ahead.has(done)) continue;
      if (done.type !== 'response ack' && done.type !== 'observed') continue;
      if (laneOfRelease(done) === lane) recorded.push(done);
    }
    recorded.sort((a, b) => a.seq - b.seq);
    if (recorded.length === 0) this.relived.delete(lane);
    else this.relived.set(lane, recorded);
  }

  /** Hands a lane that runs again its recorded completions, one per
   * turn of the event loop: of the commands that wait, the one whose
   * record is the earliest. THE LANE'S LINE HANDS A RECORD WHEN ITS
   * COMMAND IS ASKED: the run is in the memory its earlier run wrote
   * into, so it may ask its commands in another order than that run
   * did, and a record whose command it has not asked holds the others
   * for one turn alone, in which the code may still ask it. Commands
   * asked together are so answered in the recorded order, and a run
   * that asks one after the other is answered as it asks. */
  private relive(lane: string): void {
    if (this.reliving.has(lane)) return;
    this.reliving.add(lane);
    const waits = (entry: Entry): boolean => this.pending.has(keyOfRelease(entry));
    void (async () => {
      try {
        for (;;) {
          const first = this.relived.get(lane)?.[0];
          if (first === undefined) {
            this.relived.delete(lane);
            break;
          }
          if (!waits(first)) {
            if (this.relived.get(lane)?.some(waits) !== true) break;
            await nextTurn();
          }
          const recorded = this.relived.get(lane);
          const at = recorded?.findIndex(waits) ?? -1;
          const next = recorded?.[at];
          if (recorded === undefined || next === undefined) break;
          const key = keyOfRelease(next);
          const pending = this.pending.get(key);
          if (pending === undefined) break;
          recorded.splice(at, 1);
          this.pending.delete(key);
          pending.letGo = true;
          try {
            pending.resolve({
              done: this.settled(pending.command, key, next),
              replayed: true,
              ordinal: pending.ordinal,
            });
          } catch (error) {
            pending.reject(error);
          }
          await nextTurn();
        }
      } finally {
        this.reliving.delete(lane);
      }
      if (this.relived.get(lane)?.some(waits) === true) this.relive(lane);
    })();
  }

  /** One synchronous observation: the next ordinal of its site's soft
   * lane, its recorded value on replay, the value drawn live and
   * appended otherwise. */
  observe<T extends string | number>(live: () => T, mainLane: string, site: string | undefined): T {
    const lane = softLane(mainLane, 'd', site ?? 'draw');
    const ordinal = (this.counters.get(lane) ?? 0) + 1;
    this.counters.set(lane, ordinal);
    this.created += 1;
    const key = laneKey(lane, ordinal);
    const slot = this.byOrdinal.get(key);
    const completion = slot?.completion;
    if (completion !== undefined && completion.type === 'observed') {
      this.consumed.add(key);
      this.resumeAt(completion);
      this.pump();
      return completion.data.answer as T;
    }
    const value = live();
    const attempt = this.attempt;
    const landed = this.journal
      .append({
        type: 'observed',
        data: {
          parent: mainLane,
          ordinal,
          kind: 'random',
          site: site ?? 'draw',
          answer: value,
          at: wallNowMs(),
        },
      })
      .then(() => undefined);
    landed.catch((error: unknown) => {
      if (attempt !== this.attempt) return;
      const failure = error instanceof Error ? error : new Error(String(error));
      this.diverged = failure;
      this.onDiverge?.(failure);
    });
    // The draw is answered at once and its record follows. Whoever must
    // not act before the record stands waits on the chain of them.
    const after = this.drawn.then(() => landed);
    after.catch(() => undefined);
    this.drawn = after;
    return value;
  }

  /** Resolves once the log holds every draw this attempt made live. */
  drawsLanded(): Promise<void> {
    return this.drawn;
  }

  /** Runs one command: matched against the history when the history
   * holds it, settled in the world otherwise. */
  command<Done>(asked: JournalCommand<Done>, mainLane: string): Promise<Settled<Done>> {
    const lane = asked.site === undefined ? mainLane : softLane(mainLane, 't', asked.site);
    const ordinal = asked.kind === 'answered' ? 0 : (this.counters.get(lane) ?? 0) + 1;
    if (asked.kind !== 'answered') this.counters.set(lane, ordinal);
    this.created += 1;
    const created = this.created;
    const key = asked.kind === 'answered' ? answeredKey(mainLane) : laneKey(lane, ordinal);
    // The body's answer is asked for: its code is done, and the body is
    // in hand no more. What a line still holds for a command of its
    // lane that does not wait is nobody's from here on: the program's
    // line passes it by before the answer's turn, and the lane's own
    // line is let go.
    if (asked.kind === 'answered') {
      this.bodies.delete(mainLane);
      this.again.delete(mainLane);
      this.relived.delete(mainLane);
    }
    const slot = this.byOrdinal.get(key);
    // A request of this place that the road closed is a record of the
    // command asked here, as one that stands open is: another command
    // asked at its place is a body off its log's path.
    const closed = slot === undefined ? this.closedRequests.get(key) : undefined;
    const recorded = slot ?? (closed === undefined ? undefined : { creation: closed.creation });
    if (recorded !== undefined) {
      if (slot !== undefined) this.openCreations.delete(key);
      this.heldTo(ordinal, recorded, asked as unknown as JournalCommand<unknown>);
    }
    return new Promise<Settled<Done>>((resolve, reject) => {
      const pending: Pending = {
        lane,
        created,
        ordinal,
        command: asked as unknown as JournalCommand<unknown>,
        resolve: resolve as (settled: Settled<unknown>) => void,
        reject,
        activated: false,
        attempt: this.attempt,
        signal: this.attemptSignal,
        own: new AbortController(),
      };
      this.pending.set(key, pending);
      if (slot === undefined && asked.site === undefined) this.mainLive.add(mainLane);
      if (asked.site !== undefined && slot?.completion !== undefined) {
        // A soft record is its site's own, answered when the code asks
        // for it whatever the stream's order.
        const completion = slot.completion;
        this.consumed.add(key);
        this.pending.delete(key);
        this.resumeAt(completion);
        try {
          resolve({ done: this.settled(asked, key, completion), replayed: true, ordinal });
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
        this.pump();
        return;
      }
      if (slot?.completion !== undefined) {
        // A lane that runs again is handed its own completions by its
        // own line; every other recorded completion is the replay's.
        if (this.relived.get(mainLane)?.includes(slot.completion) === true) this.relive(mainLane);
        else this.pump();
        return;
      }
      if (this.isReplaying() && asked.site === undefined) {
        this.deferred.push(pending);
        this.pump();
        return;
      }
      if (asked.site !== undefined && slot === undefined) this.pump();
      void this.activate(pending, key);
    });
  }

  /** Holds a command to the record that stands for its place: another
   * command asked there is a body off its log's path, which the scope
   * says and the body ends with. */
  private heldTo(ordinal: number, recorded: Slot, asked: JournalCommand<unknown>): void {
    try {
      this.assertMatches(ordinal, recorded, asked);
    } catch (error) {
      if (error instanceof Error) {
        this.diverged = error;
        this.onDiverge?.(error);
      }
      throw error;
    }
  }

  private assertMatches(ordinal: number, slot: Slot, asked: JournalCommand<unknown>): void {
    const recorded = slot.creation ?? slot.completion;
    if (recorded === undefined) return;
    const kind = kindOfEntry(recorded);
    const label = labelOfEntry(recorded);
    if (
      kind !== asked.kind ||
      (label !== undefined && asked.label !== undefined && label !== asked.label)
    ) {
      throw new CernantoError({
        kind: 'terminal',
        message:
          `journal mismatch on replay: the code's operation ${String(ordinal)} is ${asked.kind}` +
          `${asked.label === undefined ? '' : ` "${asked.label}"`} but the journal recorded ${kind}` +
          `${label === undefined ? '' : ` "${label}"`}. The code took a different path on replay than it took live; ` +
          'the usual causes: unseeded randomness, machine-varying reads inside a granted package, ' +
          'nondeterministic command output, or live values crossing awaits',
      });
    }
  }

  /** Releases the next recorded completion once its command exists,
   * one per turn of the event loop, passes by the one whose command is
   * over, and activates what waited for the history to end. */
  private pump(): void {
    if (this.pumping) return;
    this.pumping = true;
    void (async () => {
      try {
        for (;;) {
          const next = this.releases[this.releaseIndex];
          if (next === undefined) break;
          const key = keyOfRelease(next);
          if (this.consumed.has(key) || isSoftLane(laneOfRelease(next))) {
            this.releaseIndex += 1;
            continue;
          }
          // ONE LANE, ONE LINE. A lane that runs again is answered by
          // its own line alone: an answer of it that this line comes
          // to is passed on to that line, whether its command waits or
          // not, and handed there. Handed here, it could go to a
          // command that waits while an earlier answer of the same
          // lane, kept for the lane's line, has not been handed yet:
          // two lines would hand one lane's answers in an order that
          // was never theirs. So this line never waits for such a lane
          // either, whose run asks in its own order: a command that
          // comes only after one behind it here would be handed by
          // nothing.
          if (
            (next.type === 'response ack' || next.type === 'observed') &&
            this.again.has(laneOfRelease(next))
          ) {
            const lane = laneOfRelease(next);
            debug('%s: passing %s on to its lane, which runs again', this.journal.log, key);
            this.keepFor(lane, next);
            this.releaseIndex += 1;
            this.mainReleasesLeft -= 1;
            this.relive(lane);
            continue;
          }
          const pending = this.pending.get(key);
          if (pending === undefined) {
            // THE LINE WAITS ONLY FOR A COMMAND THAT CAN STILL COME, and
            // two things say that one cannot. No body of this attempt
            // is in hand for the record's lane: the body's answer was
            // asked for, so its code asks for nothing more, whatever
            // its lane counted (a body that ran again may answer
            // without coming to a place its earlier run asked at), or
            // the attempt never had the body (a program that began
            // anew past a lost snapshot ended it in words). Or the
            // code asked the command already, and it waits here no
            // more: it ended without this record (its body's attempt
            // ended while the answer was still out), or it settled by
            // itself from the record as it landed; its place is
            // counted, so nothing is asked there a second time on this
            // run of its lane. Such a record is nobody's to take: it
            // is passed by, and what stands behind it in the line, and
            // every command that waits for the history's end, goes on.
            if (!this.bodyInHand(next) || this.askedAlready(next)) {
              debug(
                '%s: passing by %s (%s): its command is over',
                this.journal.log,
                key,
                next.type,
              );
              this.releaseIndex += 1;
              this.mainReleasesLeft -= 1;
              continue;
            }
            // A body's answer the history holds, whose body still runs
            // on this attempt, where the answer came from outside the
            // body (it was cut short live, by a cancel or a drain, at
            // this very record): the program ends the body here as it
            // was ended then, once, and the record waits where it is
            // for the answer that the ended body's end asks for, which
            // settles from it as every replayed body's answer does.
            if (
              next.type === 'response sent' &&
              this.endedAt !== next &&
              this.journal.onAnsweredInHistory?.(next, this.name) === true
            )
              this.endedAt = next;
            debug('%s: waiting for the command of %s (%s)', this.journal.log, key, next.type);
            break;
          }
          debug('%s: releasing %s (%s)', this.journal.log, key, next.type);
          this.releaseIndex += 1;
          this.resumeAt(next);
          this.mainReleasesLeft -= 1;
          this.pending.delete(key);
          pending.letGo = true;
          try {
            pending.resolve({
              done: this.settled(pending.command, key, next),
              replayed: true,
              ordinal: pending.ordinal,
            });
          } catch (error) {
            pending.reject(error);
          }
          await nextTurn();
        }
        if (!this.isReplaying()) {
          const waiting = this.deferred.splice(0).sort((a, b) => a.created - b.created);
          for (const pending of waiting) void this.activate(pending, keyOfPending(pending));
        }
      } finally {
        this.pumping = false;
      }
      const waitingFor = this.releases[this.releaseIndex];
      if (waitingFor !== undefined && this.pending.has(keyOfRelease(waitingFor))) this.pump();
    })();
  }

  /** Whether the code asked the command of a recorded completion
   * already, on this run of its lane: the lane's count of commands has
   * reached the record's place. A lane that runs again counts from the
   * first, so a place it has not come to again is still to be asked,
   * and its record waits for it. A body's answer has no place in a
   * count, and is never told so. */
  private askedAlready(completion: Entry): boolean {
    const place = placeOfRelease(completion);
    if (place === undefined) return false;
    return (this.counters.get(laneOfRelease(completion)) ?? 0) >= place;
  }

  /** Whether this attempt has a body in hand for the lane of a recorded
   * completion: one that can still ask for the record. The program's
   * own lane is the program's, in hand for as long as the attempt
   * runs; a body's own scope is that body's, and so is everything it
   * owns. */
  private bodyInHand(completion: Entry): boolean {
    if (this.name !== ROOT_LANE) return true;
    const lane = mainLaneOf(laneOfRelease(completion));
    return lane === ROOT_LANE || this.bodies.has(lane);
  }

  private movedPast(record: Entry): boolean {
    const main = mainLaneOf(laneOfRelease(record));
    if (this.mainLive.has(main)) return true;
    for (const pending of this.pending.values()) {
      if (mainLaneOf(pending.lane) !== main) continue;
      const slot = this.byOrdinal.get(laneKey(pending.lane, pending.ordinal));
      const own = slot?.completion ?? slot?.creation;
      if (own === undefined) {
        if (!isSoftLane(pending.lane)) return true;
        continue;
      }
      if (own.seq > record.seq) return true;
    }
    return false;
  }

  /** Settles a command in the world and records its completion. */
  private async activate(pending: Pending, key: string): Promise<void> {
    if (pending.activated) return;
    pending.activated = true;
    const { command, ordinal } = pending;
    const ended = (): boolean =>
      pending.letGo === true ||
      pending.attempt !== this.attempt ||
      pending.signal.aborted ||
      command.ends?.aborted === true;
    const settle = (): void => {
      if (this.pending.get(key) === pending) this.pending.delete(key);
    };
    try {
      if (ended()) {
        settle();
        pending.reject(attemptEnded());
        return;
      }
      // The creation that stands for the command now, as the log
      // holds it: a record may have closed the request the command was
      // asked over while the command waited its turn behind the
      // history, and a request that was closed is posted by nobody.
      let creation = this.byOrdinal.get(key)?.creation;
      const recordedMeanwhile = (): Entry | undefined => this.byOrdinal.get(key)?.completion;
      // A command past the body's own recorded answer: one the history
      // holds open (its creation there, no completion), or one the
      // history knows nothing of (the life that answered never reached
      // it, or another copy answered in the body's place). The body was
      // cut off here in the life that answered, and is ended with that
      // answer rather than run on into the world; nothing of the command
      // is written.
      const lane = mainLaneOf(pending.lane);
      if (lane !== ROOT_LANE && command.kind !== 'answered' && command.kind !== 'take') {
        const answer = this.byOrdinal.get(answeredKey(lane))?.completion;
        if (
          answer !== undefined &&
          recordedMeanwhile() === undefined &&
          this.journal.onOpenCommandPastAnswer?.(answer, this.name) === true
        ) {
          settle();
          pending.reject(endedByHistory());
          return;
        }
      }
      /** Settles the command from a completion that stands for it,
       * landed from elsewhere while the command was at work. */
      const settleFrom = (stood: Entry): void => {
        settle();
        this.lastResumeAt = wallNowMs();
        try {
          const settled = this.settled(command, key, stood);
          command.recorded?.(stood);
          pending.resolve({ done: settled, replayed: false, ordinal });
        } catch (settled) {
          pending.reject(settled instanceof Error ? settled : new Error(String(settled)));
        }
      };
      /** A FAILURE FOR GOOD IS THE COMMAND'S COMPLETION, wherever the
       * command met it, the making of its creation or its run: the
       * body may catch it and go on, so a replay must meet the same
       * failure where it stood, and neither run the command again nor
       * wait for it behind the records of what the body did after. A
       * failure that repeats the attempt, the attempt's end and a run
       * the engine itself ended (a record taken in stands for it) are
       * no completion, and write nothing. */
      const fails = async (error: unknown): Promise<void> => {
        const stood = recordedMeanwhile();
        if (stood !== undefined) {
          settleFrom(stood);
          return;
        }
        if (
          command.failure !== undefined &&
          !ended() &&
          !pending.own.signal.aborted &&
          !repeatsAttempt(error) &&
          !(error instanceof CernantoError && error.details?.['fenced'] === true)
        ) {
          const record = command.failure(error, ordinal, creation);
          if (record !== undefined) {
            const kept = (made: LogRecord): Promise<Entry> =>
              this.journal.append(() => {
                const stood = recordedMeanwhile();
                if (stood !== undefined) throw new RecordStands(stood);
                if (ended()) throw attemptEnded();
                return made;
              });
            try {
              let completion: Entry;
              try {
                completion = await kept(record);
              } catch (recording) {
                // A FAILURE FOR GOOD IS ALWAYS WRITTEN: one no row can
                // carry whole (what it holds cannot be written) is kept
                // in its words alone, so its place holds a record and a
                // replay meets the failure there. A log that took no
                // write is another matter, and ends the attempt.
                const lost =
                  recording instanceof RecordStands ||
                  ended() ||
                  (recording instanceof CernantoError && recording.details?.['fenced'] === true);
                const plain = lost
                  ? undefined
                  : command.failure(
                      new CernantoError({
                        kind: 'terminal',
                        message: `${errorWords(error)}; what the failure carried could not be written (${errorWords(recording)})`,
                      }),
                      ordinal,
                      creation,
                    );
                if (plain === undefined) throw recording;
                completion = await kept(plain);
              }
              command.recorded?.(completion);
            } catch (recording) {
              // A completion landed meanwhile (another life's, taken in
              // at a resume while this append waited behind the gate):
              // the command settles from it, the failure recorded by
              // nobody.
              if (recording instanceof RecordStands) {
                settleFrom(recording.entry);
                return;
              }
              settle();
              pending.reject(recording);
              return;
            }
          }
        }
        settle();
        pending.reject(error);
      };
      /** Whether a record closed the command's request with a word the
       * command asks again for: its run is over, and the command makes
       * its request anew at its place, a request the first life made
       * there meanwhile standing for it. */
      const asksAgain = (): boolean => {
        if (pending.again !== true) return false;
        pending.again = false;
        if (ended() || recordedMeanwhile() !== undefined) return false;
        pending.own = new AbortController();
        creation = this.byOrdinal.get(key)?.creation;
        return true;
      };
      /** Whether a word that closed a request of this place was heard
       * and not yet answered: read anew each time, since a record lands
       * while a making or a run is out. */
      const heardAgain = (): boolean => pending.again === true;
      for (;;) {
        if (creation === undefined && command.creation !== undefined) {
          // A word that closed a request of this place was heard while
          // the command made its own: that making is over, and the next
          // begins under a signal of its own.
          if (heardAgain()) {
            pending.again = false;
            pending.own = new AbortController();
          }
          let record: LogRecord | undefined;
          // What the log holds of this place when the making begins: the
          // request is made from it, and it is read again where the
          // making ends, since a tail taken in at a resume may bring a
          // first life's request, and the word that closed it, meanwhile.
          const from = this.closedRequests.get(key);
          // Whenever it came, at the asking or taken in since: a closed
          // request is a record of the command asked at its place.
          if (from !== undefined) this.heldTo(ordinal, { creation: from.creation }, command);
          try {
            record = await command.creation(ordinal, from, pending.own.signal);
          } catch (error) {
            // The making failed (a call's destination could not be
            // chosen). A creation standing for the ordinal meanwhile (the
            // first life's, taken in at a resume while this one chose) is
            // the command's, which goes on from it; a closed request that
            // came meanwhile has the making begin anew, from it; else the
            // failure is the command's own.
            const standing = this.byOrdinal.get(key)?.creation;
            if (
              standing === undefined &&
              !ended() &&
              (heardAgain() || this.closedRequests.get(key) !== from)
            )
              continue;
            if (standing === undefined || ended()) {
              await fails(error);
              return;
            }
            creation = standing;
          }
          if (record !== undefined) {
            // The attempt may have ended while its record was made (the
            // destination chosen): read again before the append and in the
            // chain's own turn, so an abandoned attempt writes no request
            // beside its retry's, which the resend would post as a second
            // ask of the same call.
            if (ended()) {
              settle();
              pending.reject(attemptEnded());
              return;
            }
            const made = record;
            try {
              creation = await this.journal.append(() => {
                if (ended()) throw attemptEnded();
                // A creation standing for the ordinal (the retry's, or the
                // first life's taken in at a resume while this one waited
                // behind the gate): the command goes on from it.
                const standing = this.byOrdinal.get(key)?.creation;
                if (standing !== undefined) throw new RecordStands(standing);
                if (this.closedRequests.get(key) !== from) throw new MadeFromAnother();
                return made;
              });
            } catch (error) {
              if (error instanceof RecordStands) creation = error.entry;
              else if (error instanceof MadeFromAnother) continue;
              else {
                // A request no row can carry (what it is asked with
                // cannot be written) is the command's failure for good,
                // as the making's own is: kept as its completion.
                await fails(error);
                return;
              }
            }
            if (ended()) {
              settle();
              pending.reject(attemptEnded());
              return;
            }
          }
        }
        let done: unknown;
        try {
          done = await command.run(creation, AbortSignal.any([pending.signal, pending.own.signal]));
        } catch (error) {
          if (asksAgain()) continue;
          await fails(error);
          return;
        }
        if (ended()) {
          settle();
          pending.reject(attemptEnded());
          return;
        }
        if (asksAgain()) continue;
        let completion = recordedMeanwhile();
        if (completion === undefined) {
          try {
            const record = command.completion(done, ordinal, creation);
            if (record !== undefined) {
              // Read again in the chain's own turn, past the gate a pause
              // held this append behind: the first life's completion,
              // taken in at the resume, stands in its place.
              completion = await this.journal.append(() => {
                const stood = recordedMeanwhile();
                if (stood !== undefined) throw new RecordStands(stood);
                // The body's end is read in the write's own turn, behind
                // whatever the write waited for: an ended body's record
                // is never written, the answer it holds no more than
                // the request it would send.
                if (ended()) throw attemptEnded();
                return record;
              });
            }
          } catch (error) {
            if (error instanceof RecordStands) completion = error.entry;
            else {
              // An answer no row can carry is the command's failure
              // for good: kept as its completion, so a replay meets the
              // failure where it stood and runs the command no more.
              await fails(error);
              return;
            }
          }
        }
        if (completion !== undefined) command.recorded?.(completion);
        settle();
        this.lastResumeAt = wallNowMs();
        pending.resolve({ done, replayed: false, ordinal });
        return;
      }
    } catch (error) {
      settle();
      pending.reject(error);
    }
  }

  /** The moment the code resumed after the last command settled live,
   * stamped on the next record appended and taken once. */
  takeResumeMoment(): number | undefined {
    const moment = this.lastResumeAt;
    this.lastResumeAt = undefined;
    return moment;
  }
}

/** The lane of a release record. */
function laneOfRelease(entry: Entry): string {
  switch (entry.type) {
    case 'request sent':
    case 'response ack':
      return entry.data.parent;
    case 'observed':
      return entry.data.site === undefined
        ? entry.data.parent
        : softLane(entry.data.parent, entry.data.kind === 'random' ? 'd' : 't', entry.data.site);
    case 'request ack':
      return ROOT_LANE;
    case 'response sent':
      return entry.data.request;
    default:
      return ROOT_LANE;
  }
}

/** The key of a release record: the takes are keyed by their order,
 * which the engine notes on the entry as it places it. */
const takeOrdinals = new WeakMap<Entry, number>();

function keyOfRelease(entry: Entry): string {
  switch (entry.type) {
    case 'request sent':
    case 'response ack':
      return commandKey(entry.data.parent, entry.data.ordinal);
    case 'observed':
      return laneKey(laneOfRelease(entry), entry.data.ordinal);
    case 'request ack':
      return laneKey(ROOT_LANE, takeOrdinals.get(entry) ?? 0);
    case 'response sent':
      return answeredKey(entry.data.request);
    default:
      return '';
  }
}

/** The place of a release record in its lane's count of commands: the
 * ordinal the command was asked under. None for a body's answer, which
 * its lane counts nowhere. */
function placeOfRelease(entry: Entry): number | undefined {
  switch (entry.type) {
    case 'request sent':
    case 'response ack':
    case 'observed':
      return entry.data.ordinal;
    case 'request ack':
      return takeOrdinals.get(entry);
    default:
      return undefined;
  }
}

function kindOfEntry(entry: Entry): string {
  switch (entry.type) {
    case 'request sent':
    case 'response ack':
      return 'call';
    case 'observed':
      return entry.data.kind;
    case 'request ack':
      return 'take';
    case 'response sent':
      return 'answered';
    default:
      return entry.type;
  }
}

function labelOfEntry(entry: Entry): string | undefined {
  if (entry.type === 'request sent') return `${entry.data.to.service}/${entry.data.function}`;
  if (entry.type === 'observed' && entry.data.kind === 'lane')
    return typeof entry.data.ask === 'string' ? entry.data.ask : undefined;
  return undefined;
}

function momentOf(entry: Entry): number | undefined {
  const at = (entry.data as { at?: unknown }).at;
  return typeof at === 'number' ? at : undefined;
}

function resumedOf(entry: Entry): number | undefined {
  const r = (entry.data as { r?: unknown }).r;
  return typeof r === 'number' ? r : undefined;
}

/** What the journal is told of a body's answer met in the history
 * while the body still runs on this attempt: whether it ended the body
 * (a cancel's record), so the pump moves on. */
type AnsweredInHistory = (entry: Entry, scope: string) => boolean;

export class Journal {
  readonly log: string;
  /** The attempt this process owns the log under. */
  readonly attempt: string;
  /** The life the log is kept under: its agent's life, whose logs a new
   * life never reads. */
  readonly life: string;
  /** The grant the ownership holds. */
  launch: number;
  /** How many runs of a body this journal started: a run's id is the
   * grant and this count. */
  private runs = 0;
  /** The entries, in order, from the floor. */
  readonly entries: Entry[] = [];
  /** The state the entries make. */
  state: LogState;
  /** The responses whose caller's ack was heard, each with the moment
   * it was heard, in memory. */
  readonly acked = new Map<string, number>();
  /** The head as last read. */
  head: LogHead;
  private last: number;
  private readonly scopes = new Map<string, Scope>();
  private chain: Promise<void> = Promise.resolve();
  private gate: Promise<void> | undefined;
  private openGate: (() => void) | undefined;
  private writing = 0;
  private quietWaiters: (() => void)[] = [];
  private unsure: string | undefined;
  private ended = false;
  /** Why the journal ended, for every append after. */
  private endedBy: string | undefined;
  /** The response acks on their way, by request: two deliveries of one
   * response await one write, so the log holds one completion of the
   * command, which a replay then meets once. */
  private readonly acking = new Map<string, Promise<Entry | undefined>>();
  /** The store the journal writes through: the process's own, or
   * one handed for a resume with every other reach held. */
  private handles: Store | undefined;
  /** Who hears a body's answer met in the history while the body runs. */
  onAnsweredInHistory: AnsweredInHistory | undefined;
  /** Asked when a replayed body reaches a command the log holds open
   * while the body's answer stands in the log past it: answers whether
   * the body was ended with the record, in which case the command
   * never runs. */
  onOpenCommandPastAnswer: AnsweredInHistory | undefined;
  /** What ends with this journal (its registration at the desk). */
  onEnd: (() => void) | undefined;
  /** Who hears every entry appended, for the sets outside the journal. */
  private readonly listeners = new Set<(entry: Entry) => void>();

  private constructor(log: string, attempt: string, life: string, launch: number, head: LogHead) {
    this.log = log;
    this.attempt = attempt;
    this.life = life;
    this.launch = launch;
    this.head = head;
    this.last = head.last;
    this.state = stateOf([]);
  }

  /** Opens a log for this process: the head taken by the grant (issued
   * here when none was handed), the rows read from the floor. Refused
   * in words, fenced, when the grant cannot take the head. */
  static async open(
    log: string,
    options: {
      attempt: string;
      /** The life the log is kept under: its agent's. */
      life: string;
      launch?: number | undefined;
    },
  ): Promise<Journal> {
    const handles = await planeStore();
    const logs = handles.logsOf(serviceOfLog(log), options.life);
    const launch = options.launch ?? (await logs.issue(log));
    let head: LogHead;
    try {
      head = await logs.own(log, options.attempt, launch);
    } catch (error) {
      if (logRefused(error, 'grant')) throw fencedByOwner(log, error.message);
      throw error;
    }
    const journal = new Journal(log, options.attempt, options.life, launch, head);
    await journal.load(handles);
    return journal;
  }

  /** A run's id for the next body this journal runs: the grant by which
   * this process owns the log, read at each record (a restored life owns
   * it by a newer one, and the body goes on as a later run), and the
   * run's count. */
  nextRun(): () => string {
    this.runs += 1;
    const count = this.runs;
    return () => `${String(this.launch)}.${String(count)}`;
  }

  private async load(handles: Store): Promise<void> {
    const read = await handles.logsOf(serviceOfLog(this.log), this.life).read(this.log, 0);
    if (read.head !== undefined) this.head = read.head;
    this.entries.length = 0;
    for (const row of read.rows) this.entries.push(entryOf(row));
    this.state = stateOf(this.entries);
    this.last = this.head.last;
  }

  /** Reads the log again from the store: a resume's road, the rows
   * gained past what this process knows taken in (a restored life
   * reads what the first life wrote after the freeze). Answers how
   * many came in. */
  async takeInTail(handles: Store): Promise<number> {
    const read = await handles
      .logsOf(serviceOfLog(this.log), this.life)
      .read(this.log, this.last + 1);
    if (read.head !== undefined) this.head = read.head;
    let taken = 0;
    for (const row of read.rows) {
      if (row.seq <= this.last) continue;
      const entry = entryOf(row);
      this.entries.push(entry);
      this.last = row.seq;
      this.apply(entry);
      taken += 1;
      for (const scope of this.scopes.values()) scope.noticed(entry, true);
      for (const listener of this.listeners) listener(entry);
    }
    return taken;
  }

  /** Moves the state by one entry the journal now holds. A DONE THAT
   * MOVES THE BOUNDARY, written here or taken in from the life before,
   * is the moment the log forgets: the state is read again from the
   * entries, as a process opening the log now would read it, the
   * mark's open state and the records past it, so this process
   * remembers of the log what a process started now would. The heard
   * acks of the responses that went are let go with them. */
  private apply(entry: Entry): void {
    const boundary = this.state.boundary?.seq;
    applyEntry(this.state, entry);
    if (this.state.boundary?.seq === boundary) return;
    this.state = stateOf(this.entries);
    for (const request of this.acked.keys())
      if (!this.state.taken.has(request)) this.acked.delete(request);
  }

  /** Takes the head anew under a new grant: a restored life's own.
   * Refused, fenced, when the grant cannot take it. */
  async reown(handles: Store, attempt: string, launch: number): Promise<void> {
    try {
      this.head = await handles
        .logsOf(serviceOfLog(this.log), this.life)
        .own(this.log, attempt, launch);
    } catch (error) {
      if (logRefused(error, 'grant')) throw fencedByOwner(this.log, error.message);
      throw error;
    }
    (this as { attempt: string }).attempt = attempt;
    this.launch = launch;
  }

  /** Hears every entry appended or taken in. */
  onEntry(listener: (entry: Entry) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** The scope of a replay: the program's one (`''`) over every lane,
   * or a body's own over its lane. Made at its first ask, from the
   * history as it stands. */
  scope(name: string, startedAt?: number): Scope {
    let scope = this.scopes.get(name);
    if (scope === undefined) {
      const owns =
        name === ROOT_LANE
          ? (): boolean => true
          : (entry: Entry): boolean => laneOfBody(entry) === name;
      scope = new Scope(this, name, owns, startedAt);
      this.scopes.set(name, scope);
    }
    return scope;
  }

  /** Forgets a body's scope once the body is over. */
  dropScope(name: string): void {
    this.scopes.delete(name);
  }

  /** Every scope's pending commands by lane, for the idle report. */
  pendingByLane(): Map<string, { waits: number; work: number }> {
    const lanes = new Map<string, { waits: number; work: number }>();
    for (const scope of this.scopes.values()) {
      for (const [lane, counts] of scope.pendingByLane()) {
        const known = lanes.get(lane) ?? { waits: 0, work: 0 };
        known.waits += counts.waits;
        known.work += counts.work;
        lanes.set(lane, known);
      }
    }
    return lanes;
  }

  /** A call id minted for a lane's command: the lane's own call and
   * the ordinal, replay-stable (a lane is a request id, and its
   * children are named by its call). The root lane's begin with the
   * log's name. */
  callIdFor(lane: string, ordinal: number): string {
    const base = lane === ROOT_LANE ? this.log : callIdOfRequest(lane);
    return `${base}-${String(ordinal)}`;
  }

  // --- The sets ------------------------------------------------------

  takenOf(request: string): Taken | undefined {
    return this.state.taken.get(request);
  }

  sentOf(request: string): Sent | undefined {
    return this.state.sent.get(request);
  }

  /** THE UNACKED: what the resend posts now. */
  unacked(now = wallNowMs()): { requests: RequestSent[]; responses: ResponseSent[] } {
    return {
      requests: unackedRequests(this.state),
      responses: owedResponses(this.state, this.acked, now),
    };
  }

  /** Whether a request is still among the unacked, read at the moment
   * of its post: one answered since the round began is posted no more. */
  requestUnacked(request: string): boolean {
    return requestUnacked(this.state, request);
  }

  /** Whether a response is still owed its caller, read at the moment
   * of its post. */
  responseOwed(request: string, now = wallNowMs()): boolean {
    return responseOwed(this.state, this.acked, request, now);
  }

  /** The caller's ack of a response was heard: resent no more. */
  noteResponseAcked(request: string): void {
    if (this.state.taken.has(request)) this.acked.set(request, wallNowMs());
  }

  /** What this log knows of a request a post brought: every arrival
   * asks it here, of the copy's own log and of a log it answers for,
   * and runs nothing for a request the log knows. */
  knows(request: string): Known | undefined {
    return knownOf(this.state, request);
  }

  // --- The records -----------------------------------------------------

  /** A request taken: its ack, written before the post is answered. */
  take(ack: RequestAck): Promise<Entry> {
    return this.append({ type: 'request ack', data: ack });
  }

  /** A body's answer: written before it is posted. */
  answer(response: ResponseSent): Promise<Entry> {
    return this.append({ type: 'response sent', data: response });
  }

  /** The response of a request sent from here, acked: written before
   * the post is answered; nothing when the request is unknown here or
   * acked already. */
  async ackResponse(request: string, outcome: ResponseAck['outcome']): Promise<Entry | undefined> {
    const sent = this.state.sent.get(request);
    if (sent === undefined || sent.ack !== undefined) return undefined;
    const pending = this.acking.get(request);
    if (pending !== undefined) return pending;
    const write = this.append(() => {
      // Read again in the chain's turn: a delivery that landed meanwhile
      // acked it, and a second completion of the command would hold a
      // replay waiting for a command that never comes again.
      const standing = this.state.sent.get(request);
      if (standing === undefined || standing.ack !== undefined) throw ackedMeanwhile();
      return {
        type: 'response ack',
        data: {
          request,
          parent: sent.sent.parent,
          ordinal: sent.sent.ordinal,
          outcome,
          at: wallNowMs(),
        },
      };
    })
      .then(
        (entry): Entry | undefined => entry,
        (error: unknown): Entry | undefined => {
          if (isAckedMeanwhile(error)) return undefined;
          throw error;
        },
      )
      .finally(() => {
        this.acking.delete(request);
      });
    this.acking.set(request, write);
    return write;
  }

  // --- The marks -------------------------------------------------------

  /** The records since the newest mark: the bound's unit. */
  sinceMark(): number {
    const mark = this.state.mark;
    if (mark === undefined) return this.entries.length;
    let since = 0;
    for (const entry of this.entries) if (entry.seq > mark.seq) since += 1;
    return since;
  }

  /** Whether a body is active: a request taken and not answered. */
  bodiesActive(): number {
    let active = 0;
    for (const taken of this.state.taken.values())
      if (taken.ack !== undefined && taken.response === undefined) active += 1;
    return active;
  }

  /** The mark: the open state written at the quiet moment, through
   * the gate a pause holds. Answers the mark's position. A task's
   * logical mark is declined, in the chain's own turn, while a body is
   * active: a take that landed since the look would stand below the
   * mark with no snapshot to continue it, and the next life would read
   * its history as lost. */
  async mark(options: { unlessBodiesActive?: boolean } = {}): Promise<number> {
    const entry = await this.append(
      () => {
        if (options.unlessBodiesActive === true && this.bodiesActive() > 0)
          throw markDeclined(this.bodiesActive());
        const at = wallNowMs();
        const started: CheckpointStarted = { at, open: openOf(this.state, this.acked, at) };
        return { type: 'checkpoint started', data: started };
      },
      { through: true },
    );
    return entry.seq;
  }

  /** The done: the snapshot named (none for a logical mark), and the log
   * truncated below the mark. A done already written for the mark is
   * written no second time. */
  async done(markSeq: number, snapshot: string | undefined): Promise<void> {
    // The mark must be one the log holds; a mark this done or a newer
    // one completed already is completed no second time.
    if (!this.state.marks.has(markSeq)) return;
    const completedAlready =
      this.state.boundary !== undefined && this.state.boundary.seq >= markSeq;
    if (!completedAlready) {
      // The done names its mark: a newer mark landing while this one
      // waits its turn in the chain is completed by nothing here, and
      // this one is completed whether or not it is the newest.
      await this.append(
        {
          type: 'checkpoint done',
          data: {
            at: wallNowMs(),
            mark: markSeq,
            ...(snapshot === undefined ? {} : { snapshot }),
          },
        },
        { through: true },
      );
    }
    // The truncation follows the boundary: the rows below the mark the
    // done completed leave, and only when the recovery reads that mark's
    // open state in their place.
    if (this.state.boundary?.seq !== markSeq) return;
    const handles = this.handles ?? (await planeStore());
    await handles
      .logsOf(serviceOfLog(this.log), this.life)
      .truncate(this.log, this.attempt, markSeq);
    this.head.floor = markSeq;
    // The rows below the mark leave the store, and the memory keeps of
    // them what a body still active needs: its ack and its records, so
    // a later attempt of that body replays its commands from the
    // records and runs none of them again.
    const active = (entry: Entry): boolean => {
      const parent =
        entry.type === 'request ack'
          ? entry.data.request
          : entry.type === 'request sent' ||
              entry.type === 'response ack' ||
              entry.type === 'observed'
            ? entry.data.parent
            : undefined;
      if (parent === undefined) return false;
      const taken = this.state.taken.get(parent);
      return taken !== undefined && taken.response === undefined;
    };
    const stays = (entry: Entry): boolean => entry.seq >= markSeq || active(entry);
    const kept = this.entries.filter(stays);
    this.entries.splice(0, this.entries.length, ...kept);
    // The marks below the floor went with their rows: no done names
    // one of them again.
    for (const seq of [...this.state.marks.keys()]) if (seq < markSeq) this.state.marks.delete(seq);
    // The engine follows: a slot whose records went holds nothing a
    // command of this life will ask for again.
    for (const scope of this.scopes.values()) scope.dropRecords((entry) => !stays(entry));
    noteIdleChange();
  }

  // --- The gate --------------------------------------------------------

  /** Holds every append not yet handed to the store behind the gate: a
   * pause raises it before it lets the store go. */
  holdWrites(): void {
    if (this.gate !== undefined) return;
    this.gate = new Promise<void>((resolve) => {
      this.openGate = resolve;
    });
  }

  /** Opens the gate: the appends that waited go on, in their order. */
  releaseWrites(): void {
    const open = this.openGate;
    this.gate = undefined;
    this.openGate = undefined;
    open?.();
  }

  /** Resolves once no append of this journal is at the store. */
  quiet(): Promise<void> {
    if (this.writing === 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      this.quietWaiters.push(resolve);
    });
  }

  /** Resolves once everything handed to the chain so far has settled. */
  async settled(): Promise<void> {
    for (;;) {
      const settling = this.chain;
      await settling;
      if (settling === this.chain) break;
    }
  }

  /** Ends this journal for good: nothing queued lands after, and the
   * bodies of its log are cut here, never retried. */
  end(): void {
    this.ended = true;
    this.endedBy ??=
      'this process let the log go (another process holds it, or this life resumed anew)';
  }

  /** Writes through the handles given from here (a resume's), or the
   * process's own when none. */
  useHandles(handles: Store | undefined): void {
    this.handles = handles;
  }

  // --- The append ------------------------------------------------------

  /** Appends one record under the head: serialized, write-ahead, the
   * fault seam met before and after. A record `through` the gate is the
   * pause's own mark. Answers the entry as the log holds it. */
  append(
    record: LogRecord | (() => LogRecord),
    options: { through?: boolean } = {},
  ): Promise<Entry> {
    // The gate holds an append before it joins the chain, so a record
    // through the gate (the pause's mark) never queues behind one that
    // waits for the resume; the appends released go on in their order.
    const chained = async (): Promise<Entry> => {
      while (options.through !== true && this.gate !== undefined) await this.gate;
      const run = this.chain.then(() => this.publish(record));
      this.chain = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    };
    return chained();
  }

  private async publish(given: LogRecord | (() => LogRecord)): Promise<Entry> {
    // A record made in its turn reads the state as every append before
    // it left it: the mark's open state counts every record that landed.
    const record = typeof given === 'function' ? given() : given;
    if (this.unsure !== undefined) throw unconfirmed(this.log, this.unsure);
    if (this.ended)
      throw journalEnded(this.log, this.endedBy ?? 'the journal ended before this append');
    this.writing += 1;
    try {
      const handles = this.handles ?? (await planeStore());
      return await this.write(handles.logsOf(serviceOfLog(this.log), this.life), record);
    } finally {
      this.writing -= 1;
      if (this.writing === 0) {
        const waiters = this.quietWaiters;
        this.quietWaiters = [];
        for (const wake of waiters) wake();
      }
    }
  }

  private async write(logs: Logs, record: LogRecord): Promise<Entry> {
    const seq = this.last + 1;
    // A body's record carries the moment the code resumed after the
    // command before it settled live, for a replay's clock.
    const stamped = this.stamped(record);
    const row = rowOf(stamped);
    const before = `${record.type}:before` as FaultPoint;
    const after = `${record.type}:after` as FaultPoint;
    crashAt(before);
    // The patience is time that passed since the write was first asked.
    const asked = wallElapsedMs();
    for (let tries = 1; ; tries += 1) {
      try {
        await logs.append(this.log, this.attempt, seq, row.type, row.text);
        break;
      } catch (error) {
        if (logRefused(error, 'owner')) {
          this.ended = true;
          this.endedBy = `another process owns it: ${error.message}`;
          throw fencedByOwner(this.log, error.message);
        }
        if (logRefused(error, 'moved')) {
          // Only the owner writes this log: a position taken is this
          // process's own earlier write whose answer was lost. The row
          // there says so, and the write goes on from it.
          // A read-back that fails is asked again within the patience;
          // past it the write's outcome is unknown, as the write's own
          // failure would be.
          let found: { seq: number; type: string; text: string } | undefined;
          for (;;) {
            try {
              const read = await logs.read(this.log, seq);
              found = read.rows.find((held) => held.seq === seq);
              break;
            } catch (reading) {
              if (wallElapsedMs() - asked >= unconfirmedPatienceMs())
                throw this.noteUnsure(
                  `${error.message}; the position could not be read back: ${reading instanceof Error ? reading.message : String(reading)}`,
                );
              await sleepMs(Math.min(200 * tries, 2000));
            }
          }
          if (found !== undefined && found.type === row.type && found.text === row.text) break;
          throw this.noteUnsure(error.message);
        }
        if (!storeTrouble(error) || wallElapsedMs() - asked >= unconfirmedPatienceMs()) {
          throw this.noteUnsure(error instanceof Error ? error.message : String(error));
        }
        await sleepMs(Math.min(200 * tries, 2000));
      }
    }
    // The entry the memory keeps is the reading of the row as it was
    // written, what a process opening the log reads: nothing of it is
    // the object its writer handed over, which the writer's code may
    // go on changing.
    const entry = entryOf({ seq, type: row.type, text: row.text });
    this.entries.push(entry);
    this.last = seq;
    this.head.last = seq;
    this.apply(entry);
    appendsCount += 1;
    appendsBytes += Buffer.byteLength(row.text);
    noteIdleChange();
    for (const scope of this.scopes.values()) scope.noticed(entry);
    for (const listener of this.listeners) listener(entry);
    crashAt(after);
    return entry;
  }

  /** A write of unknown outcome: the log is neither read nor written
   * by this process from here (every append fails with the cause), and
   * the served process is told once, to leave for a life that reads
   * the log as it stands. */
  private noteUnsure(cause: string): CernantoError {
    if (this.unsure === undefined) {
      this.unsure = cause;
      unsureListener?.(this.log, cause);
    }
    return unconfirmed(this.log, this.unsure);
  }

  /** The record with the replay clock's moment on it: a body record
   * carries the moment the code resumed after the last command settled
   * live, taken from the body's scope. */
  private stamped(record: LogRecord): LogRecord {
    if (
      record.type !== 'request sent' &&
      record.type !== 'response ack' &&
      record.type !== 'observed'
    )
      return record;
    const lane = record.data.parent;
    const scope = this.scopes.get(lane) ?? this.scopes.get(ROOT_LANE);
    const resumed = scope?.takeResumeMoment();
    if (resumed === undefined) return record;
    return { type: record.type, data: { ...record.data, r: resumed } } as LogRecord;
  }
}

/** The lane an entry belongs to as a body's: the parent of a body
 * record, the request of an answer, the take's own request. */
function laneOfBody(entry: Entry): string | undefined {
  switch (entry.type) {
    case 'request sent':
    case 'response ack':
    case 'observed':
      return entry.data.parent;
    case 'response sent':
      return entry.data.request;
    case 'request ack':
      return entry.data.request;
    default:
      return undefined;
  }
}

/** A write of unknown outcome: the store never said whether it took
 * the record. The journal that asked stops, and the log is read again
 * by whoever holds it next. */
/** Whether a failure is a write the log did not confirm: the record
 * may be stored, and the process leaves for the log to be read again. */
export function unconfirmedWrite(error: unknown): boolean {
  return error instanceof CernantoError && error.details?.['unconfirmed'] === true;
}

function unconfirmed(log: string, cause: string): CernantoError {
  return new CernantoError({
    kind: 'retryable',
    message: `the log ${log} did not confirm a write, which may be stored (${cause}); the log is read again`,
    details: { fenced: true, unconfirmed: true },
  });
}

/** Places the take ordinals on the entries as a scope meets them: the
 * engine keys a take by its order among the takes. */
function noteTakeOrdinal(entry: Entry, ordinal: number): void {
  takeOrdinals.set(entry, ordinal);
}

export { kernelSay };
