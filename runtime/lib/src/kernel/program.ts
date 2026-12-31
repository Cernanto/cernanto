// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The program of one service version: its one log, its queue of
// requests, and the loop that takes them and serves them side by side,
// each in a lane of the log named by its request. A request a post
// hands over is this version's once the program takes it, and its take
// is the log's `request ack`: the log holds no take the version does
// not hold. The program's memory is rebuilt at every boot by running
// every take's body in the one order the records have, each answered
// from its pairs: the bodies share the memory, so one scope replays
// them all. A failed function has already changed shared memory. Its
// failure ends that request. Cancellation has a distinct record,
// and a replay ends it at the same record.
// At the drain, a call that waits on this version's memory is answered
// that the version is replaced, so its caller asks the newer one.

import { wallNowMs } from './clock.js';
import { closedFor, holdDrain, holdInFlight, isDraining } from './admission.js';
import { CLOSED_FOR } from './seam.js';
import { CernantoError, failureForRecord } from '../language/errors.js';
import { ofOtherShape } from './execution.js';
import { CallLifetime, retireProcess, sleepMs, untilAborted } from './lifetime.js';
import { PROGRAM_FUNCTION } from '../language/program.js';
import { ROOT_LANE, newerHolderOwns } from './journal.js';
import type { CommandJournal, Journal } from './journal.js';
import { exitFenced } from './fence.js';
import {
  cancelledOutcome,
  destinationOfLog,
  logNameOf,
  lostSnapshotWords,
  replacedOutcome,
  replacedWords,
} from './log.js';
import { countTotals } from '../traces/trace.js';
import { stateOver } from './stories.js';
import type { Destination, Entry, Outcome, RequestAck, ResponseSent } from './log.js';
import { anotherCopy, considerResend, postOwedNow, postResponse } from './transport.js';
import { recordedSnapshot } from './snapshot.js';
import type { CallEnvelope } from './envelope.js';
import { ackFrom, ackOf, forwardOnReplacement, refusalOf, runFunction } from './serve.js';
import { failureRecord, processLeaves, ServedUnit, writableOutcome } from './units.js';
import type { PostedCall } from './units.js';
import { kernelSay } from '../traces/observe.js';

// The acknowledgement owns the arguments from intake through replay.
interface Queued {
  ack: RequestAck;
  posted: PostedCall;
  taken: () => void;
}

/** What a take settles with: one request's ack, or at a drain the
 * drain's own word, which records nothing. */
type TakeOutcome = RequestAck | { handed: true };

// A live call and the controls used to cancel or drain it.
interface Serving {
  ack: RequestAck;
  release: () => void;
  end: (reason?: Error) => void;
  running: () => boolean;
  /** Resolves once the call's answer is recorded, or the call let go. */
  done: Promise<void>;
}

export class ProgramUnit {
  readonly unit: ServedUnit;
  journal: Journal | undefined;
  /** The requests the program has not taken yet. */
  private readonly queue: Queued[] = [];
  private waiting: (() => void) | undefined;
  private serving = false;
  /** The calls being served, side by side, by request. */
  private readonly inHand = new Map<string, Serving>();
  /** The requests the drain ended as replaced: their bodies end on
   * their own signal, and the catch answers them so. */
  private readonly replaced = new Set<string>();
  /** The copy that serves in this version's place, once one does: where
   * a call nobody waits for goes on when it ends as replaced. */
  successor: Destination | undefined;
  /** Whether this program looks for that copy now. */
  private seeking = false;
  /** Whether the program's loop runs, holding the drain for itself. */
  private looping = false;
  /** The requests a replay ended with the answer the log holds, when
   * the body reached a command left open past that answer: the body
   * was cut off there in the life that answered (a cancel), and the
   * record is its outcome here too. */
  private readonly endedByHistory = new Map<string, Outcome>();
  /** How many answers are being recorded: a body that ended leaves the
   * calls in hand before its answer lands, and the drain's settling
   * waits for the record. */
  private answering = 0;

  constructor(unit: ServedUnit) {
    this.unit = unit;
  }

  /** Incoming cancellation is an input to the service, just like a take.
   * The control endpoint acknowledges it only after the record is durable. */
  cancel(callId: string, confirmed?: (done: boolean) => void): boolean {
    const journal = this.journal;
    if (journal === undefined) {
      confirmed?.(false);
      return false;
    }
    const request = callId;
    if (!request || !this.inHand.get(request)?.running()) {
      confirmed?.(false);
      return false;
    }
    void journal.cancel(request).then(
      (done) => {
        confirmed?.(done);
      },
      (error: unknown) => {
        kernelSay('could not record cancellation: ' + failureForRecord(error).error + '\n');
        confirmed?.(false);
      },
    );
    return true;
  }

  /** How many requests wait in the queue for the program to take them,
   * the machine's own aside: calls this copy holds and has not begun. A
   * request whose ack just landed is the log's to count. */
  queuedCalls(): number {
    let waiting = 0;
    for (const queued of this.queue) {
      if (this.journal?.takenOf(queued.ack.request) !== undefined) continue;
      waiting += 1;
    }
    return waiting;
  }

  /** Wakes the loop for the drain. */
  wakeForDrain(): void {
    const wake = this.waiting;
    this.waiting = undefined;
    wake?.();
  }

  private setServing(on: boolean): void {
    this.serving = on;
  }

  /** A request a post handed over: refused, answered from the log when
   * the log holds it, or queued for the program's take. Resolves when
   * the lane may be asked for its next request: once the program has
   * taken it, or answered it. */
  async arrive(posted: PostedCall, envelope: CallEnvelope): Promise<void> {
    const journal = this.journal;
    if (journal === undefined || !this.serving) {
      posted.giveBack(1000);
      return;
    }
    // A REQUEST NAMED TO ANOTHER COPY IS NOT THIS COPY'S: it is given
    // back, its sender reads the record of the copy it named again, and
    // no log but this copy's own is read here.
    if (logNameOf(envelope.to) !== journal.log) {
      posted.giveBack(1000);
      return;
    }
    const standing = journal.knows(envelope.request);
    if (standing !== undefined) {
      posted.confirm(ackFrom(standing));
      return;
    }
    const check =
      envelope.function === PROGRAM_FUNCTION
        ? {
            kind: 'contract-violation',
            message: `agent "${this.unit.agentId}" has no function "${envelope.function}"`,
          }
        : refusalOf(this.unit.agentId, this.unit.functions, envelope);
    let refusal: Awaited<typeof check>;
    try {
      refusal = check instanceof Promise ? await check : check;
    } catch (error) {
      // The check reads the agents record, and the read failed: nothing
      // is known of the pin, so the request is neither taken nor
      // refused, and its sender asks again.
      kernelSay(
        `program ${this.unit.agentId}: the pin of ${envelope.request} could not be checked: ${failureForRecord(error).error}; the post is given back\n`,
      );
      posted.giveBack(1000);
      return;
    }
    // The logs resolved, the own log is read again: an acceptance that
    // landed meanwhile (a body of this request already running or
    // answered) is answered from it, never queued beside.
    const landed = journal.knows(envelope.request);
    if (landed !== undefined) {
      posted.confirm(ackFrom(landed));
      return;
    }
    // A SERVICE AT AN UPGRADE: a request that reaches a copy closed for
    // a newer version is told that this version is replaced, with
    // nothing of it taken, and its caller asks the newer one.
    if (closedFor() === CLOSED_FOR.version && refusal === undefined) {
      posted.refuse(replacedOutcome(this.unit.agentId, envelope.request));
      return;
    }
    // New work alone is held to the contract this version serves: a
    // request a log knows is answered from it whatever the function is
    // here now.
    if (refusal !== undefined) {
      posted.refuse(refusal);
      return;
    }
    const ack = ackOf(envelope);
    const taken = new Promise<void>((resolve) => {
      this.queue.push({ ack, posted, taken: resolve });
    });
    const wake = this.waiting;
    this.waiting = undefined;
    wake?.();
    await taken;
  }

  /** The next queued request, when one arrives; at the drain, the
   * drain's own word, the queue let go. */
  private next(signal: AbortSignal): Promise<Queued | { handed: true }> {
    return new Promise<Queued | { handed: true }>((resolve, reject) => {
      const take = (): boolean => {
        if (isDraining()) {
          for (const item of this.queue.splice(0)) {
            item.posted.giveBack();
            item.taken();
          }
          resolve({ handed: true });
          return true;
        }
        while (this.queue[0]) {
          const request = this.queue[0].ack.request;
          const existing = this.journal?.knows(request);
          if (!existing) break;
          this.settleTaken(request);
        }
        const item = this.queue[0];
        if (item === undefined) return false;
        resolve(item);
        return true;
      };
      if (take()) return;
      const onAbort = (): void => {
        this.waiting = undefined;
        reject(
          new CernantoError({
            kind: 'retryable',
            message: 'the program stopped taking calls',
          }),
        );
      };
      signal.addEventListener('abort', onAbort, { once: true });
      this.waiting = () => {
        signal.removeEventListener('abort', onAbort);
        if (!take()) this.waiting = undefined;
      };
    });
  }

  /** Runs the program for the version's life: replaying the takes
   * its log holds, then serving the live ones. The loop holds the
   * drain: a draining process finishes the calls in flight before the
   * process exits. */
  async run(): Promise<void> {
    const running = holdDrain();
    this.looping = true;
    try {
      const journal = this.unit.journal;
      if (journal === undefined) {
        kernelSay(`program ${this.unit.agentId} has no log; the program does not run\n`);
        return;
      }
      this.journal = journal;
      journal.onCancellation = (request) => {
        const serving = this.inHand.get(request);
        if (serving?.running() !== true) return;
        serving.end(cancelledError(request, this.unit.agentId, serving.ack.function));
      };
      journal.onAnsweredInHistory = (entry) => this.answeredInHistory(entry);
      journal.onOpenCommandPastAnswer = (entry) => this.openCommandPastAnswer(entry);
      // A log whose newest mark names a snapshot the record no longer
      // names (the record made anew after the copy was gone) is
      // continued by nothing below the mark: the program begins anew
      // over what stands past it, and says so, since the memory that
      // was in the snapshot is gone.
      const done = journal.entries.find((entry) => entry.type === 'checkpoint done');
      if (
        done?.type === 'checkpoint done' &&
        done.data.snapshot !== undefined &&
        journal.state.mark !== undefined &&
        (await recordedSnapshot().catch(() => undefined)) === undefined
      ) {
        kernelSay(
          `program ${this.unit.agentId}: the log is continued by the snapshot ${done.data.snapshot} and the record names no snapshot, so the program begins anew over the records past the mark\n`,
        );
        // The memory that was in the snapshot is gone: every request the
        // log holds taken and not answered ran over it, and is answered
        // in words; the records past the mark are kept and replayed by
        // nothing, the program's memory starting empty.
        for (const taken of [...journal.state.taken.values()]) {
          const ack = taken.ack;
          if (ack === undefined || taken.response !== undefined) continue;
          const response: ResponseSent = {
            request: ack.request,
            outcome: {
              error: {
                kind: 'terminal',
                message: lostSnapshotWords(this.unit.agentId, ack.function, ack.request),
              },
            },
            ...(ack.replyTo === undefined ? {} : { replyTo: ack.replyTo }),
            at: wallNowMs(),
          };
          kernelSay(
            `${this.unit.agentId}/${ack.function} ${ack.request}: ${lostSnapshotWords(this.unit.agentId, ack.function, ack.request)}\n`,
          );
          const written = await journal.answer(response);
          if (written.type !== 'response sent') throw new Error('a response record was expected');
          stateOver(this.unit, ack, written.data.outcome);
          if (ack.replyTo !== undefined) {
            const acked = await postResponse(written.data).catch(() => false);
            if (acked) journal.noteResponseAcked(ack.request);
            else considerResend();
          }
        }
        journal.scope(ROOT_LANE).liveFromStart = true;
      }
      try {
        await this.serveJournal(journal);
      } catch (error) {
        if (newerHolderOwns(error))
          return await exitFenced(
            'program ' + this.unit.agentId + ': ' + failureForRecord(error).error,
          );
        throw error;
      } finally {
        this.setServing(false);
      }
    } finally {
      this.looping = false;
      running();
    }
  }

  /** The holds on the drain that are the loop's own: one while the
   * program runs. The loop holds the drain so that a draining process
   * finishes what the program has in hand; it is no request the copy
   * holds, and a copy that counts what it holds leaves it out. */
  loopHolds(): number {
    return this.looping ? 1 : 0;
  }

  /** A body's answer met in the history while its body still runs on
   * this attempt, where the answer came from outside the body: a
   * cancellation's record, or the drain's, which answered a call that
   * only waited on the memory that the version is replaced. Either
   * ends the body here, as it was ended live, and the record stands as
   * its answer: a body that waits on the memory would never reach it,
   * and the replay would wait for it for good, the program taking no
   * call again. Any other answer waits for the body. */
  private answeredInHistory(entry: Entry): boolean {
    if (entry.type !== 'response sent') return false;
    const { request } = entry.data;
    const serving = this.inHand.get(request);
    if (serving === undefined || !serving.running()) return false;
    const outcome = entry.data.outcome;
    if (!('error' in outcome)) return false;
    if (outcome.error.cancelled === true) {
      serving.end(cancelledError(request, this.unit.agentId, serving.ack.function));
      return true;
    }
    // The drain's ending is known by the record's own mark.
    if (outcome.error.replaced !== true) return false;
    this.replaced.add(request);
    serving.end(
      new CernantoError({
        kind: 'retryable',
        message: replacedWords(this.unit.agentId, request),
      }),
    );
    return true;
  }

  /** A replayed body reaching a command the log holds open (armed,
   * sent, never completed) past the body's own answer: the life that
   * answered cut the body off there (a cancel, an end from outside),
   * so the body ends here too, with the recorded answer as its own,
   * and the open command never runs live. */
  private openCommandPastAnswer(entry: Entry): boolean {
    if (entry.type !== 'response sent') return false;
    const serving = this.inHand.get(entry.data.request);
    if (serving === undefined || !serving.running()) return false;
    const outcome = entry.data.outcome;
    this.endedByHistory.set(entry.data.request, outcome);
    serving.end(
      new CernantoError({
        kind: 'terminal',
        message: `the call ${entry.data.request} of ${this.unit.agentId}/${serving.ack.function} ended in the life that answered it: the record is its answer`,
      }),
    );
    return true;
  }

  /** Serve over the loaded log until the program stops, its
   * replay diverges, or another process fences it. */
  private async serveJournal(journal: Journal): Promise<void> {
    const scope = journal.scope(ROOT_LANE);
    const owner = new CallLifetime();
    await scope.nextAttempt(owner.signal, (error) => {
      owner.abandon(error);
    });
    this.letAllGo();
    try {
      for (;;) {
        // THE LOOP HEARS ITS ATTEMPT END WHEREVER IT WAITS. While the
        // log replays, the next take is a command the engine has not
        // started: it waits for the history to end, and the history
        // waits for the commands of bodies that an ended attempt will
        // never ask. So each wait of the loop ends with the attempt's
        // own signal, which a body's fatal failure and a replay that
        // diverged both end with their words.
        // The next take may release every body waiting on this service's
        // memory. Only the takes are ordered. Never wait for a body here.
        const settled = await untilAborted(
          scope.command<TakeOutcome>(
            {
              kind: 'take',
              // The wait ends with the signal the command hands it: the
              // attempt's end, or a take of another life (the first
              // life's after the freeze, taken in at the resume), which
              // the command then settles from, the body run here.
              run: (_creation, signal) => this.take(signal),
              completion: (done) =>
                'handed' in done ? undefined : { type: 'request ack', data: done },
              settle: (entry) => {
                if (entry.type !== 'request ack') throw new Error('a request ack was expected');
                this.settleTaken(entry.data.request);
                return entry.data;
              },
              recorded: (entry) => {
                if (entry.type === 'request ack') this.settleTaken(entry.data.request);
              },
            },
            ROOT_LANE,
          ),
          owner.signal,
        );
        if ('handed' in settled.done) {
          // Only a drain can hand the queue back.
          await this.settleInHand(scope);
          await owner.close();
          return;
        }
        const ack = settled.done;
        void this.serve(scope, ack, owner.signal, settled.replayed).catch((error: unknown) => {
          // What ended the attempt from inside one served call (a
          // fence, a body no replay can run): the attempt ends with
          // it, and the loop and every other call hear it there.
          owner.abandon(error instanceof Error ? error : new Error(String(error)));
        });
      }
    } catch (error) {
      await owner.close().catch(() => undefined);
      if (processLeaves()) return;
      // A replay that diverged cannot rebuild the program's memory in
      // this heap, and a process that stayed up after it would serve
      // nothing while it reads as alive. The process retires, and
      // whoever runs it starts it again, its replay from the top in a
      // fresh heap.
      if (scope.diverged !== undefined) {
        kernelSay(
          `program ${this.unit.agentId} stopped: ${scope.diverged.message}; the process retires, and its replay starts afresh\n`,
        );
        retireProcess(`the program of ${this.unit.agentId} stopped: ${scope.diverged.message}`);
        return;
      }
      const fenced = error instanceof CernantoError && error.details?.['fenced'] === true;
      if (fenced)
        return exitFenced('program ' + this.unit.agentId + ': ' + failureForRecord(error).error);
      // A log that holds a body of another recording shape cannot
      // rebuild the program's memory under this runtime, at this start
      // or at the next: the process retires in the body's words, and
      // the agent's next version starts on a log of its own.
      if (ofOtherShape(error)) {
        kernelSay(
          `program ${this.unit.agentId} cannot replay its log: ${failureForRecord(error).error}; the process retires, and the agent comes back with its next version, on a log of its own\n`,
        );
        retireProcess(
          `the program of ${this.unit.agentId} cannot replay its log: ${failureForRecord(error).error}`,
        );
        return;
      }
      // A program's attempt that failed cannot be run again in this
      // heap: a replay rebuilds the memory from the log over a fresh
      // instance, and the bodies already run here would run again over
      // a populated one. The process retires, and whoever runs it
      // starts it again, its replay from the top in a fresh heap.
      kernelSay(
        `program ${this.unit.agentId} failed: ${failureForRecord(error).error}; the process retires, and its replay starts afresh\n`,
      );
      retireProcess(`the program of ${this.unit.agentId} failed: ${failureForRecord(error).error}`);
      return;
    }
  }

  /** A restored take can belong to a different post from the one
   * waiting at the write gate. Only consume the post named by the WAL. */
  private settleTaken(request: string): void {
    const index = this.queue.findIndex((item) => item.ack.request === request);
    if (index < 0) return;
    const [queued] = this.queue.splice(index, 1);
    if (!queued) return;
    const known = this.journal?.knows(request);
    queued.posted.confirm(known && ackFrom(known));
    // A call in is counted the moment it is first taken.
    countTotals({ callsIn: 1 });
    queued.taken();
  }

  /** A call in flight is over, or was let go. */
  private out(request: string, mine?: object): void {
    const entry = this.inHand.get(request);
    if (entry === undefined || (mine !== undefined && entry !== mine)) return;
    this.inHand.delete(request);
    entry.release();
  }

  /** Lets every call in flight go: their holds come back, their
   * lifetimes end. What they were is in the log. */
  private letAllGo(): void {
    for (const [request, entry] of [...this.inHand]) {
      entry.end();
      this.out(request);
    }
  }

  /** The drain: a call with durable work outstanding finishes it; a
   * call that waits on the agent's own memory is let go at once,
   * because the process that serves this version next brings it back
   * from the log exactly as it was. */
  private async settleInHand(scope: ReturnType<Journal['scope']>): Promise<void> {
    for (;;) {
      const working = [...this.inHand.values()].filter(
        (entry) => scope.outstanding(entry.ack.request) > 0,
      );
      if (working.length === 0 && this.answering === 0) break;
      await sleepMs(100);
    }
    this.letAllGo();
  }

  /** A newer version answers the service now: a call that can no longer
   * finish by itself here, because it waits on this version's memory
   * and whatever would wake it now arrives at the newer one, is
   * answered that the version is replaced, so its caller asks the
   * newer one, which takes it as a new call. A call nobody waits for
   * has no caller to ask again: it is posted to another copy as a new
   * request, which takes it from its first line. A call with durable
   * work outstanding finishes here. */
  async answerWaitingReplaced(): Promise<void> {
    const journal = this.journal;
    if (journal === undefined) return;
    const scope = journal.scope(ROOT_LANE);
    if (scope.isReplaying()) return;
    const handing = holdInFlight();
    const ended: Promise<void>[] = [];
    let kept = false;
    try {
      for (const [request, entry] of [...this.inHand]) {
        if (scope.outstanding(request) > 0 || !entry.running()) continue;
        if (entry.ack.replyTo === undefined && entry.ack.cancelled !== true) {
          // Nobody waits for this call, so nobody would ask it again:
          // it is kept until a copy serves in this version's place,
          // and ended then, the call going on to that copy.
          this.successor ??= await this.copyInPlace(journal);
          if (this.successor === undefined) {
            kept = true;
            continue;
          }
        }
        ended.push(entry.done);
        // The ending is the call's answer here, retryable for the
        // caller, never an attempt this version runs again: the body
        // ends on its own signal, and the catch reads the mark.
        this.replaced.add(request);
        kernelSay(
          `${this.unit.agentId}/${entry.ack.function} ${request}: ended at the drain as replaced; the caller asks the newer version\n`,
        );
        entry.end(
          new CernantoError({
            kind: 'retryable',
            message: replacedWords(this.unit.agentId, request),
          }),
        );
      }
      // The ended calls' answers land and are posted before the drain
      // goes on: the program's attempt closes only once they are
      // recorded, and the process leaves only once its callers were
      // told (a caller away hears it from the log, by the resend).
      await Promise.race([Promise.all(ended), sleepMs(30_000)]);
      await postOwedNow().catch(() => undefined);
    } finally {
      handing();
    }
    if (kept) this.seekSuccessor();
  }

  /** A copy of the agent that serves and is not this one, of this
   * copy's own life, when there is one. */
  private async copyInPlace(journal: Journal): Promise<Destination | undefined> {
    const own = destinationOfLog(journal.log);
    if (own === undefined) return undefined;
    return anotherCopy(this.unit.agentId, { ...own, life: journal.life }).catch(() => undefined);
  }

  /** Looks for the copy that serves in this version's place, as a
   * caller looks for a copy: again after a pause that grows to two
   * seconds, for as long as a call nobody waits for is kept for it. */
  private seekSuccessor(): void {
    if (this.seeking) return;
    this.seeking = true;
    void (async () => {
      try {
        for (let round = 1; this.successor === undefined; round += 1) {
          await sleepMs(Math.min(100 * 2 ** Math.min(round - 1, 5), 2000));
          const journal = this.journal;
          if (journal === undefined || processLeaves()) return;
          this.successor = await this.copyInPlace(journal);
        }
      } finally {
        this.seeking = false;
      }
      await this.answerWaitingReplaced().catch(() => undefined);
    })();
  }

  /** The next request to take: the queue's first, its ack. */
  private async take(signal: AbortSignal): Promise<TakeOutcome> {
    this.setServing(true);
    const item = await this.next(signal);
    return 'handed' in item ? item : item.ack;
  }

  /** One request served inside the program, in its lane: its body run
   * once, its answer recorded and posted. */
  private async serve(
    scope: ReturnType<Journal['scope']>,
    ack: RequestAck,
    signal: AbortSignal,
    replayedTake: boolean,
  ): Promise<void> {
    let settle: () => void = () => undefined;
    const done = new Promise<void>((resolve) => {
      settle = resolve;
    });
    try {
      await this.serveUntilRecorded(scope, ack, signal, replayedTake, done);
    } finally {
      settle();
    }
  }

  /** The body of `serve`: the function, then the answer's record. */
  private async serveUntilRecorded(
    scope: ReturnType<Journal['scope']>,
    ack: RequestAck,
    signal: AbortSignal,
    replayedTake: boolean,
    done: Promise<void>,
  ): Promise<void> {
    const { request } = ack;
    const lane = scope.lane(request);
    const journal = this.journal;
    if (journal === undefined) return;
    const fn = this.unit.functions[ack.function]?.run;
    let outcome: Outcome | undefined;
    // Whether the outcome is the body's own end, its function's result
    // or a failure of its code: such an answer says where the body's
    // path ends.
    let own = false;
    if (fn === undefined) {
      outcome = {
        error: {
          kind: 'contract-violation',
          message: `agent "${this.unit.agentId}" has no function "${ack.function}"`,
        },
      };
    } else {
      const storyId = request;
      const lifetime = new CallLifetime(signal);
      const run = { storyId, runOf: journal.nextRun() };
      let running = true;
      const serving: Serving = {
        ack,
        release: holdInFlight(),
        end: (reason) => {
          if (reason === undefined) lifetime.abort();
          else lifetime.abandon(reason);
        },
        running: () => running,
        done,
      };
      this.inHand.set(request, serving);
      try {
        const output = await runFunction(this.unit, lane, fn, ack, lifetime, {
          ...run,
          replayedTake,
        })
          .catch((error: unknown) => {
            lifetime.abort();
            throw error;
          })
          .finally(async () => {
            await lifetime.close().catch(() => undefined);
            running = false;
          });
        outcome = { result: output };
        own = true;
      } catch (thrown) {
        running = false;
        const error = thrown;
        if (error instanceof CernantoError && error.details?.['fenced'] === true) throw error;
        // A body of another recording shape cannot be run again here,
        // and a body cut short leaves the program's memory short: the
        // program's attempt fails with the body's words, and the
        // process retires.
        if (ofOtherShape(error)) throw error;
        const recorded = this.endedByHistory.get(request);
        if (recorded !== undefined) {
          this.endedByHistory.delete(request);
          outcome = recorded;
        } else if (journal.takenOf(request)?.ack?.cancelled) {
          outcome = { error: cancelledOutcome(request, this.unit.agentId, ack.function) };
        } else if (this.replaced.has(request)) {
          // The drain ended the call: answered so, and the caller asks
          // the newer version.
          this.replaced.delete(request);
          outcome = { error: replacedOutcome(this.unit.agentId, request) };
        } else if (signal.aborted) {
          // The program's attempt ended under the call: the next attempt
          // brings the call back from the log.
          this.out(request, serving);
          return;
        } else {
          outcome = { error: failureRecord(error) };
          // A failure the kernel ended the body with (its lifetime's
          // own reason) is no end of the body's own.
          own = lifetime.signal.reason !== thrown;
        }
      } finally {
        this.out(request, serving);
      }
    }
    // The body's code is done: its end is held to its log, as each of
    // its commands was, and a body off its log's path ends the
    // program's attempt in the scope's words.
    const asked = own ? scope.pathEnd(lane.lane).asked : undefined;
    const off = own ? scope.endsOffPath(lane.lane) : undefined;
    if (off !== undefined) throw off;
    // The answer's record is the call's end: the process's drain and
    // the program's settling wait for it as they wait for the body.
    const recording = holdInFlight();
    this.answering += 1;
    try {
      await this.recordAnswer(
        scope,
        lane,
        ack,
        writableOutcome(outcome, `${this.unit.agentId}/${ack.function}`),
        asked,
      );
    } finally {
      this.answering -= 1;
      recording();
    }
  }

  /** The answer of a served call: the `response sent` record in the
   * call's lane, then the post; a replay that finds the record posts
   * nothing. The body's own answer says where the body's path ended:
   * how many commands it asked. */
  private async recordAnswer(
    scope: ReturnType<Journal['scope']>,
    lane: CommandJournal,
    ack: RequestAck,
    outcome: Outcome,
    asked: number | undefined,
  ): Promise<void> {
    await scope.command<ResponseSent>(
      {
        kind: 'answered',
        run: () =>
          Promise.resolve({
            ...forwardOnReplacement(this.unit, scope.journal, ack, outcome),
            request: ack.request,
            outcome,
            ...(asked === undefined ? {} : { asked }),
            ...(ack.replyTo === undefined ? {} : { replyTo: ack.replyTo }),
            at: wallNowMs(),
          }),
        completion: (done) => ({ type: 'response sent', data: done }),
        settle: (entry) => {
          if (entry.type !== 'response sent') throw new Error('a response record was expected');
          return entry.data;
        },
        recorded: (entry) => {
          if (entry.type !== 'response sent' || this.journal === undefined) return;
          const journal = this.journal;
          stateOver(this.unit, ack, entry.data.outcome);
          if (entry.data.replyTo === undefined) return;
          void postResponse(entry.data).then(
            (acked) => {
              if (acked) journal.noteResponseAcked(entry.data.request);
              else considerResend();
            },
            () => {
              considerResend();
            },
          );
        },
      },
      lane.lane,
    );
  }
}

/** The error a cancelled call ends with. */
function cancelledError(request: string, agentId: string, functionName: string): CernantoError {
  return new CernantoError({
    kind: 'terminal',
    message: cancelledOutcome(request, agentId, functionName).message,
  });
}
