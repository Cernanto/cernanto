// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The request road of a served task, job or worker. A request a post
// hands over is taken by its ack in the copy's log (the write-ahead
// record, before the post is answered); one the log holds already is
// answered from the log, with its response when one stands. A copy
// takes a request for itself alone, into its own log: a request named
// to a copy that has left is no other copy's to take. The body runs
// under its ack with its effects recorded in its lane of the log (a
// job's live body records nothing). Its result or failure is written
// once, posted to the caller and resent until acked. A process that
// comes back meets every request its log took and never answered by its
// type: a task's and a worker's body runs again from its records, a
// job's ends in the dead-job words, and a request whose history lay in
// a snapshot that is gone ends in the lost-snapshot words.

import { debuglog } from 'node:util';
import {
  admitWhenFree,
  callSlot,
  closedFor,
  holdDrain,
  isDraining,
  isLeaving,
  release,
} from './admission.js';
import type { CallSlot } from './admission.js';
import { CernantoError, failureForRecord, markSecretFailure } from '../language/errors.js';
import { countTotals } from '../traces/trace.js';
import { checkReplayShape, ofOtherShape, runUnrecorded, traceCounter } from './execution.js';
import { openFunctionRecords, runUnderExecution, wireResult } from './function-run.js';
import { secretRequest, stateOver, storyOfRun } from './stories.js';
import { callHandle, planeStore } from './connection.js';
import { entryOfAgent } from './agents-record.js';
import { compatiblePins } from './seam.js';
import type { InterfaceStamp } from './seam.js';
import { CallLifetime, retireProcess } from './lifetime.js';
import { wallElapsedMs, wallNowMs } from './clock.js';
import { durableBackend } from './durable-backend.js';
import { unconfirmedWrite } from './journal.js';
import type { Journal } from './journal.js';
import { readingOf } from './json.js';
import {
  callIdOfRequest,
  cancelledOutcome,
  deadJobWords,
  requestIdFor,
  logNameOf,
  lostSnapshotWords,
  recoveryOf,
  storyOfLog,
} from './log.js';
import type {
  Known,
  Outcome,
  PreparedCall,
  RecordedError,
  RequestAck,
  Taken,
  RequestSent,
} from './log.js';
import { considerResend, postResponse } from './transport.js';
import { callerAgentOf, parentCallOf } from './envelope.js';
import type { CallEnvelope } from './envelope.js';
import { FIRST_RECORDING_SHAPE, RECORDING_SHAPE, processFacts } from './facts.js';
import { failureRecord, noteRoom, ServedUnit, callParentField, writableOutcome } from './units.js';
import type { PostedCall } from './units.js';
import type { CallContext } from './execution.js';
import type { AgentFunction } from '../language/function-types.js';
import { kernelSay } from '../traces/observe.js';

const debug = debuglog('cernanto-serve');

/** Consult the controller only across a rollout. The caller cannot
 * assert compatibility, and a running copy may predate the new pin. */
async function acrossRollout(
  stamp: InterfaceStamp,
  caller: string,
  method: string,
): Promise<boolean> {
  const entry = await entryOfAgent((await planeStore()).records, stamp.id);
  if (entry?.type !== 'interface' || !entry.contractHash) return false;
  const current = entry.contractHash;
  const { compatible, requiresMethod } = compatiblePins(
    caller,
    current,
    entry.contractCompatibleWith,
  );
  return (
    compatible.includes(stamp.contractHash) &&
    (!requiresMethod || stamp.methods?.includes(method) === true)
  );
}

function violation(message: string): RecordedError {
  return { kind: 'contract-violation', message };
}

/** A prepared call uses the parameter names of one exact contract.
 * The same check applies when another version takes over a task. */
function preparedRefusal(agentId: string, prepared?: PreparedCall): RecordedError | undefined {
  if (prepared === undefined) return undefined;
  const facts = processFacts();
  const actual =
    prepared.interface === undefined
      ? facts.contractHash
      : facts.implements?.find((stamp) => stamp.id === prepared.interface)?.contractHash;
  if (actual === prepared.contractHash) return undefined;
  return { ...violation(`agent "${agentId}" serves another contract`), status: 409 };
}

/** Check a new request against the receiving copy before accepting it. */
export function refusalOf(
  agentId: string,
  functions: Readonly<Record<string, unknown>>,
  request: Pick<CallEnvelope, 'function' | 'bound' | 'prepared'>,
): RecordedError | undefined | Promise<RecordedError | undefined> {
  const refused = preparedRefusal(agentId, request.prepared);
  if (refused !== undefined) return refused;
  if (functions[request.function] === undefined)
    return violation(`agent "${agentId}" has no function "${request.function}"`);
  const { bound } = request;
  const stamps = processFacts().implements;
  if (bound === undefined || stamps === undefined) return undefined;
  const stamp = stamps.find((entry) => entry.id === bound.interface);
  if (stamp === undefined)
    return violation(
      `agent "${agentId}" does not implement ${bound.interface}: a binding through ${bound.interface} reaches its implementors alone`,
    );
  if (bound.sha !== '' && stamp.contractHash !== bound.sha) {
    return acrossRollout(stamp, bound.sha, request.function).then((ok) =>
      ok
        ? undefined
        : violation(
            `agent "${agentId}" implements ${bound.interface} at its contract ${stamp.contractHash.slice(0, 12)}, not at ${bound.sha.slice(0, 12)}, the one its caller binds: a deploy recompiles the agent behind`,
          ),
    );
  }
  return undefined;
}

/** The ack a request is taken under: the request as it arrived, the
 * caller's inbox in `from`. */
export function ackOf(envelope: CallEnvelope): RequestAck {
  return {
    request: envelope.request,
    from: envelope.replyTo ?? '',
    ...(envelope.sender === undefined ? {} : { sender: envelope.sender }),
    function: envelope.function,
    args: envelope.args,
    ...(envelope.replyTo === undefined ? {} : { replyTo: envelope.replyTo }),
    ...(envelope.caller === undefined ? {} : { caller: envelope.caller }),
    ...(envelope.credentials === undefined ? {} : { credentials: envelope.credentials }),
    ...(envelope.bound === undefined ? {} : { bound: envelope.bound }),
    ...(envelope.prepared === undefined ? {} : { prepared: envelope.prepared }),
    shape: RECORDING_SHAPE,
    at: wallNowMs(),
  };
}

/** The shape a take names: the first, where it names none. */
export function shapeOfTake(ack: RequestAck): number {
  return ack.shape ?? FIRST_RECORDING_SHAPE;
}

/** What the post of a request a log knows is acked with: the response
 * when one stands in the log, the record's own, and nothing beside the
 * ack otherwise, the request taken and not answered yet, or answered
 * and dropped from the log by a mark since, its caller holding the
 * answer or waiting for none. */
export function ackFrom(known: Known): { outcome: unknown } | undefined {
  return known.as === 'answered' ? { outcome: known.response.outcome } : undefined;
}

/** A request a post handed to a task, a job or a worker: given back
 * when it names another copy; refused in words when the agent does not
 * serve it; answered from the log when the log holds it; else taken
 * here and run. */
export async function serveRequest(
  unit: ServedUnit,
  posted: PostedCall,
  envelope: CallEnvelope,
): Promise<void> {
  const own = unit.journal;
  if (own === undefined) {
    posted.giveBack(1000);
    return;
  }
  // A REQUEST NAMED TO ANOTHER COPY IS NOT THIS COPY'S: it is given
  // back, its sender reads the record of the copy it named again, and
  // no log but this copy's own is read here.
  if (logNameOf(envelope.to) !== own.log) {
    posted.giveBack(1000);
    return;
  }
  const journal = own;
  const known = journal.knows(envelope.request);
  if (known !== undefined) {
    // The log knows the request: the post is acked from it, and
    // nothing runs.
    debug('%s %s: %s in the log', unit.service, envelope.request, known.as);
    posted.confirm(ackFrom(known));
    return;
  }
  // New work alone is held to the contract this version serves: a
  // request a log knows is answered from it whatever the function is
  // here now.
  const check = refusalOf(unit.agentId, unit.functions, envelope);
  let refused: RecordedError | undefined;
  try {
    refused = check instanceof Promise ? await check : check;
  } catch (error) {
    // The check reads the agents record, and the read failed: nothing is
    // known of the pin, so the request is neither taken nor refused, and
    // its sender asks again.
    kernelSay(
      `${unit.service}/${envelope.function} ${envelope.callId}: its pin could not be checked: ${failureForRecord(error).error}; the post is given back\n`,
    );
    posted.giveBack(1000);
    return;
  }
  if (check instanceof Promise) {
    const landed = journal.knows(envelope.request);
    if (landed !== undefined) {
      posted.confirm(ackFrom(landed));
      return;
    }
  }
  if (refused !== undefined) {
    posted.refuse(refused);
    return;
  }
  // A process that drains, and one in the middle of leaving, take
  // nothing new: the post is answered "ask again", with nothing of the
  // request recorded.
  if (isDraining() || isLeaving()) {
    posted.giveBack(1000);
    return;
  }
  const ack = ackOf(envelope);
  unit.starting.add(ack.request);
  try {
    if (!(await journal.take(ack))) {
      unit.starting.delete(ack.request);
      noteRoom();
      const taken = journal.knows(ack.request);
      if (taken) posted.confirm(ackFrom(taken));
      else posted.giveBack(500);
      return;
    }
  } catch (error) {
    if (unconfirmedWrite(error)) {
      // The ack may be stored: the request stays held here, so its
      // sender is never declined and pins nowhere else, and the process
      // leaves for the log to be read again by the next life.
      kernelSay(
        `${unit.service}/${envelope.function} ${envelope.callId}: ${failureForRecord(error).error}; the process leaves\n`,
      );
      posted.giveBack(1000);
      retireProcess(failureForRecord(error).error);
      return;
    }
    unit.starting.delete(ack.request);
    noteRoom();
    kernelSay(
      `${unit.service}/${envelope.function} ${envelope.callId} was not taken: ${failureForRecord(error).error}\n`,
    );
    posted.giveBack(1000);
    return;
  }
  // The ack is durable: the post is answered, and the body runs. A call
  // in is counted the moment it is first taken, whatever its runs do
  // after.
  posted.confirm();
  countTotals({ callsIn: 1 });
  drive(unit, journal, ack, envelope.args);
}

/** Meets a request this copy's own log took and never answered, at the
 * copy's start: by its recovery and the agent's type. A service's
 * program meets its own by its replay, so none comes here. */
export function meetTaken(unit: ServedUnit, journal: Journal, taken: Taken): void {
  const ack = taken.ack;
  if (ack === undefined || taken.response !== undefined) return;
  if (unit.bodies.has(ack.request)) return;
  if (ack.cancelled) {
    void answerInPlace(unit, journal, ack, {
      error: cancelledOutcome(ack.request, unit.service, ack.function),
    });
    return;
  }
  if (unit.definition.kind === 'job') {
    void answerInPlace(unit, journal, ack, {
      error: { kind: 'terminal', message: deadJobWords(unit.agentId, ack.function, ack.request) },
    });
    return;
  }
  // A task's or a worker's request whose history lay in a snapshot that
  // the record names no more: the history went with it.
  if (recoveryOf(taken, false) === 'lost') {
    void answerInPlace(unit, journal, ack, {
      error: {
        kind: 'terminal',
        message: lostSnapshotWords(unit.service, ack.function, ack.request),
      },
    });
    return;
  }
  const refused = preparedRefusal(unit.agentId, ack.prepared);
  if (refused !== undefined) {
    void answerInPlace(unit, journal, ack, { error: refused });
    return;
  }
  drive(unit, journal, ack, ack.args);
}

/** A SERVICE'S CALL THAT NOBODY WAITS FOR, ENDED BECAUSE ITS VERSION IS
 * REPLACED, GOES ON TO THE COPY THAT SERVES IN ITS PLACE. It has no
 * caller to ask it again, so the ending copy sends it on itself: the
 * request is made part of the old one's answer, in the same write, and
 * this copy holds it, as anything it sent, until that copy took it.
 * The program ends such a call only once a copy serves in its place,
 * and names it here. */
export function forwardOnReplacement(
  unit: ServedUnit,
  journal: Journal,
  ack: RequestAck,
  outcome: Outcome,
): { forward?: RequestSent } {
  if (
    ack.cancelled ||
    unit.definition.kind !== 'service' ||
    ack.replyTo !== undefined ||
    !('error' in outcome) ||
    !outcome.error.replaced
  )
    return {};
  const to = unit.program?.successor;
  if (to === undefined) {
    kernelSay(
      `${unit.service}/${ack.function} ${callIdOfRequest(ack.request)}: ended as replaced with no copy serving in this version's place; nobody waits for it, and it goes on to none\n`,
    );
    return {};
  }
  return {
    forward: {
      request: requestIdFor(callIdOfRequest(ack.request)),
      parent: 'forward/' + ack.request,
      ordinal: 1,
      to: { ...to, life: journal.life },
      function: ack.function,
      args: ack.args,
      ...(ack.caller === undefined ? {} : { caller: ack.caller }),
      ...(ack.bound === undefined ? {} : { bound: ack.bound }),
      ...(ack.prepared === undefined ? {} : { prepared: ack.prepared }),
      ...(ack.credentials === undefined ? {} : { credentials: ack.credentials }),
      at: wallNowMs(),
    },
  };
}

/** The requests being answered in place now, each with its write on
 * its way: a second answer asked meanwhile waits for the first's. */
const answeringInPlace = new Map<string, Promise<void>>();

/** Answers a request in place of its body, in words: once, however
 * often asked. WHAT A CALLER MAY BE TOLD IS WHAT THE LOG HOLDS: the
 * outcome the log holds once the write is over is answered, whoever
 * wrote it, and nothing when no answer stands there, so nobody is told
 * an answer that was not written. */
export async function answerInPlace(
  unit: ServedUnit,
  journal: Journal,
  ack: RequestAck,
  outcome: Outcome,
): Promise<Outcome | undefined> {
  const held = (): Outcome | undefined => journal.takenOf(ack.request)?.response?.outcome;
  let writing = answeringInPlace.get(ack.request);
  if (writing === undefined) {
    if (held() !== undefined) return held();
    kernelSay(
      `${unit.service}/${ack.function} ${callIdOfRequest(ack.request)}: ${'error' in outcome ? outcome.error.message : 'answered'}\n`,
    );
    writing = answer(unit, journal, ack, outcome)
      .catch((error: unknown) => {
        kernelSay(
          `${unit.service}/${ack.function} ${callIdOfRequest(ack.request)}: the answer could not be recorded: ${failureForRecord(error).error}\n`,
        );
      })
      .finally(() => {
        answeringInPlace.delete(ack.request);
      });
    answeringInPlace.set(ack.request, writing);
  }
  await writing;
  return held();
}

/** The body's answer: the response record first, then the post; the
 * resend posts again until the caller acks. A worker's run over ends
 * the process with the run's code. */
async function answer(
  unit: ServedUnit,
  journal: Journal,
  ack: RequestAck,
  outcome: Outcome,
): Promise<void> {
  // A response standing in the log already is the call's answer: the
  // first life wrote it after the freeze, or a taker did, and this
  // body's own is not recorded beside it; the resend posts the
  // standing one until the caller acks it.
  if (journal.takenOf(ack.request)?.response !== undefined) {
    considerResend();
    return;
  }
  const written = await journal.answer({
    ...forwardOnReplacement(unit, journal, ack, outcome),
    request: ack.request,
    outcome,
    ...(ack.replyTo === undefined ? {} : { replyTo: ack.replyTo }),
    at: wallNowMs(),
  });
  if (written.type !== 'response sent') throw new Error('a response record was expected');
  // The answer that goes on from here is the record's: what the log
  // holds is what the caller is posted, now and at every resend,
  // whatever the body's code does to the value it returned.
  const response = written.data;
  stateOver(unit, journal.log, ack, response.outcome);
  if (ack.replyTo !== undefined) {
    const acked = await postResponse(response).catch(() => false);
    if (acked) journal.noteResponseAcked(ack.request);
    else considerResend();
  }
  if (unit.definition.kind === 'worker' && ack.request === unit.runRequest) {
    const said = response.outcome;
    const code = unit.runEnded(
      ack.request,
      'error' in said ? { error: said.error } : { result: said.result },
    );
    unit.endProcess?.(code);
  }
}

/** Runs a body under its ack and answers it. */
function drive(unit: ServedUnit, journal: Journal, ack: RequestAck, args: unknown): void {
  const { request } = ack;
  if (unit.bodies.has(request)) return;
  // A resumed task can import a stop written by the previous owner.
  journal.onCancellation ??= (id) => {
    unit.bodies.get(id)?.end();
  };
  const lifetime = new CallLifetime();
  lifetime.abortOnDrain = unit.definition.kind === 'worker';
  unit.bodies.set(request, {
    journal,
    end: () => {
      lifetime.abort();
    },
  });
  if (unit.definition.kind === 'worker') unit.runRequest ??= request;
  const drain = holdDrain();
  void (async () => {
    try {
      const fn = unit.functions[ack.function];
      let outcome: Outcome | 'cut';
      if (fn === undefined) {
        outcome = {
          error: {
            kind: 'contract-violation',
            message: `agent "${unit.agentId}" has no function "${ack.function}"`,
          },
        };
      } else {
        outcome = await runCall(unit, journal, fn, ack, args, lifetime);
      }
      if (outcome === 'cut') return;
      await answer(unit, journal, ack, writableOutcome(outcome, `${unit.service}/${ack.function}`));
    } catch (error) {
      kernelSay(
        `${unit.service}/${ack.function} ${callIdOfRequest(request)}: ${failureForRecord(error).stack ?? failureForRecord(error).error}\n`,
      );
    } finally {
      drain();
      unit.letGo(request);
      journal.dropScope(request);
    }
  })();
}

/** Runs a single call. A drain or loss of ownership leaves
 * recovery to the next owner. Application failures close the request. */
async function runCall(
  unit: ServedUnit,
  journal: Journal,
  fn: AgentFunction,
  ack: RequestAck,
  args: unknown,
  owner: CallLifetime,
): Promise<Outcome | 'cut'> {
  const { request, function: functionName } = ack;
  const scope = journal.scope(request);
  // The story the request is in the traces: its call's handle at the
  // destination its caller chose, which the log it lies in names.
  const storyId = storyOfLog(journal.log, request);
  await scope.nextAttempt(owner.signal, (error) => {
    owner.abandon(error);
  });
  await admitWhenFree(functionName);
  // The attempt's place among the slots: its waits for another
  // agent's answer give the slot back for as long as they last.
  const slot = callSlot();
  unit.starting.delete(request);
  const runOf = journal.nextRun();
  try {
    if (unit.definition.kind !== 'job') checkReplayShape(shapeOfTake(ack));
    const output = await runFunction(unit, scope.lane(request), fn, ack, args, owner, {
      storyId,
      runOf,
      slot,
    });
    owner.assertActive();
    // The body's code is done: its end is held to its log, as each of
    // its commands was.
    const off = scope.endsOffPath(request);
    if (off !== undefined) throw off;
    // A failed cleanup retires the process. It cannot change a completed result.
    await owner.close().catch(() => undefined);
    return { result: output };
  } catch (error) {
    owner.abort();
    await owner.close().catch(() => undefined);
    const fenced = error instanceof CernantoError && error.details?.['fenced'] === true;
    if (scope.diverged !== undefined) {
      kernelSay(
        `${unit.service}/${functionName} ${callIdOfRequest(request)}: ${scope.diverged.message}\n`,
      );
      return { error: failureRecord(scope.diverged) };
    } else if (fenced) {
      kernelSay(`${unit.service}/${functionName} ${callIdOfRequest(request)}: ${error.message}\n`);
      return 'cut';
    } else if (journal.takenOf(request)?.ack?.cancelled) {
      return { error: cancelledOutcome(request, unit.service, functionName) };
    } else if (owner.abortOnDrain && (isDraining() || closedFor() !== undefined)) {
      return 'cut';
    } else {
      // A failure of the body's own code is its end as much as a
      // result, and is held to its log the same way. One the kernel
      // ended the body with (its lifetime's own reason) comes where
      // it comes, and keeps its words.
      const off =
        owner.signal.reason === error || ofOtherShape(error)
          ? undefined
          : scope.endsOffPath(request);
      if (off !== undefined)
        kernelSay(`${unit.service}/${functionName} ${callIdOfRequest(request)}: ${off.message}\n`);
      return { error: failureRecord(off ?? error) };
    }
  } finally {
    slot.over();
    release();
    noteRoom();
  }
}

/** Tasks and workers use the call's journal. Jobs own the same
 * lifetime and run live, with only their request and response recorded. */
async function runFunction(
  unit: ServedUnit,
  journal: ReturnType<ReturnType<Journal['scope']>['lane']>,
  fn: AgentFunction,
  ack: RequestAck,
  input: unknown,
  owner: CallLifetime,
  run: { storyId: string; runOf: () => string; slot: CallSlot },
): Promise<unknown> {
  const { function: functionName } = ack;
  const callId = callHandle(unit.service, callIdOfRequest(ack.request), unit.version);
  const secret = secretRequest(unit, ack);
  const callerAgentId = callerAgentOf(ack);
  const parentCallId = parentCallOf(ack);
  const parentStoryId = ack.caller?.story;
  const kind = unit.definition.kind;
  const context: CallContext = {
    agentId: unit.agentId,
    ...(kind === 'job' ? { attemptId: owner.id } : {}),
    callId,
    handle: callId,
    ...(callerAgentId === undefined ? {} : { callerAgentId }),
    ...(ack.caller?.target === undefined ? {} : { callerTarget: ack.caller.target }),
    ...(parentCallId === undefined ? {} : { callerCallId: parentCallId }),
    ...callParentField(ack),
    storyId: run.storyId,
    ...(parentStoryId === undefined ? {} : { parentStoryId }),
    childParentStory: run.storyId,
    runOf: run.runOf,
    ...(ack.caller?.charge === undefined ? {} : { charge: ack.caller.charge }),
    shape: shapeOfTake(ack),
  };
  const recorded = !secret;
  const story = recorded ? storyOfRun(ack, run) : undefined;
  const lineage = {
    ...(parentCallId === undefined ? {} : { parentCallId }),
    ...(callerAgentId === undefined ? {} : { callerAgentId }),
  };
  const backend = durableBackend({
    ...(kind === 'job' ? {} : { journal }),
    context,
    signal: owner.signal,
    slot: run.slot,
    end: (error) => {
      owner.abandon(error instanceof Error ? error : new Error(String(error)));
    },
  });
  const body = async (): Promise<unknown> => {
    const trace = traceCounter();
    const records = openFunctionRecords(
      {
        agentId: unit.agentId,
        callId,
        attemptId: context.attemptId,
        function: functionName,
        input,
        credentials: ack.credentials,
        ...lineage,
        story,
      },
      trace,
      { begin: recorded && !journal.isReplaying() },
    );
    try {
      // Neither the take nor a later replay sees application mutations.
      const output = await runUnderExecution({ backend, context, kind, owner, trace }, owner, () =>
        Promise.resolve(fn(readingOf(input))).then(wireResult),
      );
      owner.assertActive();
      if (kind !== 'job') await journal.requireSent();
      if (recorded) records.ended(output, wallElapsedMs() - records.startedAt);
      return output;
    } catch (error) {
      const failure = secret ? markSecretFailure(error) : error;
      if (recorded) records.failed(failure);
      throw failure;
    }
  };
  return recorded ? body() : runUnrecorded(body);
}
