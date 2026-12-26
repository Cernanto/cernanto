// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The journal owns the fenced append chain and the durable delivery state.
// A scope replays one call, or every call of a service, which share its memory.
// A single queue orders requests, timer armings and completed operations.
// Only confirmed rows enter it. A send follows its request row, and a reply
// follows its answer row. A lost acknowledgement resends the same request.
//
// Number commands when issued. Deliver one completion per turn, after the
// issuing turn. Only work left open after recovery runs against the world.
// An application failure is the function's final outcome. Recovery replays
// the prefix on a fresh heap or continues a checkpoint at its recorded cut.

import { debuglog, isDeepStrictEqual } from 'node:util';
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
import type { AcceptedCall } from './transport.js';
import type { FaultPoint } from './faults.js';
import { LEASE_MS, RECORDING_SHAPE, processFacts } from './facts.js';
import { noteIdleChange } from './idle-signal.js';
import { supportedShape } from './execution.js';
import { JournalRows } from './payload.js';
import { readingOf } from './json.js';
import { attemptEnded, sleepMs } from './lifetime.js';
import {
  LogHolding,
  applyEntry,
  cancelledOutcome,
  callIdOfRequest,
  callParametersOf,
  commandKey,
  knownOf,
  unconfirmedTakings,
  openOf,
  owedResponses,
  requestUnacked,
  responseOwed,
  saysAgain,
  serviceOfLog,
  stateOf,
  unackedRequests,
} from './log.js';
import type {
  CallParameters,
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

/** A settled command: its answer, whether it came from the journal (a
 * replay) or from the world, and the ordinal it ran under. */
export interface Settled<Done> {
  done: Done;
  replayed: boolean;
  ordinal: number;
}

/** What a command declares. */
export interface JournalCommand<Done> {
  /** A call, provider operation, timer,
   * `cancel`, a program's `take` (request ack), a body's `answered`
   * (response sent). */
  kind: 'call' | 'lane' | 'timer' | 'cancel' | 'take' | 'answered';
  /** The words compared on replay beside the kind (a call's target, a
   * lane's label, the place in the code that armed a timer). */
  label?: string;
  /** The wire value expected at this position. */
  call?: CallParameters;
  /** A local provider cannot finish a write once the owner leaves. */
  mutation?: true;
  accepted?: (call: AcceptedCall) => void;
  /** A previously persisted intent was matched, on replay or restore.
   * The owner needs this before an unfinished command may resume. */
  onCreated?: (entry: Entry) => void;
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
  requireSent(): void | Promise<void>;
  unconfirmed(cause: string): Error;
  /** A synchronous observation shares the call's next operation number. */
  observe<T extends string | number>(live: () => T, site?: string): T;
  /** One synchronous reading from a bounded batch of samples at this site. */
  clock(live: () => number, site: string): number;
  /** Wait for all observation rows reserved so far, including held writes. */
  drawsLanded(): Promise<void>;
}

interface Pending {
  lane: string;
  ordinal: number;
  command: JournalCommand<unknown>;
  resolve: (settled: Settled<unknown>) => void;
  reject: (error: unknown) => void;
  activated: boolean;
  writingRequest?: Promise<Entry>;
  /** The line's turn the command was asked in. */
  turn: number;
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
  // A request can be abandoned before its row lands. Preserve its identity
  // until the held writes meet the imported suffix.
  expected?: Operation;
  creation?: Entry | undefined;
  completion?: Entry | undefined;
  /** A synchronous observation queued behind a checkpoint write gate. */
  observation?: Extract<LogRecord, { type: 'observed' }>;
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

interface Operation {
  kind: JournalCommand<unknown>['kind'] | 'clock' | 'random';
  label?: string;
  call?: CallParameters;
}

const CLOCK_BATCH_SIZE = 256;

/** Only consecutive reads in one synchronous stretch can share a row.
 * A historical row is immutable. Its samples occupy successive ordinals. */
interface ClockBatch {
  lane: string;
  site: string;
  values: number[];
  index: number;
  live: boolean;
}

function synchronous(entry: Entry): boolean {
  return entry.type === 'observed' && (entry.data.kind === 'clock' || entry.data.kind === 'random');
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
    ? answeredKey(pending.lane)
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
  private readonly pending = new Map<string, Pending>();
  private byOrdinal = new Map<string, Slot>();
  private releases: Entry[] = [];
  private releaseIndex = 0;
  private historyLeft = 0;
  private closedRequests = new Map<string, ClosedRequest>();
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
  private pumping = false;
  private pumpAgain = false;
  /** The last place the log holds a record of, by lane: how far the
   * lane's body was seen to ask. */
  private readonly lastPlace = new Map<string, number>();
  /** The recorded completions the line still has to hand or to
   * pass, each with whether it is history: one this attempt began with
   * or took in, which new work waits behind (`historyLeft` counts
   * those). One that landed live is handed by the line all the same, a
   * turn after it was written, and holds nothing back. */
  private lineRecords = new Map<Entry, boolean>();
  /** The line's count of the turns it has waited through: a
   * command asked in the turn the line is in is handed nothing in it. */
  private lineTurn = 0;
  /** The line is ending a body at its recorded answer, which says it
   * came from outside the body. */
  private endingByRecord = false;
  /** The bodies' ends this scope listens for, each with the lanes
   * whose commands end with it. */
  private readonly endings = new WeakMap<AbortSignal, Set<string>>();
  /** How many commands each lane's body had asked when it ended: what
   * its code asks after its end, in a branch it left running, is no
   * part of its path. */
  private readonly pathEnds = new Map<string, number>();
  private takes = 0;
  /** All synchronous observations through the last read, including
   * appends held behind the checkpoint gate. */
  private drawn: Promise<void> = Promise.resolve();
  private batch: ClockBatch | undefined;
  private elapsed = 0;
  private offset = 0;
  constructor(journal: Journal, name: string, owns: (entry: Entry) => boolean) {
    this.journal = journal;
    this.name = name;
    this.owns = owns;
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
        const lane = laneOfRelease(entry);
        return {
          key: laneKey(lane, entry.data.ordinal),
          lane,
          ordinal: entry.data.ordinal,
          creation: isCreation(entry),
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
    this.pending.clear();
    this.deferred.length = 0;
    this.releaseIndex = 0;
    this.byOrdinal = new Map();
    this.releases = [];
    this.closedRequests = new Map();
    this.takes = 0;
    this.drawn = Promise.resolve();
    this.batch = undefined;
    this.elapsed = 0;
    this.offset = 0;
    this.bodies.clear();
    this.endedAt = undefined;
    this.lastPlace.clear();
    this.pathEnds.clear();
    const count = { takes: 0 };
    for (const entry of this.journal.entriesOf(this.name)) {
      if (this.liveFromStart) break;
      if (!this.owns(entry)) continue;
      const placed = this.place(entry, count);
      if (placed === undefined) continue;
      if (entry.type === 'request ack') this.bodies.add(entry.data.request);
      this.note(placed, entry, true);
      // What the code had asked has its place in the line: the
      // line tells the code nothing that was written after an ask until
      // the code has asked it again.
      if (placed.creation) this.releases.push(entry);
    }
    this.takes = count.takes;
    this.lineRecords = new Map(this.releases.map((entry) => [entry, true]));
    this.historyLeft = this.lineRecords.size;
  }

  /** Notes one placed record in the slots: a creation opens its slot
   * (a newer creation of the same command supersedes the earlier pair),
   * a completion closes it (one that says "again" clears the slot, so the next creation starts anew, and is released to
   * nobody). Answers whether the record is a completion of the current
   * slot, released in its turn. */
  private note(placed: Placed, entry: Entry, atReset: boolean): boolean {
    const { lane, ordinal, key } = placed;
    // A subscription is part of its call, not a second command.
    if (entry.type === 'observed' && entry.data.kind === 'accepted') {
      if (atReset) this.releases.push(entry);
      return true;
    }
    let last = ordinal;
    if (entry.type === 'observed' && entry.data.kind === 'clock') {
      const samples: unknown = entry.data.answer;
      if (
        !Array.isArray(samples) ||
        !samples.length ||
        samples.length > CLOCK_BATCH_SIZE ||
        !samples.every((value: unknown) => typeof value === 'number' && Number.isFinite(value))
      ) {
        this.offPath(`invalid clock batch at operation ${String(ordinal)}`);
        return false;
      }
      last += samples.length - 1;
    }
    if (last > (this.lastPlace.get(lane) ?? 0)) this.lastPlace.set(lane, last);
    const slot = this.byOrdinal.get(key);
    if (slot?.expected !== undefined) {
      try {
        this.heldTo(ordinal, { creation: entry }, slot.expected);
      } catch {
        return false;
      }
      delete slot.expected;
    }
    // The restored heap already used these values. Match the complete
    // input before replacing the locally queued append with the old row.
    if (slot?.observation !== undefined) {
      const expected = slot.observation.data;
      if (
        entry.type !== 'observed' ||
        expected.kind !== entry.data.kind ||
        expected.site !== entry.data.site ||
        !isDeepStrictEqual(expected.answer, entry.data.answer)
      ) {
        this.offPath(
          `the restored ${expected.kind} at ${expected.site ?? 'unknown'} differs from the journal`,
        );
        return false;
      }
      delete slot.observation;
    }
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

  /** Import and local publication share the same slot index. A tail may
   * finish a command or a whole function already waiting at the write gate. */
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
    if (this.diverged !== undefined) return;
    if (entry.type === 'observed' && entry.data.kind === 'cancelled' && this.name !== ROOT_LANE) {
      // Only services rebuild shared memory. A task can stop immediately
      // once its stop is durable, even if its next operation is pending.
      this.journal.onCancellation?.(entry.data.parent);
      return;
    }
    if (
      entry.type === 'observed' &&
      (entry.data.kind === 'cancelled' || entry.data.kind === 'accepted')
    ) {
      this.release(entry, imported);
      return;
    }
    if (synchronous(entry) && !imported) return;
    if (!completion) {
      if (placed.creation && imported && waiting !== undefined && !this.meets(waiting, placed))
        return;
      if (placed.creation && imported) this.release(entry);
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
          this.release(entry);
        }
      }
      return;
    }
    const pending = this.pending.get(placed.key);
    // ONE ROAD. A completion that lands for a command at work is
    // handed by the line, in the log's order and a turn after it was
    // written, whoever wrote it: the command's own run, the desk, the
    // resend, or another life whose tail was taken in. So the code is
    // told in the order the log holds, on a first run as on a replay.
    // A record of another life ends the run where it listens; one that
    // landed live holds no new work back.
    if (imported && pending !== undefined && !this.meets(pending, placed)) return;
    const live = pending?.activated === true && !imported;
    if (imported && pending?.activated === true) pending.own.abort();
    // A record nobody can take (its body is over, or its command was
    // asked and waits no more) has no place in the line: nothing waits
    // behind it, not for a turn.
    const nobodys = pending === undefined && (!this.bodyInHand(entry) || this.askedAlready(entry));
    this.release(entry, !live, !nobodys);
  }

  /** A record that lands
   * under a command that waits (a tail taken in under a heap that had
   * asked the command already) is held to the command as one found at
   * the ask is: a record of another command at its place is a body off
   * its log's path, which the scope says, and the command ends with the
   * words and takes nothing of the record. A take is the program's own
   * and has nothing to be held to. */
  private meets(waiting: Pending, placed: Placed): boolean {
    const recorded = this.byOrdinal.get(placed.key);
    if (recorded === undefined || placed.lane === ROOT_LANE) return true;
    try {
      this.heldTo(placed.ordinal, recorded, waiting.command);
      if (placed.creation && recorded.creation !== undefined)
        waiting.command.onCreated?.(recorded.creation);
      return true;
    } catch {
      return false;
    }
  }

  /** Queues a recorded completion for the pump, which hands it to its
   * command in the recorded order. */
  private release(entry: Entry, history = true, taken = true): void {
    this.releases.push(entry);
    if (taken) {
      this.lineRecords.set(entry, history);
      if (history) this.historyLeft += 1;
    }
    this.pump();
  }

  /** The line is past a record: handed, passed by or passed on. */
  private past(entry: Entry): void {
    this.releaseIndex += 1;
    const history = this.lineRecords.get(entry);
    if (history === undefined) return;
    this.lineRecords.delete(entry);
    if (history) this.historyLeft -= 1;
  }

  isReplaying(): boolean {
    return this.historyLeft > 0;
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
      requireSent: () => scope.requireSent(name),
      unconfirmed: (cause) => scope.journal.noteUnsure(cause),
      observe: (live, site) => scope.observe(live, name, site),
      clock: (live, site) => scope.clock(live, name, site),
      drawsLanded: () => scope.drawsLanded(),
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
    if (this.historyLeft > 0 || this.deferred.length > 0 || this.lineRecords.size > 0) return;
    this.releases = [];
    this.releaseIndex = 0;
    const ended = new Set<string>();
    for (const [key, slot] of this.byOrdinal) {
      if (this.pending.has(key) || slot.observation !== undefined) continue;
      if (slot.creation !== undefined && !gone(slot.creation)) continue;
      if (slot.completion !== undefined && !gone(slot.completion)) continue;
      this.byOrdinal.delete(key);
      if (slot.completion?.type === 'response sent') ended.add(slot.completion.data.request);
    }
    for (const [key, closed] of this.closedRequests)
      if (!this.pending.has(key) && gone(closed.creation)) this.closedRequests.delete(key);
    if (ended.size === 0) return;
    for (const lane of ended) {
      this.counters.delete(lane);
      this.lastPlace.delete(lane);
      this.pathEnds.delete(lane);
    }
  }

  /** Whether the history holds the completion of a lane's answer. */
  answeredInHistory(request: string): boolean {
    return this.byOrdinal.get(answeredKey(request))?.completion !== undefined;
  }

  /** Returning with an unsent call would silently discard the request.
   * Timers and races with a durable request are safe to leave behind. */
  requireSent(lane: string): void | Promise<void> {
    for (const [key, pending] of this.pending) {
      if (pending.lane !== lane) continue;
      const slot = this.byOrdinal.get(key);
      if (pending.command.mutation && !slot?.completion)
        throw new CernantoError({
          kind: 'terminal',
          message: `the function returned before ${pending.command.label ?? 'a write'} finished. Await the operation and check its outcome before retrying`,
        });
      if (pending.command.kind !== 'call') continue;
      // The store can commit before its acknowledgement reaches us.
      // Only a request already at the store can race this check.
      if (pending.writingRequest && slot?.creation === undefined)
        return pending.writingRequest.then(() => this.requireSent(lane));
      if (
        slot?.creation !== undefined ||
        slot?.completion !== undefined ||
        this.closedRequests.has(key)
      )
        continue;
      // A creation still selecting its destination or queued at the
      // gate must not reach the store after we report an unsent call.
      pending.letGo = true;
      pending.own.abort();
      throw new CernantoError({
        kind: 'terminal',
        message: `the function returned before ${pending.command.label ?? 'a call'} was sent. Await the call, or await its acceptance with wait: false`,
      });
    }
  }

  /** How many durable operations one lane has outstanding. */
  outstanding(lane: string): number {
    let count = 0;
    for (const pending of this.pending.values())
      if (pending.lane === lane && pending.command.kind !== 'take') count += 1;
    return count;
  }

  /** What each main lane has pending, for the idle report: the
   * journaled waits (a call's response awaited, a timer armed) and the
   * work (a lane operation to the world, an answer on its way out); the
   * kernel's own commands count as neither. */
  pendingByLane(): Map<string, { waits: number; work: number }> {
    const lanes = new Map<string, { waits: number; work: number }>();
    for (const pending of this.pending.values()) {
      const main = pending.lane;
      const kind = pending.command.kind;
      if (kind === 'take' || kind === 'cancel' || kind === 'answered') continue;
      const lane = lanes.get(main) ?? { waits: 0, work: 0 };
      if (kind === 'call' || kind === 'timer' || !pending.activated) lane.waits += 1;
      else lane.work += 1;
      lanes.set(main, lane);
    }
    return lanes;
  }

  /** Reserve positions synchronously, before any operation can yield.
   * An async command and a read use exactly the same path checks. */
  private next(lane: string, operation: Operation): number {
    if (this.diverged !== undefined) throw this.diverged;
    const ordinal = (this.counters.get(lane) ?? 0) + 1;
    this.heldWithinPath(ordinal, operation, lane);
    this.counters.set(lane, ordinal);
    const key = laneKey(lane, ordinal);
    const slot = this.byOrdinal.get(key);
    const closed = this.closedRequests.get(key);
    if (slot !== undefined || closed !== undefined) {
      this.heldTo(ordinal, slot ?? { creation: closed?.creation }, operation);
    }
    return ordinal;
  }

  private endBatch(): void {
    const batch = this.batch;
    this.batch = undefined;
    if (batch !== undefined && batch.index < batch.values.length)
      throw this.offPath(`the code skipped a recorded clock read at ${batch.site}`);
  }

  observe<T extends string | number>(live: () => T, lane: string, site = 'draw'): T {
    this.endBatch();
    const ordinal = this.next(lane, { kind: 'random', label: site });
    const entry = this.byOrdinal.get(laneKey(lane, ordinal))?.completion;
    if (entry?.type === 'observed') {
      this.pump();
      return entry.data.answer as T;
    }
    const answer = live();
    this.recordObservation(lane, {
      type: 'observed',
      data: { parent: lane, ordinal, kind: 'random', site, answer, at: wallNowMs() },
    });
    return answer;
  }

  /** One clock across all calls sharing service memory. Resume elapsed time from
   * the last historical sample even in a younger process. */
  private clock(live: () => number, lane: string, site: string): number {
    if (!site.startsWith('elapsed:')) return this.sample(live, lane, site);
    this.elapsed = this.sample(
      () => {
        const now = live();
        this.offset = Math.max(this.offset, this.elapsed - now);
        return now + this.offset;
      },
      lane,
      site,
    );
    return this.elapsed;
  }

  private sample(live: () => number, lane: string, site: string): number {
    if (this.diverged !== undefined) throw this.diverged;
    const current = this.batch;
    if (
      current !== undefined &&
      current.lane === lane &&
      current.site === site &&
      (current.index < current.values.length || (current.live && current.index < CLOCK_BATCH_SIZE))
    ) {
      // The entire row was validated at its first ordinal. No other
      // operation can take a position inside the row.
      this.counters.set(lane, (this.counters.get(lane) ?? 0) + 1);
      if (current.live) current.values.push(live());
      return current.values[current.index++] as number;
    }
    this.endBatch();
    const ordinal = this.next(lane, { kind: 'clock', label: site });
    const entry = this.byOrdinal.get(laneKey(lane, ordinal))?.completion;
    if (entry?.type === 'observed') {
      const values = entry.data.answer as number[];
      this.batch = { lane, site, values, index: 1, live: false };
      this.pump();
      return values[0] as number;
    }
    const value = live();
    const batch = { lane, site, values: [value], index: 1, live: true };
    this.batch = batch;
    queueMicrotask(() => {
      if (this.batch === batch) this.batch = undefined;
    });
    this.recordObservation(lane, {
      type: 'observed',
      data: { parent: lane, ordinal, kind: 'clock', site, answer: batch.values, at: wallNowMs() },
    });
    return value;
  }

  /** A linked operation cannot act on a value until its row is durable. */
  private recordObservation(lane: string, record: Extract<LogRecord, { type: 'observed' }>): void {
    if (this.diverged !== undefined) throw this.diverged;
    if (this.answeredInHistory(lane))
      throw this.offPath(`the code read an extra ${record.data.kind} after its recorded answer`);
    const attempt = this.attempt;
    const key = laneKey(lane, record.data.ordinal);
    const slot: Slot = { observation: record };
    this.byOrdinal.set(key, slot);
    const landed = this.journal
      .append(() => {
        if (attempt !== this.attempt) throw attemptEnded();
        if (this.diverged !== undefined) throw this.diverged;
        if (slot.completion !== undefined) throw new RecordStands(slot.completion);
        if (this.answeredInHistory(lane))
          throw this.offPath(
            `the code read an extra ${record.data.kind} after its recorded answer`,
          );
        return record;
      })
      .then(
        () => undefined,
        (error: unknown) => {
          if (!(error instanceof RecordStands)) throw error;
        },
      );
    landed.catch((error: unknown) => {
      if (attempt !== this.attempt) return;
      this.failReplay(error instanceof Error ? error : new Error(String(error)));
    });
    const after = this.drawn.then(() => landed);
    after.catch(() => undefined);
    this.drawn = after;
  }

  /** Resolves once the log holds every synchronous input so far. */
  drawsLanded(): Promise<void> {
    return this.drawn;
  }

  /** Runs one command: matched against the history when the history
   * holds it, settled in the world otherwise. */
  command<Done>(asked: JournalCommand<Done>, lane: string): Promise<Settled<Done>> {
    if (this.diverged !== undefined) throw this.diverged;
    const ends = asked.ends;
    // A command of a body that ended already is asked past the body's
    // path: the path's end is where the body stood when it ended.
    if (ends?.aborted === true) this.ended(lane);
    this.endBatch();
    const ordinal = asked.kind === 'answered' ? 0 : this.next(lane, asked);
    const key = asked.kind === 'answered' ? answeredKey(lane) : laneKey(lane, ordinal);
    if (asked.kind === 'answered') {
      this.ended(lane);
      this.bodies.delete(lane);
    }
    if (ends !== undefined && !ends.aborted) {
      const lanes = this.endings.get(ends);
      if (lanes !== undefined) lanes.add(lane);
      else {
        const ending = new Set([lane]);
        this.endings.set(ends, ending);
        ends.addEventListener(
          'abort',
          () => {
            for (const ended of ending) this.ended(ended);
            this.bodyEnded(ends);
          },
          { once: true },
        );
      }
    }
    const slot = this.byOrdinal.get(key);
    if (slot?.creation !== undefined) asked.onCreated?.(slot.creation);
    if (slot === undefined && lane !== ROOT_LANE && ordinal > 0 && this.journal.writesHeld()) {
      this.byOrdinal.set(key, {
        expected: {
          kind: asked.kind,
          ...(asked.label === undefined ? {} : { label: asked.label }),
          ...(asked.call ? { call: asked.call } : {}),
        },
      });
    }
    return new Promise<Settled<Done>>((resolve, reject) => {
      const pending: Pending = {
        lane,
        ordinal,
        command: asked as unknown as JournalCommand<unknown>,
        resolve: resolve as (settled: Settled<unknown>) => void,
        reject,
        activated: false,
        turn: this.lineTurn,
        attempt: this.attempt,
        signal: this.attemptSignal,
        own: new AbortController(),
      };
      this.pending.set(key, pending);
      if (slot?.completion !== undefined) {
        this.pump();
        return;
      }
      // A COMMAND THAT THE LOG DOES NOT COMPLETE WAITS FOR THE HISTORY'S
      // END, a timer still running at the stop like a call still out:
      // the life that asked it went on to what the log holds without
      // its end, so it cannot have ended before any of that. What waits
      // for the history's end starts in the order it was asked in: a
      // command asked while older ones still wait joins them.
      if (this.isReplaying() || this.deferred.length > 0) {
        this.deferred.push(pending);
        this.pump();
        return;
      }
      void this.activate(pending, key);
    });
  }

  /** A BODY ENDED: its function answered, or it was ended from outside.
   * What it still waited for is told to nobody, on a replay as on its
   * first run. A command at work ends by its own run. One that waits
   * for the line to tell it, or for the history's end to start it, is
   * told here that its attempt ended; where the log holds its
   * completion, the record is nobody's and the line passes it. So a
   * call a function left out when it answered is not answered to the
   * function's code by a replay either. A BODY THAT A RECORD ENDS ENDS
   * WHOLE: every command of it, the ones at work among them, ends here
   * by the record, so a timer that still ran fires for nobody. */
  private bodyEnded(ends: AbortSignal): void {
    const byRecord = this.endingByRecord;
    let letGo = false;
    for (const [key, pending] of [...this.pending]) {
      if (pending.command.ends !== ends) continue;
      const atWork = pending.activated && this.byOrdinal.get(key)?.completion === undefined;
      if (atWork && !byRecord) continue;
      this.pending.delete(key);
      const waiting = this.deferred.indexOf(pending);
      if (waiting !== -1) this.deferred.splice(waiting, 1);
      pending.letGo = true;
      if (atWork) pending.own.abort();
      pending.reject(byRecord ? endedByHistory() : attemptEnded());
      letGo = true;
    }
    if (letGo) this.pump();
  }

  /** A lane's body ended: its path ends where it stands, once. */
  private ended(lane: string): void {
    if (!this.pathEnds.has(lane)) this.pathEnds.set(lane, this.counters.get(lane) ?? 0);
  }

  /** How many commands the body of a lane asked on its path: to its
   * end, or so far. */
  private askedOnPath(lane: string): number {
    return this.pathEnds.get(lane) ?? this.counters.get(lane) ?? 0;
  }

  /** The scope says that a body is off the path of its log, and answers
   * the words the body ends with. */
  private offPath(what: string): CernantoError {
    const error = offPathError(what);
    this.failReplay(error);
    return error;
  }

  private failReplay(error: Error): void {
    if (this.diverged !== undefined) return;
    this.diverged = error;
    for (const pending of this.pending.values()) {
      pending.letGo = true;
      pending.own.abort();
      pending.reject(error);
    }
    this.pending.clear();
    this.deferred.length = 0;
    this.onDiverge?.(error);
  }

  /** The application issues no more commands after its lifetime ends.
   * Keep this count until the cut, including while an answer waits at the gate. */
  pathEnd(lane: string): { asked: number } {
    return { asked: this.askedOnPath(lane) };
  }

  private recordedCount(lane: string): number | undefined {
    const answer = this.byOrdinal.get(answeredKey(lane))?.completion;
    return answer?.type === 'response sent' ? answer.data.asked : undefined;
  }

  private heldWithinPath(ordinal: number, asked: Operation, lane: string): void {
    if (this.pathEnds.has(lane) || !this.bodies.has(lane)) return;
    const count = this.recordedCount(lane);
    if (count === undefined || ordinal <= count) return;
    throw this.offPath(
      `the code's operation ${String(ordinal)} is ${saidOf(asked.kind, asked.label)} but the journal ` +
        `recorded its body's answer after ${operations(count)}`,
    );
  }

  /** The check is symmetric. Either the heap or the log can reach the end
   * first. An external termination has no application command count. */
  private checkPath(lane: string, finished: boolean): Error | undefined {
    if (this.diverged !== undefined) return this.diverged;
    const asked = this.askedOnPath(lane);
    const recorded = this.recordedCount(lane);
    if (!finished && recorded !== undefined && asked > recorded) {
      const extra = this.pending.get(laneKey(lane, recorded + 1));
      if (extra !== undefined) {
        return this.offPath(
          `the code's operation ${String(extra.ordinal)} is ${saidOf(extra.command.kind, extra.command.label)} ` +
            `but the journal recorded its body's answer after ${operations(recorded)}`,
        );
      }
    }
    if (recorded !== undefined && (asked > recorded || (finished && asked !== recorded)))
      return this.offPath(
        `the code ${finished ? 'answered after' : 'asked'} ${operations(asked)} but the journal ` +
          `recorded its body's answer after ${operations(recorded)}`,
      );
    if (finished && (this.lastPlace.get(lane) ?? 0) > asked) {
      const next = this.byOrdinal.get(laneKey(lane, asked + 1));
      const held = next?.creation ?? next?.completion;
      return this.offPath(
        `the code answered after ${operations(asked)} but the journal recorded ` +
          (held === undefined
            ? operations(this.lastPlace.get(lane) ?? 0)
            : `${saidOf(kindOfEntry(held), labelOfEntry(held))} as operation ${String(asked + 1)}`),
      );
    }
    return undefined;
  }

  endsOffPath(lane: string): Error | undefined {
    return this.checkPath(lane, true);
  }

  /** Only the ordered queue may settle a recorded command. */
  private handOver(pending: Pending, key: string, record: Entry, replayed: boolean): void {
    this.pending.delete(key);
    pending.letGo = true;
    if (pending.activated) pending.own.abort();
    try {
      pending.resolve({
        done: this.settled(pending.command, key, record),
        replayed,
        ordinal: pending.ordinal,
      });
    } catch (error) {
      pending.reject(error);
    }
  }

  /** Holds a command to the record that stands for its place: another
   * command asked there is a body off its log's path, which the scope
   * says and the body ends with. */
  private heldTo(ordinal: number, recorded: Slot, asked: Operation): void {
    try {
      this.assertMatches(ordinal, recorded, asked);
    } catch (error) {
      if (error instanceof Error) this.failReplay(error);
      throw error;
    }
  }

  private assertMatches(ordinal: number, slot: Slot, asked: Operation): void {
    const recorded = slot.creation ?? slot.completion;
    if (recorded === undefined) return;
    const kind = kindOfEntry(recorded);
    const label = labelOfEntry(recorded);
    if (
      kind !== asked.kind ||
      (label !== undefined && asked.label !== undefined && label !== asked.label)
    ) {
      throw offPathError(
        `the code's operation ${String(ordinal)} is ${saidOf(asked.kind, asked.label)} ` +
          `but the journal recorded ${saidOf(kind, label)}`,
      );
    }
    if (asked.call !== undefined) {
      const held =
        recorded.type === 'request sent'
          ? callParametersOf(recorded.data)
          : recorded.type === 'response ack'
            ? recorded.data.call
            : undefined;
      if (!isDeepStrictEqual(held, asked.call))
        throw offPathError(
          `the arguments or options of ${saidOf(asked.kind, asked.label)} at operation ${String(ordinal)} differ from the journal`,
        );
    }
  }

  private importing = false;

  /** Nothing is delivered until every surviving slot has been validated. */
  importTail(entries: readonly Entry[]): void {
    this.importing = true;
    try {
      for (const entry of entries) this.noticed(entry, true);
      // Counts alone cannot validate a queued read. An asynchronous
      // command can be abandoned before its request row exists. A read
      // used by the heap must have landed before the recorded answer.
      for (const { observation } of this.byOrdinal.values()) {
        if (observation !== undefined && this.answeredInHistory(observation.data.parent)) {
          this.offPath(
            `the restored ${observation.data.kind} at operation ${String(observation.data.ordinal)} is missing before the recorded answer`,
          );
          return;
        }
      }
      // A queued local answer is already past the end of its function.
      // A suffix can extend it even if it contains no final answer yet.
      const lanes = new Set(entries.map(laneOfBody));
      for (const lane of lanes) {
        if (this.diverged !== undefined) return;
        if (lane === undefined) continue;
        const finished = this.pathEnds.has(lane);
        if (finished || this.bodies.has(lane)) this.checkPath(lane, finished);
      }
    } finally {
      this.importing = false;
    }
    this.pump();
  }

  private pump(): void {
    if (this.importing || this.diverged !== undefined) return;
    if (this.pumping) {
      // What changed while the line was at a step is looked at once the
      // step is over: the line never stops on what it read before.
      this.pumpAgain = true;
      return;
    }
    this.pumping = true;
    this.pumpAgain = false;
    void (async () => {
      try {
        for (;;) {
          // The history is told: what waited for its end starts
          // now, before the line hands what landed since.
          if (this.diverged !== undefined) return;
          this.startDeferred();
          const next = this.releases[this.releaseIndex];
          if (next !== undefined && !this.lineRecords.has(next)) {
            this.past(next);
            continue;
          }
          if (next === undefined) break;
          // Cancellation is an external input. Its position in the WAL
          // determines which earlier continuations run, even on a live copy.
          if (next.type === 'observed' && next.data.kind === 'cancelled') {
            this.past(next);
            this.journal.onCancellation?.(next.data.parent);
            await nextTurn();
            this.lineTurn += 1;
            continue;
          }
          const key = keyOfRelease(next);
          if (isCreation(next) || synchronous(next)) {
            // AN ASK IN ITS PLACE. The code asked this command
            // before anything written after it was told: the line goes on
            // once the code has asked it again, or can no longer.
            if (this.pending.has(key) || this.askedAlready(next) || !this.bodyInHand(next)) {
              this.past(next);
              continue;
            }
            debug('%s: waiting for the ask of %s (%s)', this.journal.log, key, next.type);
            break;
          }
          // A word that closed a request and only says again, where the
          // log holds a newer request of the same command, is nobody's
          // answer: the command goes on to the pair that follows.
          if (
            next.type === 'response ack' &&
            saysAgain(next.data.outcome) &&
            this.byOrdinal.get(key)?.request !== undefined &&
            this.byOrdinal.get(key)?.request !== next.data.request
          ) {
            this.past(next);
            continue;
          }
          const pending = this.pending.get(key);
          if (pending === undefined) {
            if (!this.bodyInHand(next) || this.askedAlready(next)) {
              debug(
                '%s: passing by %s (%s): its command is over',
                this.journal.log,
                key,
                next.type,
              );
              this.past(next);
              continue;
            }
            // A body's answer the history holds, whose body still runs
            // on this attempt, where the record itself says that the
            // answer came from outside the body (it was cancelled, or
            // answered in its place when its copy was replaced): the
            // program ends the body here, once, and the record waits
            // where it is for the answer that the ended body's end asks
            // for, which settles from it as every replayed body's answer
            // does. What the body still waited for is ended by the
            // record, and no timer of it fires. Any other answer is the
            // body's own, a failure of its code as much as a result: the
            // line waits for the body to come to it by itself.
            if (next.type === 'response sent' && this.endedAt !== next) {
              this.endingByRecord = true;
              try {
                if (this.journal.onAnsweredInHistory?.(next, this.name) === true)
                  this.endedAt = next;
              } finally {
                this.endingByRecord = false;
              }
            }
            debug('%s: waiting for the command of %s (%s)', this.journal.log, key, next.type);
            break;
          }
          if (pending.turn === this.lineTurn) {
            await nextTurn();
            this.lineTurn += 1;
            continue;
          }
          debug('%s: releasing %s (%s)', this.journal.log, key, next.type);
          const live = this.lineRecords.get(next) === false;
          this.past(next);
          if (next.type === 'observed' && next.data.kind === 'accepted') {
            try {
              pending.command.accepted?.(readingOf(next.data.answer) as AcceptedCall);
            } catch (error) {
              // The acceptance is durable. A subscriber failure belongs
              // to this call and must leave other service lanes runnable.
              pending.own.abort();
              pending.reject(error);
              pending.letGo = true;
              this.pending.delete(key);
            }
          } else this.handOver(pending, key, next, !live);
          await nextTurn();
          this.lineTurn += 1;
        }
        this.startDeferred();
      } finally {
        this.pumping = false;
      }
      if (this.pumpAgain) {
        this.pump();
        return;
      }
      const waitingFor = this.releases[this.releaseIndex];
      if (waitingFor !== undefined && this.pending.has(keyOfRelease(waitingFor))) this.pump();
    })();
  }

  /** Starts what waited for the history's end, once it is told, in the
   * order it was asked in. */
  private startDeferred(): void {
    if (this.isReplaying() || this.deferred.length === 0) return;
    const waiting = this.deferred.splice(0);
    for (const pending of waiting) void this.activate(pending, keyOfPending(pending));
  }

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
    const lane = laneOfRelease(completion);
    return lane === ROOT_LANE || this.bodies.has(lane);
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
      const lane = pending.lane;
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
        // A record the line holds, or handed, is the line's.
        if (this.lineRecords.has(stood) || pending.letGo === true) return;
        settle();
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
              // A FAILURE FOR GOOD IS HANDED BY THE LINE, LIKE AN ANSWER: it
              // is the command's completion, and the code hears it in the
              // order the log holds, the answers of its other commands
              // written before it first.
              if (this.lineRecords.has(completion) || pending.letGo === true) return;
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
              const writing: Promise<Entry> = this.journal.append(() => {
                if (ended()) throw attemptEnded();
                // A creation standing for the ordinal (the retry's, or the
                // first life's taken in at a resume while this one waited
                // behind the gate): the command goes on from it.
                const standing = this.byOrdinal.get(key)?.creation;
                if (standing !== undefined) throw new RecordStands(standing);
                if (this.closedRequests.get(key) !== from) throw new MadeFromAnother();
                if (made.type === 'request sent') pending.writingRequest = writing;
                return made;
              });
              creation = await writing;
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
            } finally {
              delete pending.writingRequest;
            }
            if (ended()) {
              settle();
              pending.reject(attemptEnded());
              return;
            }
          }
        }
        // An end recorded before the run began (a tail taken in
        // while the making waited behind the gate) is the command's end:
        // its run would wait for an answer nobody hands it again.
        const before = recordedMeanwhile();
        if (before !== undefined) {
          settleFrom(before);
          return;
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
        // A completion the line holds, or took in hand, is the line's to
        // tell.
        if (
          completion !== undefined &&
          (this.lineRecords.has(completion) || pending.letGo === true)
        )
          return;
        settle();
        pending.resolve({ done, replayed: false, ordinal });
        return;
      }
    } catch (error) {
      settle();
      pending.reject(error);
    }
  }
}

/** The words of a body off the path of its log. */
function offPathError(what: string): CernantoError {
  return new CernantoError({
    kind: 'terminal',
    message:
      `journal mismatch on replay: ${what}. The code took a different path on replay than it took live; ` +
      'the usual causes: unseeded randomness, machine-varying reads inside a granted package, ' +
      'nondeterministic command output, or live values crossing awaits',
  });
}

/** A command as the words name it: its kind, and its label where it
 * has one. */
function saidOf(kind: string, label: string | undefined): string {
  return label === undefined ? kind : `${kind} "${label}"`;
}

/** A number of a body's commands, in words. */
function operations(count: number): string {
  return count === 1 ? '1 operation' : `${String(count)} operations`;
}

function isCreation(entry: Entry): boolean {
  return (
    entry.type === 'request sent' ||
    (entry.type === 'observed' && (entry.data.phase === 'armed' || entry.data.phase === 'started'))
  );
}

/** The lane of a release record. */
function laneOfRelease(entry: Entry): string {
  switch (entry.type) {
    case 'request sent':
    case 'response ack':
      return entry.data.parent;
    case 'observed':
      return entry.data.parent;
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
  if (entry.type === 'observed' && synchronous(entry)) return entry.data.site;
  if (entry.type === 'observed' && (entry.data.kind === 'lane' || entry.data.kind === 'cancel'))
    return typeof entry.data.ask === 'string' ? entry.data.ask : undefined;
  // A timer numbered among its body's commands is known by the place
  // in the code that armed it.
  if (entry.type === 'observed' && entry.data.kind === 'timer') return entry.data.place;
  return undefined;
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
  /** The same entries by the body each belongs to, in the same order:
   * what a body's replay reads, so that a call's start costs what the
   * call wrote and not what the log holds. Every entry taken into
   * `entries` is taken in here by `keep`, and a cut makes it again from
   * what stayed. */
  private readonly ofLane = new Map<string, Entry[]>();
  /** The state the entries make. */
  state: LogState;
  /** The responses whose caller's ack was heard, each with the moment
   * it was heard, in memory. */
  readonly acked = new Map<string, number>();
  /** What the log holds for its copy, kept as the log moves: started
   * again wherever the state is read again from the entries, and told
   * every entry that moves the state and every ack that is heard. */
  private readonly held = new LogHolding();
  /** The head as last read. */
  head: LogHead;
  private last: number;
  private readonly scopes = new Map<string, Scope>();
  private chain: Promise<void> = Promise.resolve();
  private gate: Promise<void> | undefined;
  private openGate: (() => void) | undefined;
  private rows = new JournalRows();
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
  onCancellation: ((request: string) => void) | undefined;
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
    const logs = handles.logsOf(serviceOfLog(this.log), this.life);
    const head = await logs.scan(this.log, 0, (row) => {
      this.keep(this.rows.read(row));
    });
    if (head !== undefined) this.head = head;
    this.state = stateOf(this.entries);
    this.held.startFrom(this.state, this.acked);
    this.last = this.head.last;
  }

  /** Takes an entry into the memory: into the line of all, and into
   * its body's own. */
  private keep(entry: Entry): void {
    this.entries.push(entry);
    keepByLane(this.ofLane, entry);
  }

  /** The entries a scope replays, in order: every entry for the
   * program's one scope, and a body's own for a body's. */
  entriesOf(lane: string): readonly Entry[] {
    return lane === ROOT_LANE ? this.entries : (this.ofLane.get(lane) ?? []);
  }

  /** Reads the log again from the store: a resume's road, the rows
   * gained past what this process knows taken in (a restored life
   * reads what the first life wrote after the freeze). Answers how
   * many came in. */
  async takeInTail(handles: Store): Promise<number> {
    // A later page can fail. Until the complete tail is here, even a
    // segment boundary must leave the live reader's dictionary intact.
    const rows = this.rows.fork();
    const tail: Entry[] = [];
    const logs = handles.logsOf(serviceOfLog(this.log), this.life);
    const head = await logs.scan(this.log, this.last + 1, (row) => {
      if (row.seq > this.last) tail.push(rows.read(row));
    });
    if (head !== undefined) this.head = head;
    this.rows = rows;
    for (const entry of tail) {
      this.keep(entry);
      this.last = entry.seq;
      this.apply(entry);
    }
    if (tail.length === 0) return 0;
    for (const scope of this.scopes.values()) scope.importTail(tail);
    for (const entry of tail) for (const listener of this.listeners) listener(entry);
    return tail.length;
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
    if (this.state.boundary?.seq === boundary) {
      this.held.note(this.state, this.acked, entry);
      return;
    }
    this.state = stateOf(this.entries);
    for (const request of this.acked.keys())
      if (!this.state.taken.has(request) && this.state.closed.get(request) !== null)
        this.acked.delete(request);
    this.held.startFrom(this.state, this.acked);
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
  scope(name: string): Scope {
    let scope = this.scopes.get(name);
    if (scope === undefined) {
      const owns =
        name === ROOT_LANE
          ? (): boolean => true
          : (entry: Entry): boolean => laneOfBody(entry) === name;
      scope = new Scope(this, name, owns);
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

  /** What this log holds for its copy: the requests taken and not
   * answered, the answers and takings nobody confirmed, and the
   * requests sent that nobody acknowledged. */
  holding(): { taken: number; unconfirmed: number; sent: number } {
    return this.held.holding(this.state);
  }

  /** THE UNACKED: what the resend posts now. */
  unacked(): { requests: RequestSent[]; responses: ResponseSent[] } {
    return {
      requests: unackedRequests(this.state).filter((sent) => {
        const parent = this.state.taken.get(sent.parent)?.ack;
        return parent === undefined || supportedShape(parent.shape);
      }),
      responses: owedResponses(this.state, this.acked),
    };
  }

  /** Whether a request is still among the unacked, read at the moment
   * of its post: one answered since the round began is posted no more. */
  requestUnacked(request: string): boolean {
    return requestUnacked(this.state, request);
  }

  /** Whether a response is still owed its caller, read at the moment
   * of its post. */
  responseOwed(request: string): boolean {
    return responseOwed(this.state, this.acked, request);
  }

  /** The caller's ack of a response was heard: resent no more. */
  noteResponseAcked(request: string): void {
    if (!this.state.taken.has(request)) return;
    this.acked.set(request, wallNowMs());
    this.held.heard(this.state, this.acked, request);
    // What the copy holds changed: an answer is confirmed.
    noteIdleChange();
  }

  /** The takings this log's copy still says to their senders: the
   * requests nobody waits for whose sender has not confirmed that it
   * knows they were taken. */
  takingsToConfirm(): { request: string; sender: string }[] {
    return unconfirmedTakings(this.state, this.acked);
  }

  /** A confirmation can arrive before the publish finishes, or after
   * a checkpoint has replaced its answer with the id alone. */
  notePublishConfirmed(request: string): void {
    const take = this.state.taken.get(request)?.ack;
    if (
      (take && take.replyTo === undefined && !take.takenBy) ||
      this.state.closed.get(request) === null
    ) {
      if (!this.acked.has(request)) {
        this.acked.set(request, wallNowMs());
        this.held.heard(this.state, this.acked, request);
        noteIdleChange();
      }
    }
  }

  /** What this log knows of a request a post brought: every arrival
   * asks it here, of the copy's own log and of a log it answers for,
   * and runs nothing for a request the log knows. */
  knows(request: string): Known | undefined {
    return knownOf(this.state, request);
  }

  // --- The records -----------------------------------------------------

  /** A request taken: its ack, written before the post is answered. */
  async take(ack: RequestAck): Promise<Entry | undefined> {
    try {
      return await this.append(() => {
        // Intake may have waited behind a restore or a competing post.
        // A pointer may still be resolved to a real take by the service.
        const known = this.knows(ack.request);
        if (known && (known.as !== 'pointer' || known.takenBy === ack.takenBy))
          throw ackedMeanwhile();
        return { type: 'request ack', data: ack };
      });
    } catch (error) {
      if (isAckedMeanwhile(error)) return undefined;
      throw error;
    }
  }

  /** A stop competes with the answer on the same serialized append chain.
   * Whoever committed first determines the outcome, including on takeover. */
  async cancel(request: string): Promise<boolean> {
    try {
      await this.append(() => {
        const take = this.takenOf(request);
        if (!take?.ack || take.response || take.ack.cancelled) throw ackedMeanwhile();
        return {
          type: 'observed',
          data: { kind: 'cancelled', parent: request, ordinal: 0, at: wallNowMs() },
        };
      });
      return true;
    } catch (error) {
      if (!isAckedMeanwhile(error)) throw error;
      return this.takenOf(request)?.ack?.cancelled === true;
    }
  }

  /** A body's answer: written before it is posted. */
  answer(response: ResponseSent): Promise<Entry> {
    return this.append({ type: 'response sent', data: response });
  }

  /** The first accepting post or reply wins. Check again in append order
   * so a resend, a restored suffix and the desk cannot notify twice. */
  async accept(request: string, call: AcceptedCall): Promise<void> {
    const due = (): RequestSent | undefined => {
      const known = this.sentOf(request);
      return known && !known.superseded && !known.ack && known.sent.notify && !known.sent.notified
        ? known.sent
        : undefined;
    };
    if (!due()) return;
    try {
      await this.append(() => {
        const sent = due();
        if (!sent) throw ackedMeanwhile();
        return {
          type: 'observed',
          data: {
            parent: sent.parent,
            ordinal: sent.ordinal,
            kind: 'accepted',
            answer: call,
            at: wallNowMs(),
          },
        };
      });
    } catch (error) {
      if (!isAckedMeanwhile(error)) throw error;
    }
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
    this.ofLane.clear();
    for (const entry of kept) keepByLane(this.ofLane, entry);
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
  writesHeld(): boolean {
    return this.gate !== undefined;
  }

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
    let record = typeof given === 'function' ? given() : given;
    if (this.unsure !== undefined) throw unconfirmed(this.log, this.unsure);
    if (this.ended)
      throw journalEnded(this.log, this.endedBy ?? 'the journal ended before this append');
    // A task may have queued its answer before the checkpoint. Only
    // this serialized turn sees both the imported tail and earlier writes.
    if (record.type === 'response sent') {
      const taken = this.state.taken.get(record.data.request);
      if (taken?.response !== undefined && taken.responseSeq !== undefined)
        return { type: 'response sent', data: taken.response, seq: taken.responseSeq };
      if (taken?.ack?.cancelled) {
        // Neither a result racing the stop nor a replacement can undo it.
        const { request, replyTo, at } = record.data;
        const error = cancelledOutcome(request, serviceOfLog(this.log), taken.ack.function);
        record = {
          type: 'response sent',
          data: { request, at, outcome: { error }, ...(replyTo === undefined ? {} : { replyTo }) },
        };
      }
    }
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
    const row = this.rows.write(record);
    const shape = Math.max(
      this.head.shape ?? 0,
      RECORDING_SHAPE,
      record.type === 'request ack' ? (record.data.shape ?? 0) : 0,
    );
    const before = `${record.type}:before` as FaultPoint;
    const after = `${record.type}:after` as FaultPoint;
    crashAt(before);
    // The patience is time that passed since the write was first asked.
    const asked = wallElapsedMs();
    for (let tries = 1; ; tries += 1) {
      try {
        await logs.append(this.log, this.attempt, seq, row.type, row.text, shape);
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
    const entry = this.rows.read({ seq, type: row.type, text: row.text });
    this.keep(entry);
    this.last = seq;
    this.head.last = seq;
    this.head.shape = shape;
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
  noteUnsure(cause: string): CernantoError {
    if (this.unsure === undefined) {
      this.unsure = cause;
      unsureListener?.(this.log, cause);
    }
    return unconfirmed(this.log, this.unsure);
  }
}

/** Files an entry under the body it belongs to, behind the entries of
 * that body filed before it; an entry of no body is filed nowhere. */
function keepByLane(lanes: Map<string, Entry[]>, entry: Entry): void {
  const lane = laneOfBody(entry);
  if (lane === undefined) return;
  const held = lanes.get(lane);
  if (held === undefined) lanes.set(lane, [entry]);
  else held.push(entry);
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
