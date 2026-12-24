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

import { AsyncLocalStorage } from 'node:async_hooks';
import { encodeJson } from './json.js';
import { freshUUID } from './entropy.js';
import { CernantoError, failureForRecord, markRoadAnswer } from '../language/errors.js';
import type { CallContext } from './execution.js';
import {
  currentBoundary,
  getCallContext,
  liveActive,
  runLive,
  sameShapeOrEnd,
} from './execution.js';
import { wallNowMs } from './clock.js';
import { countTotals, emitPointer } from '../traces/trace.js';
import { storyOf } from '../traces/story.js';
import { kernelSay } from '../traces/observe.js';
import { ORDERED_INPUTS_SHAPE, formTarget, processFacts } from './facts.js';
import { chargeField, lifeOfAgent, outgoingCharge } from './trace-facts.js';
import { holdCallOut } from './active-calls.js';
import { attemptEnded, sleepMs, sleepUntil, untilAborted } from './lifetime.js';
import { serviceNameOf } from '../language/naming.js';
import { callHandle, parseHandle, repeatsAttempt, subjectToken } from './connection.js';
import { errorFromRecord, recordedError } from './journal.js';
import type { ClosedRequest, CommandJournal, JournalCommand, Settled } from './journal.js';
import { RESEND_EVERY_MS, failureIn, requestIdFor, saysAgain } from './log.js';
import type {
  CallParameters,
  Entry,
  LogRecord,
  PreparedCall,
  RecordedError,
  RequestSent,
} from './log.js';
import { backoffMs } from './units.js';
import type { AcceptedCall } from './transport.js';
import {
  awaitResponse,
  chooseEndpoint,
  control,
  endOfPost,
  endRecorded,
  liveCopyInboxes,
  needOfWaitingCall,
  pauseAfter,
  postRequest,
  replyInbox,
  takeEnd,
  unwrapReply,
  wireRequest,
  wireStart,
} from './transport.js';
import type { ArrivedResponse, CallIdentity, RequestPost } from './transport.js';

/** How long a journaled request waits at its copy for room, in one
 * post: the request is pinned there, so the copy keeps the post and
 * takes it the moment one of its calls ends. */
const FULL_HOLD_MS = 2000;

// Snapshot once, before destination selection can yield. Unencodable
// arguments follow the normal recorded failure path.
function wireInput(args: unknown): { value: unknown; read(): unknown } {
  try {
    const text: unknown = encodeJson(args);
    const value: unknown = typeof text === 'string' ? JSON.parse(text) : undefined;
    return { value, read: () => value };
  } catch (error) {
    // Fail inside creation, after reserving the command's position.
    return {
      value: Symbol('invalid input'),
      read: () => {
        throw error;
      },
    };
  }
}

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
  prepared?: PreparedCall | undefined;
  wait: boolean;
  host?: string | undefined;
  /** Told the moment the call is accepted. */
  accepted?: ((call: AcceptedCall) => void) | undefined;
}

export interface OperationAttempt {
  id: string | undefined;
  recovering: boolean;
  /** The provider cannot say whether the write landed. Leave the
   * intent open so another owner can recover it with the same id. */
  unconfirmed(cause: unknown): never;
}

export const liveAttempt = Object.freeze<OperationAttempt>({
  id: undefined,
  recovering: false,
  unconfirmed(cause) {
    throw cause;
  },
});

export type OperationMode = 'read' | 'write' | 'recoverable';

/**
 * The one backend, what an execution runs its durable operations on. A
 * proof that needs a stand-in builds one of this shape.
 */
export interface Backend {
  /** Whether the body's operations are journaled: a task's, a
   * service's and a worker's are, and a job's live body is not. */
  readonly journaled: boolean;
  /** External operations return a recorded outcome. Writes also reserve
   * their identity before dispatch, with an explicit recovery policy. */
  lane<T>(
    label: string,
    action: (attempt: OperationAttempt) => Promise<T>,
    mode?: OperationMode,
  ): Promise<T>;
  /** The agent's own timer (a setTimeout of its code), armed with its
   * due moment: a replay waits the remainder, and a completed one is
   * answered from its record. One of the body's commands, numbered
   * among its calls and reads, known by the code site that armed it
   * and told in the order the log holds. `cleared` ends it early
   * (clearTimeout), the signal too (the promise form's). */
  sleep(
    ms: number,
    cleared: Promise<void>,
    site?: string,
    deadline?: (due: number) => void,
  ): Promise<'fired' | 'cleared'>;
  /** One random draw of the agent's own code, observed with its value:
   * a replay answers the value drawn live, synchronously. */
  draw<T extends string | number>(live: () => T, site?: string): T;
  /** Agent clock reads, synchronous even while their WAL row is queued. */
  clock(live: () => number, site: string): number;
  /** True until the scheduler has delivered the durable prefix. */
  isReplaying(): boolean;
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
   * a call waiting on a reply does. And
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

  /** Without a durable outcome the call cannot go on. */
  const over = (error: unknown): never => {
    if (options.end !== undefined && !signal.aborted) options.end(error);
    throw error;
  };

  /** Retry at the operation that failed. No user code outside the
   * operation runs again. Fencing and cancellation end the wait. */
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
        // A recorded acceptance is delivered in order on every replay.
        // Failures in its subscriber belong to the caller's own code.
        ...(command.accepted === undefined
          ? {}
          : {
              accepted: (event: AcceptedCall) => {
                try {
                  command.accepted?.(event);
                } catch (error) {
                  standing = recordedError(error);
                  throw error;
                }
              },
            }),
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
        run: async (creation, attempt) => {
          // Outgoing requests already wait for their request row. An
          // operation without a request must wait for its inputs too.
          if (making === undefined) await journal.drawsLanded();
          return tried(what, attempt, () => command.run(creation, attempt));
        },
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
  const laneCommand = async <T>(
    label: string,
    action: (attempt: OperationAttempt) => Promise<T>,
    mode: OperationMode = 'read',
  ): Promise<T> => {
    assertAttempt();
    refuseInsideStep(`the operation "${label}"`);
    if (journal === undefined) return runLive(() => action(liveAttempt));
    let dispatched = false;
    const settled = await asked<{ value: T }>({
      kind: 'lane',
      label,
      ...(mode !== 'read'
        ? {
            mutation: true as const,
            onCreated: () => {
              dispatched = true;
            },
            creation: (ordinal: number): LogRecord => ({
              type: 'observed',
              data: {
                kind: 'lane',
                phase: 'started',
                parent: journal.lane,
                ordinal,
                ask: label,
                // The durable position (request, ordinal) owns this
                // token. Never derive it from a reusable public handle.
                operationId: freshUUID(),
                at: wallNowMs(),
              },
            }),
          }
        : {}),
      run: async (creation) => {
        if (mode === 'read') return { value: await runLive(() => action(liveAttempt)) };
        const id = creation?.type === 'observed' ? creation.data.operationId : undefined;
        if (!id) throw new Error('missing operation identity for a recorded write');
        if (mode === 'write' && dispatched)
          throw new CernantoError({
            kind: 'terminal',
            message: `the outcome of ${label} is unknown; the write was not repeated`,
          });
        const recovering = dispatched;
        dispatched = true;
        try {
          const value = await runLive(() =>
            action({
              id,
              recovering,
              unconfirmed(cause) {
                if (mode !== 'recoverable') throw cause;
                throw journal.unconfirmed(failureForRecord(cause).error);
              },
            }),
          );
          return { value };
        } catch (error) {
          // A provider's explicit final refusal is itself the outcome.
          // Retrying a non-repeatable command would replace it with 'unknown'.
          if (mode === 'write') {
            if (error instanceof Error && 'kind' in error) throw markRoadAnswer(error);
            if (repeatsAttempt(error))
              throw new CernantoError({
                kind: 'terminal',
                message: `the outcome of ${label} is unknown; the write was not repeated (${failureForRecord(error).error})`,
              });
          }
          throw error;
        }
      },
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

  const callParameters = (
    agent: string,
    fn: string,
    input: unknown,
    waits: boolean,
    options: {
      host?: string | undefined;
      bound?: { interface: string; sha: string } | undefined;
      prepared?: PreparedCall | undefined;
      callId?: string | undefined;
      accepted?: unknown;
    },
  ): CallParameters => ({
    service: serviceNameOf(agent),
    function: fn,
    waits,
    ...(typeof input === 'symbol' ? { invalid: true } : input === undefined ? {} : { args: input }),
    ...(options.host === undefined ? {} : { host: options.host }),
    ...(options.bound === undefined ? {} : { bound: options.bound }),
    ...(options.prepared === undefined ? {} : { prepared: options.prepared }),
    ...(options.callId === undefined ? {} : { key: options.callId }),
    ...(options.accepted === undefined ? {} : { notify: true }),
  });

  // Dispatch and replay use the same description. A transport retry
  // retains the original arguments and deployment life.
  const requestOf = async (
    ordinal: number,
    parameters: CallParameters,
    args: unknown,
    parentCallId: string,
    closed: ClosedRequest | undefined,
    ends: AbortSignal | undefined,
  ): Promise<RequestSent> => {
    if (journal === undefined) throw new Error('a wire command needs a journal');
    const before = closed?.creation.type === 'request sent' ? closed.creation.data : undefined;
    const asking = before === undefined ? args : before.args;
    const request = requestIdFor(parameters.key ?? journal.callIdFor(ordinal));
    const { destination: to, ...copy } = await chooseEndpoint(parameters.service, {
      host: parameters.host,
      signal: ends ?? signal,
      life: before?.to.life,
      request,
    });
    const who = identity(parentCallId, parameters.bound);
    return {
      request,
      ...(parameters.key === undefined ? {} : { keyed: true }),
      ...(parameters.notify ? { notify: copy } : {}),
      parent: journal.lane,
      ordinal,
      to,
      ...(parameters.host === undefined ? {} : { host: parameters.host }),
      function: parameters.function,
      args: asking,
      ...(parameters.waits ? { replyTo: replyInbox() } : {}),
      caller: {
        agentId: who.agentId,
        callId: who.callId,
        ...(who.hostAgentId === undefined ? {} : { hostAgentId: who.hostAgentId }),
        ...(who.hostCallId === undefined ? {} : { hostCallId: who.hostCallId }),
        ...(who.story === undefined ? {} : { story: who.story }),
        ...(who.charge === undefined ? {} : { charge: who.charge }),
      },
      ...(who.bound === undefined ? {} : { bound: who.bound }),
      ...(parameters.prepared === undefined ? {} : { prepared: parameters.prepared }),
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
    (call: CallParameters) =>
    (error: unknown, ordinal: number, creation: Entry | undefined): LogRecord | undefined => {
      if (journal === undefined || signal.aborted) return undefined;
      const failed = recordedError(error);
      return {
        type: 'response ack',
        data: {
          request: requestMade(creation),
          parent: journal.lane,
          ordinal,
          ...(creation === undefined ? { call } : {}),
          outcome: call.waits ? { error: failed } : { accepted: false, error: failed },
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
      prepared?: PreparedCall | undefined;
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
    let delivered: string | undefined;
    const accepted = options.accepted;
    const input = wireInput(args);
    const parameters = callParameters(agentId, functionName, input.value, true, options);
    const settled = await asked<ArrivedResponse & { version?: string; story?: string }>({
      call: parameters,
      ...(accepted === undefined
        ? {}
        : {
            accepted: AsyncLocalStorage.bind((call: AcceptedCall) => {
              if (delivered === call.requestId) return;
              delivered = call.requestId;
              accepted(call);
            }),
          }),
      kind: 'call',
      label: `${service}/${functionName}`,
      creation: async (ordinal, closed, ends) => ({
        type: 'request sent',
        data: await madeRequest(
          requestOf(ordinal, parameters, input.read(), parentCallId, closed, ends),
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
        // Set once the call settled, read by the posts made after it, the
        // settling happening while a post is out.
        const call = { settled: false };
        const settled = (): boolean => call.settled;
        try {
          // The first post, now, and again after a pause, until a copy
          // takes the request or answers it. THE REQUEST WAITS AT ITS
          // COPY FOR ROOM: it is pinned there, so each post says it
          // waits, the copy keeps a post it has no room for and takes it
          // the moment one of its calls ends, and a burst larger than
          // the copy's slots goes through at the pace of the calls. A
          // post kept its whole wait and declined is posted again at
          // once, the wait made at the copy. A copy that declines for
          // room without keeping the post is asked again at a pace of
          // two seconds at most. THE REQUEST IS ASKED OF ITS COPY FOR
          // AS LONG AS THE CALL WAITS: a copy not serving yet says
          // when, and a post nothing answered, or one that failed
          // before it was made, is made again a little later each time,
          // up to the resend's period, so the request is back in the
          // copy's hand at the first post the copy answers. The resend
          // posts with no wait at the copy, which hands a full copy the
          // request only at the instant of a round.
          void (async () => {
            let pause = 0;
            while (!settled() && !ended.aborted) {
              const posted = await postRequest(sent, { holdMs: FULL_HOLD_MS }).catch(
                (): RequestPost => ({ acked: false, live: false }),
              );
              if (settled()) return;
              const end = endOfPost(posted, sent, true);
              if (end !== undefined) {
                void takeEnd(sent.request, end).catch(() => undefined);
                return;
              }
              // A copy that took the request answers by the desk.
              if (posted.acked) return;
              const full = posted.declined === 'busy';
              if (full) needOfWaitingCall(sent);
              if (posted.held === true) pause = 0;
              pause = Math.min(
                Math.max(pauseAfter(posted), pause * 2),
                full ? FULL_PAUSE_MAX_MS : RESEND_EVERY_MS,
              );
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
          waiting.leave();
        }
      },
      // The desk recorded the ack before it handed the response here.
      completion: () => undefined,
      failure: endedForGood(parameters),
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
    prepared?: PreparedCall,
  ): Promise<string> => {
    const addressed = host === undefined ? {} : { host };
    if (journal === undefined) {
      const named = callId ?? `c-${crypto.randomUUID()}`;
      await wireStart({
        signal,
        agentId,
        function: functionName,
        args,
        callId: named,
        identity: identity(parentCallId),
        prepared,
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
    const input = wireInput(args);
    const parameters = callParameters(agentId, functionName, input.value, false, {
      host,
      callId,
      prepared,
    });
    const settled = await asked<{ accepted: true }>({
      call: parameters,
      kind: 'call',
      label: `${serviceNameOf(agentId)}/${functionName}`,
      creation: async (ordinal, closed, ends) => ({
        type: 'request sent',
        data: await madeRequest(
          requestOf(ordinal, parameters, input.read(), parentCallId, closed, ends),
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
            await takeEnd(sent.request, heard, posted);
            return publishEnded(endRecorded(sent.request) ?? heard);
          }
          // A copy with no room is asked at its own pace, the wait made
          // there; any other decline a little later each time.
          const asked = Math.min(pauseAfter(posted), 5000);
          const full = !posted.acked && posted.declined === 'busy';
          if (full) needOfWaitingCall(sent);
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
      failure: endedForGood(parameters),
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
        options.prepared,
      );
      return { callId: callHandle(service, callId) };
    }
    if (journal === undefined) {
      const callId = named ?? `c-${crypto.randomUUID()}`;
      const reply = await waitingFor(
        waitedOutside(identity(parentCallId), (who) =>
          wireRequest({
            followReplacement: true,
            agentId,
            function: functionName,
            args,
            callId,
            identity: who,
            prepared: options.prepared,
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
      prepared: options.prepared,
      callId: named,
      accepted: options.accepted,
    });
    return {
      callId: callHandle(service, answered.callId, answered.version),
      ...(answered.story === undefined ? {} : { requestId: answered.story }),
      result: answered.result,
    };
  };

  // Divergence has already failed the owner. A synchronous listener still
  // needs a valid value to unwind: a second throw escapes EventTarget.
  function sample<T>(live: () => T, read: (log: CommandJournal) => T): T {
    if (journal === undefined || signal.aborted) return live();
    try {
      return read(journal);
    } catch (error) {
      if (error instanceof Error && signal.reason === error) return live();
      throw error;
    }
  }

  return {
    journaled: journal !== undefined,
    lane: laneCommand,
    sleep: async (ms, cleared, site, deadline) => {
      assertAttempt();
      if (journal === undefined) {
        const woke = await waitOut(wallNowMs() + ms, cleared, signal);
        return woke.cleared === true ? 'cleared' : 'fired';
      }
      // A BODY'S OWN TIMER IS ONE OF ITS COMMANDS, numbered among its
      // calls and reads and known by the place in the code that armed
      // it: another timer asked at its place is a body off the path of
      // its log. A body taken before timers were numbered recorded its
      // own another way, and is not replayed past one.
      sameShapeOrEnd("a body's own timer", ORDERED_INPUTS_SHAPE);
      const place = site ?? 'timer';
      const dueAt = wallNowMs() + ms;
      const settled = await journal.command<Woke>({
        kind: 'timer',
        label: place,
        ends: signal,
        onCreated: (entry) => {
          if (entry.type === 'observed' && typeof entry.data.ask === 'number')
            deadline?.(entry.data.ask);
        },
        creation: (ordinal) => ({
          type: 'observed',
          data: {
            parent: journal.lane,
            ordinal,
            kind: 'timer',
            place,
            phase: 'armed',
            ask: dueAt,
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
            place,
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
    draw: (live, site) =>
      sample(live, (log) => {
        sameShapeOrEnd("a body's random draw", ORDERED_INPUTS_SHAPE);
        return log.observe(live, site);
      }),
    clock: (live, site) =>
      sample(live, (log) => {
        sameShapeOrEnd("a body's clock read", ORDERED_INPUTS_SHAPE);
        return log.clock(live, site);
      }),
    isReplaying: () => journal?.isReplaying() ?? false,
    callAgent: async (agentId, functionName, args, parentCallId, options): Promise<unknown> => {
      assertAttempt();
      refuseInsideStep(`a call of ${agentId}.${functionName}`);
      if (journal === undefined) {
        const reply = await waitedOutside(identity(parentCallId, options?.bound), (who) =>
          wireRequest({
            followReplacement: true,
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
