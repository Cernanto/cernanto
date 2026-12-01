// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The facade's backend on the log: every durable verb is a command of
// the body's lane (journal.ts), settled in the world the first time and
// answered from the record on replay. A call is a `request sent` the
// resend keeps posting until the response is acked by the desk, which
// records the `response ack`; a publish settles on the called agent's ack,
// recorded under its request; a call that ends for good with no answer
// to record (its agent gone before a request was made, a publish a
// copy refused) is recorded as its failure at its place; a timer is
// armed with its due moment and fired or cleared; a lane operation and
// a cancel are observed with their answers; a draw is observed with
// its value. The live variant, for a job's body, runs outside the log:
// every reach happens as it is asked.

import { CernantoError, failureForRecord } from '../language/errors.js';
import type { CallContext } from './execution.js';
import { currentBoundary, getCallContext, liveActive, runLive } from './execution.js';
import { wallNowMs } from './clock.js';
import { countTotals, emitPointer } from '../traces/trace.js';
import { storyOf } from '../traces/story.js';
import { kernelSay } from '../traces/observe.js';
import { formTarget, processFacts } from './facts.js';
import { chargeField, lifeOfAgent, outgoingCharge } from './trace-facts.js';
import { holdCallOut } from './active-calls.js';
import { attemptEnded, sleepMs, sleepUntil, untilAborted } from './lifetime.js';
import { serviceNameOf } from '../language/naming.js';
import { callHandle, parseHandle, repeatsAttempt, subjectToken } from './connection.js';
import { errorFromRecord, recordedError } from './journal.js';
import type { ClosedRequest, CommandJournal, JournalCommand, Settled } from './journal.js';
import { RESEND_EVERY_MS, failureIn, requestIdFor, saysAgain } from './log.js';
import type { Entry, LogRecord, RecordedError, RequestSent } from './log.js';
import { backoffMs } from './units.js';
import type { AcceptedCall } from './transport.js';
import {
  tellAcceptance,
  awaitResponse,
  chooseDestination,
  control,
  endOfPost,
  endRecorded,
  liveCopyInboxes,
  pauseAfter,
  postRequest,
  replyInbox,
  takeEnd,
  unwrapReply,
  wireRequest,
  wireStart,
} from './transport.js';
import type { ArrivedResponse, CallIdentity } from './transport.js';

/** How long a journaled request waits at its copy for room, in one
 * post: the request is pinned there, so the copy keeps the post and
 * takes it the moment one of its calls ends. */
const FULL_HOLD_MS = 2000;

/** The longest pause between two asks of a request its copy declined for
 * want of room without keeping the post (a copy of a release that keeps
 * none): asked again at a pace, it is taken at the first ask after one
 * of the copy's calls ended. */
const FULL_PAUSE_MAX_MS = 2000;

/** What the wire's identity headers say about the caller of the
 * moment: a linked module runs inside this call as itself. */
function callIdentityOf(
  context: CallContext,
  parentCallId?: string,
  bound?: { interface: string; sha: string },
): CallIdentity {
  const current = getCallContext() ?? context;
  const story = current.childParentStory ?? current.storyId;
  const target = formTarget(current.agentId);
  return {
    agentId: current.agentId,
    callId: parentCallId ?? current.callId,
    hostAgentId: context.agentId,
    hostCallId: context.callId,
    ...(target === undefined ? {} : { target }),
    ...(bound === undefined ? {} : { bound }),
    ...(story === undefined ? {} : { story }),
    ...chargeField(outgoingCharge(current)),
  };
}

/** Links the story a call is made from to the story of the request it
 * made: the pair, the child's agent, and the caller's record of the call
 * with the request's turn under it. Stated whenever the request's record
 * is in hand, first made or read back by a replay: the same link. */
function linkRequest(agentId: string, sent: RequestSent): void {
  const current = getCallContext();
  const parent = current?.childParentStory ?? current?.storyId;
  if (parent === undefined) return;
  const boundary = currentBoundary();
  if (boundary !== undefined) boundary.turns += 1;
  emitPointer({
    parent,
    child: storyOf(sent.to, sent.request),
    agentId,
    attempt: boundary?.attempt ?? current?.attemptId ?? '',
    seq: boundary?.seq ?? -1,
    turn: boundary?.turns ?? 1,
  });
}

/** Counts a call out under the life of the agent whose code made it,
 * once, when its request is first recorded. */
function countCallOut(sent: RequestSent): void {
  const agentId = sent.caller?.agentId ?? processFacts().agentId;
  const life = agentId === undefined ? undefined : lifeOfAgent(agentId);
  if (life !== undefined) countTotals({ callsOut: 1 }, life);
}

/** A call made with no journal (a job's), once a copy took its request:
 * counted out and linked to the story it was made from, as a journaled
 * call is when its record is made, so a job's calls are its calls out
 * and its children. */
function takenOutside(agentId: string, sent: RequestSent): void {
  countCallOut(sent);
  linkRequest(agentId, sent);
}

/** A call made with no journal (a job's) that its body waits on: held
 * from the ask to its answer as a call out of the agent whose code made
 * it, the machine's own aside, since no log holds it to be counted
 * from. */
async function waitedOutside<T>(
  who: CallIdentity,
  ask: (who: CallIdentity) => Promise<T>,
): Promise<T> {
  const letGo = holdCallOut(who.agentId);
  try {
    return await ask(who);
  } finally {
    letGo();
  }
}

/** The call id a caller-supplied key names: the same key always names
 * the same call, as the call's name; the request it rides is minted
 * anew by every attempt, so the key coalesces nothing. */
export function callIdOfKey(key: string): string {
  return `k-${subjectToken(key)}`;
}

function abortedError(signal: AbortSignal): Error {
  return signal.reason instanceof Error ? signal.reason : attemptEnded();
}

/** What a caller that asks for the call itself asks of it. */
interface CallAsked {
  idempotencyKey?: string | undefined;
  wait: boolean;
  host?: string | undefined;
  /** Told the moment the call is accepted. */
  accepted?: ((call: AcceptedCall) => void) | undefined;
}

/**
 * The one backend, what an execution runs its durable operations on. A
 * proof that needs a stand-in builds one of this shape.
 */
export interface Backend {
  /** Whether the body's operations are journaled: a task's, a
   * service's and a worker's are, and a job's live body is not. */
  readonly journaled: boolean;
  /** One operation of a wire dependency (an openapi operation, an mcp
   * tool call), observed with its answer under its label. */
  lane<T>(label: string, action: () => Promise<T>): Promise<T>;
  /** The agent's own timer (a setTimeout of its code), armed with its
   * due moment: a replay waits the remainder, and a completed one
   * answers at once in order. `cleared` ends it early (clearTimeout),
   * the signal too (the promise form's). */
  sleep(ms: number, cleared: Promise<void>, site?: string): Promise<'fired' | 'cleared'>;
  /** One random draw of the agent's own code, observed with its value:
   * a replay answers the value drawn live, synchronously. */
  draw<T extends string | number>(live: () => T, site?: string): T;
  /** Resolves once the log holds every draw made so far. A call into
   * a linked module waits on it before the module runs: the module's
   * code is not journaled and runs again on a replay, so a draw it is
   * handed must stand in the log before the module acts on it. */
  drawsLanded(): Promise<void>;
  /** The moment the agent's clock reads on a replay; undefined while
   * the execution is live. */
  replayMoment(): number | undefined;
  callAgent(
    agentId: string,
    functionName: string,
    args: unknown,
    parentCallId: string,
    /** The interface the call is bound through, which the called agent
     * checks it implements. */
    options?: { bound?: { interface: string; sha: string } },
  ): Promise<unknown>;
  /** Calls an agent named at run time for a caller that asks for the
   * call itself: its id, and its result when the caller waited. A
   * caller that does not wait is answered once the called agent acked the
   * request, and nobody is sent the call's answer. */
  callNamed(
    agentId: string,
    functionName: string,
    args: unknown,
    options: CallAsked,
    parentCallId: string,
  ): Promise<{ callId: string; result?: unknown }>;
  /** Asks for a call to end, by its id: the process that holds it ends
   * it. Whether the call was reached. */
  cancelCall(callId: string): Promise<boolean>;
}

/** Binds the facade to one body's lane of the log, or to the live world
 * when `journal` is absent. */
export function durableBackend(options: {
  journal?: CommandJournal | undefined;
  context: CallContext;
  signal?: AbortSignal | undefined;
  /** The body's place among its process's slots, when it holds one: a
   * wait for another agent's answer gives the slot back for the wait,
   * and so does a pause of the body's own, after which the body takes
   * a slot again. */
  slot?: { waits(): () => void; rests(): { back(): Promise<void>; over(): void } } | undefined;
  /** Ends the body's attempt, as its runner ends it: what an operation
   * that failed in no record does, before the code hears of it. */
  end?: ((error: unknown) => void) | undefined;
}): Backend {
  const { context, journal } = options;
  const signal = options.signal ?? new AbortController().signal;
  /** Waits for another agent's answer. The body only waits while it
   * does, so its slot goes back until the answer is here. */
  const waitingFor = async <T>(answer: Promise<T>): Promise<T> => {
    const answered = options.slot?.waits();
    try {
      return await answer;
    } finally {
      answered?.();
    }
  };
  /** The tries of the body's commands that are in progress now: a
   * making, a run. */
  let trying = 0;
  /** THE BODY'S REST. A body one of whose commands pauses while none is
   * in a try does nothing until a pause ends: its slot goes back, as
   * the runner's pause between two runs of a function holds none. And
   * before any of its commands is tried again the body takes a slot
   * again, waiting for room as a call that arrives does, once for all
   * of them. A body with a command in a try keeps its place. The
   * body's end ends its rest at once, and whichever of its commands
   * waits for room then hears the end. */
  let rest: { back(): Promise<void>; over(): void } | undefined;
  let returning: Promise<void> | undefined;
  if (options.slot !== undefined)
    signal.addEventListener(
      'abort',
      () => {
        rest?.over();
        rest = undefined;
      },
      { once: true },
    );
  /** A pause of the body's own, before something is tried or asked
   * again. */
  const pausing = async (ms: number, ended: AbortSignal): Promise<void> => {
    if (trying === 0 && returning === undefined) rest ??= options.slot?.rests();
    await sleepMs(ms, ended);
  };
  /** Before a command of the body is tried: nothing for a body that
   * holds its slot, the wait for room for one that rests. */
  const backToWork = (): Promise<void> | undefined => {
    if (rest === undefined) return undefined;
    const open = rest;
    returning ??= open.back().then(() => {
      if (rest === open) rest = undefined;
      returning = undefined;
    });
    return returning;
  };
  const identity = (
    parentCallId?: string,
    bound?: { interface: string; sha: string },
  ): CallIdentity => callIdentityOf(context, parentCallId, bound);
  const assertAttempt = (): void => {
    if (signal.aborted) throw abortedError(signal);
  };
  /** What ends a command's run: the scope's attempt, or the body's own
   * life (a cancel ends the body alone, and its waits with it). */
  const endedBy = (attemptSignal: AbortSignal): AbortSignal =>
    AbortSignal.any([attemptSignal, signal]);

  /** A recorded step holds its provider's I/O alone. A journaled body
   * that asks a call to another agent, or a lane operation, from inside
   * a lane operation's action is refused: the inner records would land
   * before the step's own, and a replay releases the records in the
   * log's order, the step first asked and its record last written. */
  const refuseInsideStep = (what: string): void => {
    if (journal === undefined || !liveActive()) return;
    throw new CernantoError({
      kind: 'terminal',
      message: `${what} was asked inside a recorded operation: a step holds its provider's I/O alone, and a call to another agent is made between steps`,
    });
  };

  /** The failure a record holds that stands at its command's place: a
   * call's end for good, a lane operation's. A record that only says
   * again closes its request and stands for nothing. */
  const standingFailure = (entry: Entry): RecordedError | undefined => {
    if (entry.type === 'observed') return entry.data.error;
    if (entry.type !== 'response ack' || saysAgain(entry.data.outcome)) return undefined;
    return failureIn(entry.data.outcome);
  };

  /** NO RECORD, NO GOING ON: an operation that failed in no record
   * ends its body's attempt, by the runner's own step, before the code
   * that asked it hears the failure. Whatever that code does with it,
   * the attempt writes nothing more, so the log holds no record behind
   * a place that holds none, and the runner runs the function again as
   * it does after any failure that says again. An attempt that ended
   * already, and a body nothing ends, fail as they did. */
  const over = (error: unknown): never => {
    if (options.end !== undefined && !signal.aborted) options.end(error);
    throw error;
  };

  /** A TRY THAT SAYS AGAIN IS MADE AGAIN, WHERE THE OPERATION IS. An
   * operation ends with its answer or with a failure that is written,
   * and until one of them it tries by itself: the store's passing
   * trouble while a copy is chosen or a request is posted, a step of a
   * provider that says again outside its own attempts, whatever else
   * says so. Running the function again from its journal would reach
   * this same operation and run it again, the records before it only
   * read: the try made here is that, with nothing of the code woken.
   * Whether a try says again is the one rule (`repeatsAttempt`), the
   * journal's and the runner's too. The body's own end and the
   * attempt's end the tries wherever they are: on the pause between
   * two, and before the next is made. A log that took no write ends
   * them too. */
  const tried = async <T>(
    what: string,
    attempt: AbortSignal,
    work: () => Promise<T>,
  ): Promise<T> => {
    const ended = endedBy(attempt);
    // Read anew each time: the end comes while a try is out.
    const left = (): boolean => ended.aborted;
    for (let tries = 1; ; tries += 1) {
      if (left()) throw abortedError(ended);
      const back = backToWork();
      if (back !== undefined) {
        await back;
        if (left()) throw abortedError(ended);
      }
      let failure: unknown;
      trying += 1;
      try {
        return await work();
      } catch (error) {
        failure = error;
      } finally {
        trying -= 1;
      }
      const fenced = failure instanceof CernantoError && failure.details?.['fenced'] === true;
      if (!repeatsAttempt(failure) || fenced || left()) throw failure;
      const wait = backoffMs(tries);
      // Said as a record would hold it: a secret failure's words stay
      // out of the log.
      kernelSay(
        `${context.agentId} ${context.callId}: ${what} said again (${failureForRecord(failure).error}); tried again in ${String(wait)}ms\n`,
      );
      await pausing(wait, ended);
    }
  };

  /** One command of the body's lane, as the code is answered for it:
   * its answer, or the failure a record of this command holds, read
   * from the record on the first run as on a replay. What this very
   * command's record holds is the one evidence that a failure stands
   * at its place; a failure with none ends the attempt. */
  const asked = async <Done>(command: JournalCommand<Done>): Promise<Settled<Done>> => {
    if (journal === undefined) throw new Error('a command needs a journal');
    let standing: RecordedError | undefined;
    const reads = (entry: Entry): void => {
      standing = standingFailure(entry) ?? standing;
    };
    const what = command.label ?? command.kind;
    const making = command.creation;
    try {
      return await journal.command<Done>({
        ...command,
        ends: signal,
        ...(making === undefined
          ? {}
          : {
              creation: async (ordinal, closed, own) => {
                // What ends the making: the body's end, and the
                // journal's own word that a record landed which the
                // command goes on from.
                const ends = own === undefined ? signal : endedBy(own);
                // A command asked again waits the runner's own pause
                // first, longer the more often its request was closed.
                if (closed !== undefined) await pausing(backoffMs(closed.times), ends);
                return tried(what, ends, async () => making(ordinal, closed, ends));
              },
            }),
        run: (creation, attempt) => tried(what, attempt, () => command.run(creation, attempt)),
        settle: (entry, creation) => {
          reads(entry);
          return command.settle(entry, creation);
        },
        recorded: (entry) => {
          reads(entry);
          command.recorded?.(entry);
        },
      });
    } catch (error) {
      if (standing !== undefined) throw errorFromRecord(standing);
      return over(error);
    }
  };

  /** A lane operation: observed with its answer under its label. */
  const laneCommand = async <T>(label: string, action: () => Promise<T>): Promise<T> => {
    assertAttempt();
    refuseInsideStep(`the operation "${label}"`);
    if (journal === undefined) return runLive(action);
    const settled = await asked<{ value: T }>({
      kind: 'lane',
      label,
      run: async () => ({ value: await runLive(action) }),
      completion: (done, ordinal) => ({
        type: 'observed',
        data: {
          parent: journal.lane,
          ordinal,
          kind: 'lane',
          ask: label,
          answer: done.value,
          at: wallNowMs(),
        },
      }),
      failure: (error, ordinal) => ({
        type: 'observed',
        data: {
          parent: journal.lane,
          ordinal,
          kind: 'lane',
          ask: label,
          error: recordedError(error),
          at: wallNowMs(),
        },
      }),
      settle: (entry) => {
        if (entry.type !== 'observed') throw new Error('a lane record was expected');
        if (entry.data.error !== undefined) throw errorFromRecord(entry.data.error);
        return { value: entry.data.answer as T };
      },
    });
    return settled.done.value;
  };

  type Woke = { fired?: true; cleared?: true };

  /** The wait of a timer until its due moment on the machine's own
   * clock, ended early by a clear or by the attempt's end (which
   * rejects, so nothing is recorded). */
  const waitOut = (
    due: number,
    cleared: Promise<void>,
    attemptSignal: AbortSignal,
  ): Promise<Woke> => {
    const own = new AbortController();
    return Promise.race([
      sleepUntil(due, AbortSignal.any([attemptSignal, own.signal])).then(() => ({
        fired: true as const,
      })),
      cleared.then(() => ({ cleared: true as const })),
    ]).finally(() => {
      own.abort();
    });
  };

  /** The request record of a call: the destination chosen, the id
   * minted from the lane's call and the ordinal. */
  const requestOf = async (
    ordinal: number,
    agentId: string,
    functionName: string,
    args: unknown,
    parentCallId: string,
    options: {
      host?: string | undefined;
      bound?: { interface: string; sha: string } | undefined;
      waits: boolean;
      callId?: string | undefined;
      /** The request of this call that the road closed with a word
       * that only says again, as the log holds it, and how many it
       * closed so. The call is asked again as it was asked: with the
       * arguments its record holds, whatever became of the value the
       * code handed over, and of the life its first request was of,
       * in this process or the next. */
      closed?: ClosedRequest | undefined;
      /** What ends the making, the choice of a copy among it. */
      ends?: AbortSignal | undefined;
    },
  ): Promise<RequestSent> => {
    if (journal === undefined) throw new Error('a wire command needs a journal');
    const before =
      options.closed?.creation.type === 'request sent' ? options.closed.creation.data : undefined;
    const asking = before === undefined ? args : before.args;
    const to = await chooseDestination(agentId, {
      host: options.host,
      signal: options.ends ?? signal,
      life: before?.to.life,
      asked: { function: functionName, args: asking },
    });
    const who = identity(parentCallId, options.bound);
    return {
      request: requestIdFor(options.callId ?? journal.callIdFor(ordinal)),
      parent: journal.lane,
      ordinal,
      to,
      ...(options.host === undefined ? {} : { host: options.host }),
      function: functionName,
      args: asking,
      ...(options.waits ? { replyTo: replyInbox() } : {}),
      caller: {
        agentId: who.agentId,
        callId: who.callId,
        ...(who.hostAgentId === undefined ? {} : { hostAgentId: who.hostAgentId }),
        ...(who.hostCallId === undefined ? {} : { hostCallId: who.hostCallId }),
        ...(who.story === undefined ? {} : { story: who.story }),
        ...(who.charge === undefined ? {} : { charge: who.charge }),
      },
      ...(who.bound === undefined ? {} : { bound: who.bound }),
      at: wallNowMs(),
    };
  };

  /** A request's record, first made: counted as a call out. */
  const madeRequest = async (made: Promise<RequestSent>): Promise<RequestSent> => {
    const sent = await made;
    countCallOut(sent);
    return sent;
  };

  /** The request a call's creation made; none when the call made no
   * request. */
  const requestMade = (creation: Entry | undefined): string =>
    creation?.type === 'request sent' ? creation.data.request : '';

  /** A CALL THAT ENDED FOR GOOD WITH NO ANSWER OF ITS CALLED AGENT TO RECORD:
   * before any request was made (its agent stopped being deployed while
   * the call waited for a copy of it), or at the post of a publish (a
   * copy refused it in words). The failure is the call's completion in
   * the journal as an answer is, at the call's place and under the
   * request the call made when it made one: the body that catches it
   * goes on over a log a replay can walk. A call's is its error; a
   * publish's says that no copy took it, since any other completion of
   * a publish reads as its acceptance. A body that ended itself (a
   * cancel) keeps none: the failure is its own end, and every operation
   * it asks after it is refused. */
  const endedForGood =
    (waits: boolean) =>
    (error: unknown, ordinal: number, creation: Entry | undefined): LogRecord | undefined => {
      if (journal === undefined || signal.aborted) return undefined;
      const failed = recordedError(error);
      return {
        type: 'response ack',
        data: {
          request: requestMade(creation),
          parent: journal.lane,
          ordinal,
          outcome: waits ? { error: failed } : { accepted: false, error: failed },
          at: wallNowMs(),
        },
      };
    };

  /** One call over the wire as the log records it: `request sent`
   * before the first post, the response acked by the desk as it lands
   * (`response ack`), the resend posting meanwhile. */
  const callCommand = async (
    agentId: string,
    functionName: string,
    args: unknown,
    parentCallId: string,
    options: {
      host?: string | undefined;
      bound?: { interface: string; sha: string } | undefined;
      callId?: string | undefined;
      accepted?: ((call: AcceptedCall) => void) | undefined;
    },
  ): Promise<{
    callId: string;
    result: unknown;
    version: string | undefined;
    story?: string;
  }> => {
    const service = serviceNameOf(agentId);
    if (journal === undefined) throw new Error('a wire command needs a journal');
    const settled = await asked<ArrivedResponse & { version?: string; story?: string }>({
      kind: 'call',
      label: `${service}/${functionName}`,
      creation: async (ordinal, closed, ends) => ({
        type: 'request sent',
        data: await madeRequest(
          requestOf(ordinal, agentId, functionName, args, parentCallId, {
            host: options.host,
            bound: options.bound,
            callId: options.callId,
            waits: true,
            closed,
            ends,
          }),
        ),
      }),
      // A RECORD CLOSED THE REQUEST WITH A WORD THAT SAYS AGAIN: the
      // called side's own answer that its version is replaced, or
      // another answer of its that only says again, written on both
      // sides, so nobody holds the request and nobody will. The call
      // is asked again where it stands. What is an answer was written
      // as one and never reads so; a call named to a host is asked of
      // that host alone, and what it said is the answer.
      again: (closing) =>
        options.host === undefined &&
        closing.type === 'response ack' &&
        saysAgain(closing.data.outcome),
      run: async (creation, attemptSignal) => {
        if (creation?.type !== 'request sent') throw new Error('a request record was expected');
        const sent = creation.data;
        linkRequest(agentId, sent);
        const ended = endedBy(attemptSignal);
        const waiting = awaitResponse(sent.request, ended);
        const hearing = tellAcceptance(sent, options.accepted);
        // Set once the call settled, read by the posts made after it, the
        // settling happening while a post is out.
        const call = { settled: false };
        const settled = (): boolean => call.settled;
        try {
          // The first post, now, and again after the pause the called agent
          // asked for, each pause twice the last, until a copy takes the
          // request or answers it. THE REQUEST WAITS AT ITS COPY FOR
          // ROOM: it is pinned there, so each post says it waits, the
          // copy keeps a post it has no room for and takes it the moment
          // one of its calls ends, and a burst larger than the copy's
          // slots goes through at the pace of the calls. A post kept
          // its whole wait and declined is posted again at once, the
          // wait made at the copy. A copy that declines for room without
          // keeping the post is asked again at a pace of two seconds at
          // most; a copy not serving yet says when, and a pause that
          // reaches the period is the resend's, as a post nothing
          // answered is: the resend posts again every period until the
          // desk records the response.
          void (async () => {
            let pause = 0;
            while (!settled() && !ended.aborted) {
              const posted = await postRequest(sent, { holdMs: FULL_HOLD_MS }).catch(
                () => undefined,
              );
              if (posted === undefined || settled()) return;
              const end = endOfPost(posted, sent, true);
              if (end !== undefined) {
                void takeEnd(sent.request, end).catch(() => undefined);
                return;
              }
              // A post nothing answered is the resend's. A decline in
              // words is asked again here, of the same copy and at a
              // pace, whether or not the copy named one.
              if (posted.acked || (posted.retryInMs === undefined && posted.declined === undefined))
                return;
              const full = posted.declined === 'busy';
              if (posted.held === true) pause = 0;
              pause = Math.min(
                Math.max(pauseAfter(posted), pause * 2),
                full ? FULL_PAUSE_MAX_MS : RESEND_EVERY_MS,
              );
              if (!full && pause >= RESEND_EVERY_MS) return;
              await sleepMs(pause, ended).catch(() => undefined);
            }
          })();
          return {
            ...(await waitingFor(waiting.arrived)),
            version: sent.to.version,
            story: storyOf(sent.to, sent.request),
          };
        } finally {
          call.settled = true;
          hearing();
          waiting.leave();
        }
      },
      // The desk recorded the ack before it handed the response here.
      completion: () => undefined,
      failure: endedForGood(true),
      settle: (entry, creation) => {
        if (entry.type !== 'response ack') throw new Error('a response ack was expected');
        const outcome = entry.data.outcome;
        if ('accepted' in outcome)
          throw new CernantoError({ kind: 'retryable', message: 'the recorded answer says again' });
        // The copy the call went to is its own request's to say: the
        // pair is read whole, whatever the log holds of it by now.
        const destination =
          creation?.type === 'request sent' && creation.data.request === entry.data.request
            ? creation.data.to
            : undefined;
        return {
          outcome,
          ...(destination === undefined
            ? {}
            : {
                version: destination.version,
                story: storyOf(destination, entry.data.request),
              }),
        };
      },
    });
    const outcome = settled.done.outcome;
    // An end that only says again stands for nothing in the log, and is
    // never the code's to hear.
    if ('error' in outcome && saysAgain(outcome)) return over(errorFromRecord(outcome.error));
    const callId = options.callId ?? journal.callIdFor(settled.ordinal);
    return {
      callId,
      result: unwrapReply(outcome),
      version: settled.done.version,
      ...(settled.done.story === undefined ? {} : { story: settled.done.story }),
    };
  };

  /** One call nobody waits for, a publish, as the log records it:
   * `request sent` without `replyTo`, then its completion under that
   * request, the called agent's ack or the refusal that ended the call for
   * good. The log then holds the request acked, so nothing posts it
   * again, and a replay answers the call from the record. */
  const startCommand = async (
    agentId: string,
    functionName: string,
    args: unknown,
    parentCallId: string,
    callId: string | undefined,
    host?: string,
  ): Promise<string> => {
    const addressed = host === undefined ? {} : { host };
    if (journal === undefined) {
      const named = callId ?? `c-${crypto.randomUUID()}`;
      await wireStart({
        agentId,
        function: functionName,
        args,
        callId: named,
        identity: identity(parentCallId),
        ...addressed,
        taken: (sent) => {
          takenOutside(agentId, sent);
        },
      });
      return named;
    }
    const publishEnded = (end: NonNullable<ReturnType<typeof endRecorded>>): { accepted: true } => {
      const refused = failureIn(end);
      if (refused !== undefined) throw errorFromRecord(refused);
      return { accepted: true as const };
    };
    const settled = await asked<{ accepted: true }>({
      kind: 'call',
      label: `${serviceNameOf(agentId)}/${functionName}`,
      creation: async (ordinal, closed, ends) => ({
        type: 'request sent',
        data: await madeRequest(
          requestOf(ordinal, agentId, functionName, args, parentCallId, {
            host,
            waits: false,
            callId,
            closed,
            ends,
          }),
        ),
      }),
      // As a call's: a record that closed the request with a word that
      // says again has the publish asked again where it stands.
      again: (closing) =>
        host === undefined && closing.type === 'response ack' && saysAgain(closing.data.outcome),
      run: async (creation, attemptSignal) => {
        if (creation?.type !== 'request sent') throw new Error('a request record was expected');
        const sent = creation.data;
        linkRequest(agentId, sent);
        const ended = endedBy(attemptSignal);
        // The request waits at its copy for room, as a call's does, and
        // a copy that declines it is asked again at a pace. What a post
        // brings of its end is taken as the resend takes it, by the one
        // writer: recorded under the request before the code hears it.
        // The publish hears its end wherever it waits, on a post as on
        // the pause between two: a record that closed its request has
        // it asked again at once.
        let pause = 0;
        for (let round = 1; ; round += 1) {
          if (ended.aborted) throw abortedError(ended);
          // THE END THE LOG HOLDS IS THE PUBLISH'S END, whichever post
          // brought it, this one or the resend's: read before a post is
          // made and after one was taken, so the code is handed what a
          // replay will hand it.
          const stands = endRecorded(sent.request);
          if (stands !== undefined) return publishEnded(stands);
          const posted = await untilAborted(postRequest(sent, { holdMs: FULL_HOLD_MS }), ended);
          const heard = endOfPost(posted, sent, true);
          if (heard !== undefined) {
            await takeEnd(sent.request, heard);
            return publishEnded(endRecorded(sent.request) ?? heard);
          }
          // A copy with no room is asked at its own pace, the wait made
          // there; any other decline a little later each time.
          const asked = Math.min(pauseAfter(posted), 5000);
          const full = !posted.acked && posted.declined === 'busy';
          pause = full ? asked : Math.min(Math.max(asked, pause * 2), 5000);
          await sleepMs(pause, ended);
        }
      },
      completion: (done, ordinal, creation) => ({
        type: 'response ack',
        data: {
          request: requestMade(creation),
          parent: journal.lane,
          ordinal,
          outcome: done,
          at: wallNowMs(),
        },
      }),
      failure: endedForGood(false),
      // Every completion of a publish is its acceptance but the one
      // that says no copy took it.
      settle: (entry) => {
        if (entry.type !== 'response ack') throw new Error('a response ack was expected');
        const outcome = entry.data.outcome;
        if ('accepted' in outcome && !outcome.accepted) throw errorFromRecord(outcome.error);
        return { accepted: true as const };
      },
    });
    return callId ?? journal.callIdFor(settled.ordinal);
  };

  const callNamedCommand = async (
    agentId: string,
    functionName: string,
    args: unknown,
    options: CallAsked,
    parentCallId: string,
  ): Promise<{ callId: string; requestId?: string; result?: unknown }> => {
    assertAttempt();
    refuseInsideStep(`a call of ${agentId}.${functionName}`);
    const service = serviceNameOf(agentId);
    const named =
      options.idempotencyKey === undefined ? undefined : callIdOfKey(options.idempotencyKey);
    if (!options.wait) {
      const callId = await startCommand(
        agentId,
        functionName,
        args,
        parentCallId,
        named,
        options.host,
      );
      return { callId: callHandle(service, callId) };
    }
    if (journal === undefined) {
      const callId = named ?? `c-${crypto.randomUUID()}`;
      const reply = await waitingFor(
        waitedOutside(identity(parentCallId), (who) =>
          wireRequest({
            agentId,
            function: functionName,
            args,
            callId,
            identity: who,
            signal,
            ...(options.host === undefined ? {} : { host: options.host }),
            ...(options.accepted === undefined ? {} : { accepted: options.accepted }),
            taken: (sent) => {
              takenOutside(agentId, sent);
            },
          }),
        ),
      );
      return {
        callId: callHandle(service, callId, reply.version),
        ...(reply.story === undefined ? {} : { requestId: reply.story }),
        result: unwrapReply(reply),
      };
    }
    const answered = await callCommand(agentId, functionName, args, parentCallId, {
      host: options.host,
      callId: named,
      accepted: options.accepted,
    });
    return {
      callId: callHandle(service, answered.callId, answered.version),
      ...(answered.story === undefined ? {} : { requestId: answered.story }),
      result: answered.result,
    };
  };

  return {
    journaled: journal !== undefined,
    lane: laneCommand,
    sleep: async (ms, cleared, site) => {
      assertAttempt();
      if (journal === undefined) {
        const woke = await waitOut(wallNowMs() + ms, cleared, signal);
        return woke.cleared === true ? 'cleared' : 'fired';
      }
      const settled = await journal.command<Woke>({
        kind: 'timer',
        site: site ?? 'timer',
        ends: signal,
        creation: (ordinal) => ({
          type: 'observed',
          data: {
            parent: journal.lane,
            ordinal,
            kind: 'timer',
            site: site ?? 'timer',
            phase: 'armed',
            ask: wallNowMs() + ms,
            at: wallNowMs(),
          },
        }),
        run: (creation, attemptSignal) => {
          const due =
            creation?.type === 'observed' && typeof creation.data.ask === 'number'
              ? creation.data.ask
              : wallNowMs() + ms;
          return waitOut(due, cleared, endedBy(attemptSignal));
        },
        completion: (done, ordinal) => ({
          type: 'observed',
          data: {
            parent: journal.lane,
            ordinal,
            kind: 'timer',
            site: site ?? 'timer',
            phase: done.cleared === true ? 'cleared' : 'fired',
            at: wallNowMs(),
          },
        }),
        settle: (entry) =>
          entry.type === 'observed' && entry.data.phase === 'cleared'
            ? { cleared: true as const }
            : { fired: true as const },
      });
      return settled.done.cleared === true ? 'cleared' : 'fired';
    },
    draw: (live, site) => {
      assertAttempt();
      return journal === undefined ? live() : journal.observe(live, site);
    },
    drawsLanded: () => journal?.drawsLanded() ?? Promise.resolve(),
    replayMoment: () => journal?.replayMoment(),
    callAgent: async (agentId, functionName, args, parentCallId, options): Promise<unknown> => {
      assertAttempt();
      refuseInsideStep(`a call of ${agentId}.${functionName}`);
      if (journal === undefined) {
        const reply = await waitedOutside(identity(parentCallId, options?.bound), (who) =>
          wireRequest({
            agentId,
            function: functionName,
            args,
            callId: `c-${crypto.randomUUID()}`,
            identity: who,
            signal,
            taken: (sent) => {
              takenOutside(agentId, sent);
            },
          }),
        );
        return unwrapReply(reply);
      }
      return (
        await callCommand(agentId, functionName, args, parentCallId, {
          bound: options?.bound,
        })
      ).result;
    },
    callNamed: callNamedCommand,
    cancelCall: async (callId: string): Promise<boolean> => {
      assertAttempt();
      const parsed = parseHandle(callId);
      if (parsed === undefined) return false;
      const end = async (holder: { inbox: string }): Promise<boolean> => {
        const answered = await control(holder, { operation: 'cancel', callId: parsed.callId });
        return answered.done;
      };
      // The cancellation goes to the copies of the service: the one
      // whose log holds the call ends it, every other says no.
      const ask = async (): Promise<boolean> => {
        for (const inbox of await liveCopyInboxes(parsed.service)) {
          if (await end({ inbox }).catch(() => false)) return true;
        }
        return false;
      };
      if (journal === undefined) return runLive(ask);
      const settled = await asked<{ done: boolean }>({
        kind: 'cancel',
        label: callId,
        run: async () => ({ done: await runLive(ask) }),
        completion: (done, ordinal) => ({
          type: 'observed',
          data: {
            parent: journal.lane,
            ordinal,
            kind: 'cancel',
            ask: callId,
            answer: done.done,
            at: wallNowMs(),
          },
        }),
        settle: (entry) => ({ done: entry.type === 'observed' && entry.data.answer === true }),
      });
      return settled.done.done;
    },
  };
}
