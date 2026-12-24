// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { durableBackend } from '../kernel/durable-backend.js';
import { CernantoError, failureForRecord, markSecretFailure } from './errors.js';
import { storeConfigured } from '../kernel/connection.js';
import { agentDeployed } from '../kernel/transport.js';
import { countTotals, emitPointer, emitTrace } from '../traces/trace.js';
import { linkedStoryOf } from '../traces/story.js';
import { chargeField, chargedIn, lifeOfAgent, outgoingCharge } from '../kernel/trace-facts.js';
import { holdLinkedCall } from '../kernel/active-calls.js';
import {
  currentExecution,
  sameShapeOrEnd,
  getCallContext,
  nextTraceSequence,
  peekTraceSequence,
  requireExecution,
  runInBoundary,
  runUnrecorded,
  traceCounter,
} from '../kernel/execution.js';
import type { AgentStub, InterfaceBinding } from './function-types.js';
import type { PreparedCall } from '../kernel/log.js';
import { agentOfWholeId, wholeIdOf } from './naming.js';
import type { CallContext, TraceCounter } from '../kernel/execution.js';

import { RECORDED_OPERATIONS_SHAPE, processFacts } from '../kernel/facts.js';
import { planeBinding } from '../kernel/fit.js';
import { SEAM } from '../kernel/seam.js';
import type { ReadsOf, SendsOf } from '../kernel/seam.js';
import { regionCallNamed, regionWireCall, runAsLinkedModule, servingIdentity } from './serving.js';
import { wallElapsedMs, wallNowIso } from '../kernel/clock.js';
import { openFunctionRecords, recordedInput, runUnderExecution } from '../kernel/function-run.js';

/** A defined agent: its kind and its functions, ready to serve or to run
 * under a proof's own plane. The agent id comes from the source path at
 * registration. */
export interface Definition {
  kind: 'service' | 'task' | 'job' | 'worker' | 'module';
  /** The exported functions, each typed as the coding assistant wrote it: the
   * entry the compiler emits and the glue the runtime writes name
   * them as they are, and the runtime hands each one the call's json
   * (`AgentFunction`) at serve time. */
  functions: Record<string, AgentFunction>;
}

/**
 * An exported agent function as the coding assistant wrote it: its own declared
 * parameters and one promised answer. The wire hands a function one
 * argument, the call's json, which the function parses (exports are
 * the API); a module's helpers take their parameters in process from
 * the code that links them. `never` in the parameter positions accepts
 * every declared parameter list, so a function typed with its input
 * interface, or with three parameters of its own, wires without a
 * cast.
 */
export type AgentFunction = (...args: never[]) => Promise<unknown>;

/** The sequence of the records this process writes outside any
 * call: a suite child's, filed by its parent under the run. */
const plainTrace = traceCounter();

/**
 * Calls a dependency agent through its typed stub as a durable
 * request: the call survives crashes on durable backends and the
 * result is journaled.
 *
 * @example
 * const sent = await call(stub('notifications/telegram-send', 'send'), { chatId, text });
 */

export async function call<TArgs, TResult>(
  stub: AgentStub<TArgs, TResult>,
  args: TArgs,
): Promise<TResult> {
  // Outside any call the code is in the real world, whether the
  // serving region has opened or not: a module-scope reach (a standing
  // channel resolving its configuration and bearer at load, before
  // anything serves) and a region function take the same road, one plain
  // wire call whose called agent journals itself.
  if (currentExecution() === undefined) {
    // Outside the serving region too (module load), but only in a
    // process the plane actually runs: the store address must be
    // explicit there, or importing an agent's module in a test or a
    // tool would silently dial whatever listens on the default port.
    // The region itself is entered only in a served process and keeps
    // its default.
    if (!storeConfigured()) {
      throw new CernantoError({
        kind: 'terminal',
        message:
          `${stub.agentId}.${stub.function} was called outside any call in a process the plane does not ` +
          'run (no store): a call made at module scope is served on the plane alone',
      });
    }
    // A process that belongs to a run (a tester's suite child) speaks
    // as that run: the called agent's records name it as their parent, and
    // the call's boundary is recorded under it like a journaled call's,
    // in this process's own sequence (the parent files the records the
    // child hands up under the run's). Any other process's call from
    // here goes unrecorded, under a caller id of its own.
    const run = processFacts().callId;
    const bound = stub.bound === undefined ? {} : { bound: stub.bound };
    if (run === undefined) {
      return (await regionWireCall(stub.agentId, stub.function, args, bound)) as TResult;
    }
    const identity = { agentId: servingIdentity(), callId: run };
    const secret = stub.secret === true;
    return recordedBoundary(
      { context: identity, trace: plainTrace },
      { target: stub.agentId, function: stub.function, args, secret },
      () =>
        regionWireCall(stub.agentId, stub.function, args, {
          identity,
          ...bound,
        }) as Promise<TResult>,
    );
  }
  const execution = requireExecution();
  const { backend, context } = execution;
  const { agentId, function: functionName } = stub;
  // A secret's call (the contract's mark): the caller's boundary omits
  // the arguments and the result, and the call rides like any other.
  const secret = stub.secret === true;
  return recordedBoundary(
    execution,
    { target: agentId, function: functionName, args, secret },
    async () => {
      const result = (await backend.callAgent(agentId, functionName, args, context.callId, {
        ...(stub.bound === undefined ? {} : { bound: stub.bound }),
      })) as TResult;
      return result;
    },
  );
}

/** What `call` takes beside the call, from a caller that asks for the
 * call itself. */
interface CallOptions {
  /** The contract the caller read, and the package that supplied it. */
  prepared?: PreparedCall;
  /** Names the call: the same key is the same call while it runs and
   * until its answer is delivered. */
  idempotencyKey?: string;
  /** `false` starts the call and answers once the called agent has accepted
   * it, durably: nobody is sent the call's answer. */
  wait?: boolean;
  /** The host the call goes to: it is delivered to the copy of the
   * agent on that server, which takes the lane of its host beside the
   * agent's shared lane (a job's copies do), for an act that is one
   * server's own; absent, whichever copy takes the call serves it. */
  host?: string;
  /** Called once per accepted request, including a new request after a
   * replacement. A follower should switch to the latest request and copy. */
  accepted?: (call: Accepted) => void;
}

/** A call as `call` tells it at its acceptance. */
export interface Accepted {
  callId: string;
  requestId: string;
  copy: { key: string; epoch?: number; address: { host: string; port: number } };
}

/** A call as `call` answers it to a caller that asked for the call
 * itself: its id, which `cancel` takes, and its result when the caller
 * waited. The id of a call that was waited for names the version that
 * ran it, and is the id its records are filed under; the id of a call
 * nobody waited for names no version yet. */
export interface CallAnswer {
  callId: string;
  /** The id of the request the call's records are kept under: the
   * call's id with its request in it; absent for a call nobody
   * waited for. */
  requestId?: string;
  result?: unknown;
}

/**
 * Calls an agent named at run time: the same journaled call a
 * generated dependency module makes, for a target the code learns
 * only when it runs (a tester by its id, a consumer a delivery names).
 * The function's answer comes back as the call's result; a refused or
 * failed call throws in the called agent's words.
 *
 * With options the call itself comes back, its id beside its result.
 * `wait: false` starts the call and answers once the called agent has
 * accepted it, durably, over HTTP: the called agent runs it, nobody is sent
 * its answer, and nothing of it is kept for a later question. Started
 * from a journal, such a call is started at least once: a caller that
 * dies between the post and its own record of it posts again, which the
 * called agent takes as the call it already holds while that call's journal
 * stands, and which runs the call again once the call has ended and its
 * journal is gone.
 */
export async function callNamed(
  agentId: string,
  functionName: string,
  args: unknown,
): Promise<unknown>;
export async function callNamed(
  agentId: string,
  functionName: string,
  args: unknown,
  options: CallOptions,
): Promise<CallAnswer>;
export async function callNamed(
  agentId: string,
  functionName: string,
  args: unknown,
  options?: CallOptions,
): Promise<unknown> {
  if (options === undefined) return call(stub<unknown, unknown>(agentId, functionName), args);
  const prepared = options.prepared;
  const asked = {
    idempotencyKey: options.idempotencyKey,
    prepared:
      prepared?.interface === undefined
        ? prepared
        : {
            ...prepared,
            interface: wholeIdOf(agentOfWholeId(agentId).namespace, prepared.interface),
          },
    wait: options.wait !== false,
    ...(options.host === undefined ? {} : { host: options.host }),
    ...(options.accepted === undefined ? {} : { accepted: options.accepted }),
  };
  // The caller's record of a call nobody waits for holds the call's id
  // in place of an answer.
  const recorded = (answered: CallAnswer): unknown =>
    asked.wait ? answered.result : { callId: answered.callId };
  if (currentExecution() === undefined) {
    requirePlaneIngress(agentId);
    const run = processFacts().callId;
    if (run === undefined) return regionCallNamed(agentId, functionName, args, asked);
    const identity = { agentId: servingIdentity(), callId: run };
    return recordedBoundary(
      { context: identity, trace: plainTrace },
      { target: agentId, function: functionName, args },
      () => regionCallNamed(agentId, functionName, args, { ...asked, identity }),
      recorded,
    );
  }
  const execution = requireExecution();
  const { backend, context } = execution;
  return recordedBoundary(
    execution,
    { target: agentId, function: functionName, args },
    () => backend.callNamed(agentId, functionName, args, asked, context.callId),
    recorded,
  );
}

/**
 * A call of an operation of an implemented document, made by its server
 * from outside any call: `call` waited for, whose arguments at the
 * `credentials` paths are credentials the call's records name without
 * their values. Inside a call it is `call` itself. `own` keeps the call
 * in the copy that makes it: a request a copy read by its document is
 * run by that copy, under the version the document is of.
 */
export async function callOperation(
  agentId: string,
  functionName: string,
  args: unknown,
  credentials: string[],
  options: { own?: boolean } = {},
): Promise<CallAnswer> {
  if (currentExecution() !== undefined) return callNamed(agentId, functionName, args, {});
  requirePlaneIngress(agentId);
  const asked = {
    wait: true,
    ...(credentials.length === 0 ? {} : { credentials }),
    ...(options.own === true ? { own: true } : {}),
  };
  const run = processFacts().callId;
  if (run === undefined) return regionCallNamed(agentId, functionName, args, asked);
  const identity = { agentId: servingIdentity(), callId: run };
  return recordedBoundary(
    { context: identity, trace: plainTrace },
    { target: agentId, function: functionName, args: recordedInput(args, credentials) },
    () => regionCallNamed(agentId, functionName, args, { ...asked, identity }),
    (answered: CallAnswer) => answered.result,
  );
}

/**
 * Asks for a call to end, by its id: the process that holds the call
 * ends its attempt, and the call answers whoever waits for it that it
 * was cancelled. The runtime ends the call with every command it
 * started and refuses every durable operation its body asks for
 * afterwards. A body waiting on the agent's own memory is let go where
 * it stands: it runs on in memory when what it waits for wakes it, and
 * what it answers then goes nowhere. A call that still waits in the
 * stream, taken by no process and waited for by nobody, is removed and
 * never starts. Answers whether the call was reached; a call that
 * already ended, or that nobody runs, answers false. Inside a durable
 * function the ask is journaled (a replay answers what the first attempt
 * saw).
 */
export async function cancel(callId: string): Promise<boolean> {
  if (currentExecution() === undefined) {
    requirePlaneIngress(callId);
    return durableBackend({ context: machineContext() }).cancelCall(callId);
  }
  return requireExecution().backend.cancelCall(callId);
}

/** The context of an ask made outside any call: the process's
 * own identity under the run it belongs to (a suite child's), else a
 * call id nobody has; its journal none. */
function machineContext(): CallContext {
  return {
    agentId: servingIdentity(),
    callId: processFacts().callId ?? `plain-${crypto.randomUUID()}`,
  };
}

/** The plain wire is only for a process the plane runs. */
function requirePlaneIngress(subject: string): void {
  if (!storeConfigured()) {
    throw new CernantoError({
      kind: 'terminal',
      message:
        `${subject} was reached outside any call in a process the plane does not ` +
        'run (no store): module-scope calls serve only on the plane',
    });
  }
}

/** Who called this function, as the transport stamped it: the calling
 * agent's id and its call id, absent for plain and
 * root calls, and, when the caller is a verification form, the
 * agent it stands for (`target`): a caller whose id is the target is
 * the agent's test form, any other caller with a target is its tester.
 * Platform agents key attribution on it (per-agent defaults, seat
 * labels, a place per agent), which keeps identity out of the payload. */
export function caller(): { agentId?: string; callId?: string; target?: string } {
  const context = getCallContext();
  return {
    ...(context?.callerAgentId === undefined ? {} : { agentId: context.callerAgentId }),
    ...(context?.callerCallId === undefined ? {} : { callId: context.callerCallId }),
    ...(context?.callerTarget === undefined ? {} : { target: context.callerTarget }),
  };
}

/**
 * This agent's own id: the name it is deployed under on this plane,
 * for a value the platform must recognize as this agent (a webhook
 * source, the target of a call to itself, a configuration key of its
 * own). Read it here rather than from a literal: while an agent is
 * verified it runs under another name, and a literal names the live
 * agent instead.
 */
export function agentId(): string {
  const id = processFacts().agentId;
  if (id === undefined) {
    throw new CernantoError({
      kind: 'terminal',
      message: 'agentId() was asked outside a served agent: no version names this process',
    });
  }
  return id;
}

/**
 * This process's own package digest, `sha256:<hex>`, as the agents record
 * names the version's package: what a process stamps when it says
 * which bytes it is, the way the compiler stamps its own identity on
 * a compile. A fact of the process.
 */
export function digest(): string {
  const digest = processFacts().digest;
  if (digest === undefined) {
    throw new CernantoError({
      kind: 'terminal',
      message: 'digest() was asked outside a served agent: no version names this process',
    });
  }
  return digest;
}

/**
 * The modules this process composes: each linked module's id to the
 * package digest it runs, empty when it composes none. A fact of the
 * process, the version's composition as the controller planned it.
 */
export function composition(): Record<string, string> {
  return { ...(processFacts().composition ?? {}) };
}

/**
 * The plane's place this process was booted with, a `file:` url on a
 * laptop: a fact of the process, read without a call or a journal
 * record. An agent opens nothing of its own on it, since the platform's
 * agents reach the plane's stores through the interfaces that stand for
 * them; the os module the compile renders keeps the name and its
 * answer.
 */
export function storeUrl(): string {
  const url = processFacts().storeUrl;
  if (url === undefined || url === '') {
    throw new CernantoError({
      kind: 'terminal',
      message:
        'storeUrl() was asked outside a served agent: this process was booted without a store',
    });
  }
  return url;
}

/** What one request to a model cost, as the code that made it reports
 * it: its tokens and its price, when the provider gives one. */
interface UsageReport {
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
}

/**
 * Reports what a request to a model cost, right after the model
 * answered: the amount is added to the totals of the agent the running
 * call names to charge (the last agent of the chain that is not one of
 * the release's own), and of the agent whose code runs when no call
 * names one. Never journaled and never skipped: one execution is one
 * real request, so a request a replay makes again is reported again,
 * as it is paid again.
 */
export function usage(report: UsageReport): void {
  const under = chargedIn(getCallContext());
  if (under === undefined) return;
  const count = (value: unknown): number =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
  const cost = report.costUsd;
  const priced = typeof cost === 'number' && Number.isFinite(cost) && cost >= 0;
  countTotals(
    {
      tokensIn: count(report.inputTokens),
      tokensOut: count(report.outputTokens),
      ...(priced ? { costUsd: cost } : { unpriced: 1 }),
    },
    under,
  );
}

/** The current call's stable identity, also inside a linked module.
 * Outside any call, a process that belongs to a run (a tester's suite
 * child) answers the run's own id, the one its calls go out under, so
 * a module's function reads the same word whether a call or a test of
 * its own runs it; a process that belongs to no run has no call to
 * name, and the ask is refused there. */
export function callId(): string {
  if (currentExecution() === undefined) {
    const run = processFacts().callId;
    if (run !== undefined) return run;
  }
  // Unreferenced process cleanup keeps its identity, but cannot start
  // another durable operation under the closed owner.
  const context = getCallContext() ?? requireExecution().context;
  return context.handle ?? context.callId;
}

/** The local body's attempt identity, for scratch and observation only. */
export function attemptId(): string {
  const owner = requireExecution().owner;
  if (owner === undefined)
    throw new CernantoError({
      kind: 'terminal',
      message: 'this execution has no call lifetime',
    });
  return owner.id;
}

/** The current body's lifetime, for code written against this library
 * itself (the kernel's own roads, a hand-written process). An agent's
 * generated code has its os module, which carries no signal, and its
 * cancellation needs none: the runtime ends a cancelled call with
 * every command it started. The signal ends when the body returns,
 * when its attempt ends, and when the call is cancelled by its handle,
 * whose words it then carries as its reason. A linked module shares
 * the host's signal. An end is an ask, as with every AbortSignal: a
 * wait or an operation that takes the signal ends with it, and code
 * waiting on anything else is let go where it stands and runs on when
 * that wakes it, inside a call whose durable operations are refused.
 * @returns The signal of the body that asks.
 * @example await once(arrivals, 'posted', { signal: callSignal() });
 */
export function callSignal(): AbortSignal {
  const owner = requireExecution().owner;
  if (owner === undefined)
    throw new CernantoError({
      kind: 'terminal',
      message: 'this execution has no call lifetime',
    });
  return owner.signal;
}

/**
 * Records one in-process call the way a wire call is recorded on the
 * caller's side: an `agent-call` record marked linked, with the
 * arguments and the answer, under the caller's own identity. The
 * function runs as the caller: this is the shape for the openapi lane,
 * where the generated operation is the caller's own step against a
 * document.
 */
/**
 * The one boundary of a call as its caller records it: the begin
 * record when the call goes out and the end record with its duration
 * and its result or its error, both under one sequence number of the
 * caller's trace. A secret's boundary (the contract's mark) carries
 * neither the arguments nor the result, and of a failure its kind
 * alone: the one place the rule is applied on the caller's side. The
 * failure leaves the boundary marked, so the records written of it
 * further up carry its kind alone too. A linked call's boundary says
 * so, and a mock's.
 */
async function recordedBoundary<T>(
  caller: { context: Pick<CallContext, 'agentId' | 'callId' | 'attemptId'>; trace: TraceCounter },
  boundary: {
    target: string;
    function: string;
    args: unknown;
    secret?: boolean | undefined;
    linked?: boolean | undefined;
    mocked?: boolean | undefined;
  },
  run: () => Promise<T>,
  resultOf: (result: T) => unknown = (result) => result,
): Promise<T> {
  const { context } = caller;
  const { target, function: functionName, args } = boundary;
  const secret = boundary.secret === true;
  const linked = boundary.linked === true ? { linked: true as const } : {};
  const startedAt = wallElapsedMs();
  const seq = nextTraceSequence(caller.trace);
  emitTrace({
    agentId: context.agentId,
    callId: context.callId,
    seq,
    at: wallNowIso(),
    kind: 'begin',
    of: 'call',
    target,
    function: functionName,
    ...(secret ? {} : { args }),
    ...linked,
  });
  const end = () => ({
    agentId: context.agentId,
    callId: context.callId,
    seq,
    at: wallNowIso(),
    kind: 'agent-call' as const,
    target,
    function: functionName,
    ...(secret ? {} : { args }),
    ...linked,
    ...(boundary.mocked === true ? { mocked: true } : {}),
    durationMs: wallElapsedMs() - startedAt,
  });
  try {
    // The requests the call makes are linked to this record: its
    // attempt, its sequence and their turns under it.
    const result = await runInBoundary({ attempt: context.attemptId ?? '', seq, turns: 0 }, run);
    emitTrace({ ...end(), ...(secret ? {} : { result: resultOf(result) }) });
    return result;
  } catch (error) {
    const failure = secret ? markSecretFailure(error) : error;
    emitTrace({ ...end(), ...failureForRecord(failure) });
    throw failure;
  }
}

/**
 * Runs one linked module function in-process and records the call the
 * way a wire call is recorded, on both sides. The function executes
 * inside the caller's call, as the module. A module is an agent,
 * so the call into it is a call node of its own (a function record
 * under the module's id and a call id derived from the host's,
 * parented to the host), and everything the module does while running,
 * its judgments, its wire calls, its steps, its console lines, its
 * asks, is attributed to the module and nested under that node. The
 * caller keeps its own record of the link, so both conversations show
 * the exchange. Outside an agent's function the linked one just runs.
 */
export async function linkedCall<TArgs, TResult>(
  agentId: string,
  functionName: string,
  args: TArgs,
  fn: (args: TArgs) => Promise<TResult>,
  options?: {
    /** The linked code is a mock the tests wrote in place of the agent
     * (a tester's mock of the agent under test links one per listed
     * id): the caller's record says so, and the trace reads `(mock)`. */
    mocked?: boolean;
    /** The function's arguments or answer are secrets (the contract's
     * mark): both stay out of the traces. */
    secret?: boolean;
  },
): Promise<TResult> {
  const execution = currentExecution();
  if (execution === undefined) return runAsLinkedModule(agentId, () => fn(args));
  const { context } = execution;
  const secret = options?.secret === true;
  // The link's ordinal in the host call is deterministic across
  // replays (the sequence resets when the function starts), so the
  // module's call id is the same each time the journal replays. The
  // ordinal is the link's own begin/end sequence, taken by the
  // recorded call below, so it is read here without consuming.
  const ordinal = peekTraceSequence(execution.trace);
  // The module's story: its host's with the link's mark, as its call id
  // is its host's with that mark.
  const hostStory = context.storyId ?? context.callId;
  const storyId = linkedStoryOf(hostStory, context.attemptId, ordinal);
  const moduleLife = lifeOfAgent(agentId);
  // The host is the module's caller for the trace.
  const moduleContext: CallContext = {
    agentId,
    hostAgentId: context.hostAgentId ?? context.agentId,
    callId: `${context.callId}~${context.attemptId === undefined ? '' : `${context.attemptId}:`}${String(ordinal)}`,
    handle: context.handle ?? context.callId,
    ...(context.attemptId === undefined ? {} : { attemptId: context.attemptId }),
    callerAgentId: context.agentId,
    callerCallId: context.callId,
    storyId,
    parentStoryId: hostStory,
    ...(context.runOf === undefined ? {} : { runOf: context.runOf }),
    ...chargeField(outgoingCharge(context)),
    ...(context.shape === undefined ? {} : { shape: context.shape }),
  };
  const moduleTrace = traceCounter();
  // The link in flight is a call the process holds: a call in of the
  // module that runs, a call out of the code that called it.
  const letGo = holdLinkedCall(agentId, context.agentId);
  const linked = recordedBoundary(
    execution,
    {
      target: agentId,
      function: functionName,
      args,
      secret,
      linked: true,
      mocked: options?.mocked === true,
    },
    async () => {
      // The link is a call into the module, counted as a call over the
      // wire is: in under the module's own life, out under its caller's,
      // once (a replay that runs the link again counts nothing while it
      // replays).
      if (!execution.backend.isReplaying()) {
        if (moduleLife !== undefined) countTotals({ callsIn: 1 }, moduleLife);
        const callerLife = lifeOfAgent(context.agentId);
        if (callerLife !== undefined) countTotals({ callsOut: 1 }, callerLife);
      }
      if (!secret)
        emitPointer({
          parent: hostStory,
          child: storyId,
          agentId,
          attempt: context.attemptId ?? '',
          seq: ordinal,
          turn: 1,
        });
      // A secret's input stays out of every record, the module's own
      // included.
      const records = openFunctionRecords(
        {
          agentId,
          callId: moduleContext.callId,
          function: functionName,
          ...(secret ? {} : { input: args }),
          parentCallId: context.callId,
          callerAgentId: context.agentId,
          ...(secret
            ? {}
            : {
                story: {
                  id: storyId,
                  parentId: hostStory,
                  runOf: context.runOf ?? (() => ''),
                  began: wallNowIso(),
                  ...(moduleLife === undefined ? {} : { alsoUnder: moduleLife }),
                },
              }),
        },
        moduleTrace,
        { begin: true },
      );
      try {
        const run = (): Promise<TResult> =>
          runUnderExecution(
            {
              ...execution,
              context: moduleContext,
              trace: moduleTrace,
              linked: { name: functionName, host: execution.linked?.host ?? context },
            },
            undefined,
            () => {
              execution.owner?.assertActive();
              return fn(args);
            },
          );
        // A secret's run is dark: what the module records inside stays
        // out of the sink, and its wire calls carry the flag.
        const result = secret ? await runUnrecorded(run) : await run();
        records.ended(secret ? undefined : result);
        return result;
      } catch (error) {
        // A secret's failure is marked before the module's own record
        // of it is written.
        const failure = secret ? markSecretFailure(error) : error;
        records.failed(failure);
        throw failure;
      }
    },
    // A file-only provider still contributes the lines read at the move.
    // Only the caller's trace projection changes. The actual result and
    // the journal, including the session's accounting, stay untouched.
    agentId === SEAM.loop.next.agentId && functionName === SEAM.loop.next.function
      ? execution.narration?.remaining
      : undefined,
  );
  try {
    return await linked;
  } finally {
    letGo();
  }
}

/** Makes a typed stub for a dependency function. Generated code gets
 * these from the compiler; hand-written agents make them directly. */
export function stub<TArgs, TResult>(
  agentId: string,
  functionName: string,
  options?: { secret?: boolean; bound?: InterfaceBinding },
): AgentStub<TArgs, TResult> {
  return {
    agentId,
    function: functionName,
    ...(options?.secret === true ? { secret: true } : {}),
    ...(options?.bound === undefined ? {} : { bound: options.bound }),
  };
}

const SECRET_FUNCTION = Symbol.for('cernanto.secret-function');

/**
 * Marks a served function whose arguments or answer are secrets (the
 * contract's `Secret<T>` mark): its call runs unrecorded, the
 * flag forwarded to every call it makes, so the value stays out of
 * every trace.
 */
export function secretFunction<T extends (...args: never[]) => unknown>(fn: T): T {
  Object.defineProperty(fn, SECRET_FUNCTION, { value: true, enumerable: false });
  return fn;
}

/** Whether a served function carries the secret mark. */
export function isSecretFunction(fn: unknown): boolean {
  return (
    typeof fn === 'function' && (fn as unknown as Record<symbol, unknown>)[SECRET_FUNCTION] === true
  );
}

/**
 * The implementor the plane binds for an interface, for a bind that
 * names none. An interface the plane itself decides (the store's, by
 * the plane's place) is bound to what is installed, the implementor
 * linked into this process, the one that fits where several are, and
 * nobody is asked: the config agent stands on the store, so a bind of
 * the store never reaches it. A lone implementor installed for another
 * place is refused in words. Any other interface is an operator's
 * choice: its default,
 * the one setting `<id>/default`, read through the config agent's
 * `defaultOf`, the one reader of the plane's settings; else the
 * fallback the caller gave; else a terminal failure that names the key
 * to set.
 */
export async function boundImplementor(
  interfaceId: string,
  fallback?: string,
  linked?: readonly string[],
): Promise<string> {
  const decided = planeBinding(interfaceId, linked);
  if (decided !== undefined) {
    if (decided.misinstalled !== undefined) {
      throw new CernantoError({
        kind: 'terminal',
        message: `${interfaceId} on this plane is ${decided.implementor}, and the one implementor installed here is ${decided.misinstalled}: the release was installed for another place; install it on this machine again`,
      });
    }
    return decided.implementor;
  }
  const key = `${interfaceId}/default`;
  // The configuration is secret: the read rides marked, as the seam's
  // entry says, so no trace carries the interface or the default it
  // answered. The interface is asked about by its two values, and the
  // default answered is an id as the interface's namespace writes it:
  // its own agent or a platform agent, made whole here, in that
  // namespace.
  const asked = agentOfWholeId(interfaceId);
  const defaultOf = SEAM.config.defaultOf;
  const answer = (await call(
    stub<SendsOf<typeof defaultOf>, ReadsOf<typeof defaultOf>>(
      defaultOf.agentId,
      defaultOf.function,
      { secret: defaultOf.secret === true },
    ),
    { interfaceId: asked.agentId, namespace: asked.namespace },
  )) as ReadsOf<typeof defaultOf> | undefined;
  const value = answer?.value;
  if (typeof value === 'string' && value !== '') return wholeIdOf(asked.namespace, value);
  // A default that is set but is not an agent id is a fault to say, not
  // an absence to fall back from.
  if (value !== undefined && value !== null) {
    throw new CernantoError({
      kind: 'terminal',
      message: `the default ${key} is not an agent id: ${JSON.stringify(value)}`,
    });
  }
  if (fallback !== undefined) return fallback;
  throw new CernantoError({
    kind: 'terminal',
    message: `no implementor is bound for ${interfaceId}`,
  });
}

/**
 * The generated bind module's accessor calls this with the interface
 * id and contract hash baked at its consumer's compile, plus the
 * implementor agent id the caller named at run time. The call itself
 * is the judge of the implementor (a mismatched one fails at its first
 * call); what is refused here is binding yourself: the static rule
 * against granting yourself cannot see a runtime string, and a
 * decorator implementing and consuming one interface would otherwise
 * recurse forever.
 */
export async function boundInterface(binding: {
  interface: string;
  sha: string;
  agent: string;
}): Promise<void> {
  const execution = currentExecution();
  // Outside any call (module scope, the serving region's edge)
  // the wire call that follows carries its own failure words.
  if (execution === undefined) return;
  if (execution.context.agentId === binding.agent) {
    throw new CernantoError({
      kind: 'terminal',
      message: `${binding.agent} may not bind itself through the ${binding.interface} interface`,
    });
  }
  // A refusal is an input too. A different operation in the history
  // says nothing about whether this particular bind succeeded.
  if (!storeConfigured()) return;
  const check = async (): Promise<boolean> => agentDeployed(binding.agent);
  if (execution.backend.journaled)
    sameShapeOrEnd('a named interface binding', RECORDED_OPERATIONS_SHAPE);
  const deployed = execution.backend.journaled
    ? await execution.backend.lane(
        `bind ${JSON.stringify([binding.interface, binding.sha, binding.agent])}`,
        check,
      )
    : await check();
  if (!deployed) {
    throw new CernantoError({
      kind: 'terminal',
      message: `no agent "${binding.agent}" is deployed to bind through the ${binding.interface} interface`,
    });
  }
}
