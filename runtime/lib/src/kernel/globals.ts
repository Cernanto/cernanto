// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Materialized packages bind their inputs to stable source positions.
// Direct embedders use the transparent globals below. Libraries and the
// inside of recorded operations use machine time and fresh entropy.

import { createHook } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { debuglog } from 'node:util';

import { CernantoError } from '../language/errors.js';
import { freshBytes, freshUUID } from './entropy.js';
import { wallElapsedMs, wallNowIso, wallNowMs } from './clock.js';
import type { Execution } from './execution.js';
import {
  currentExecution,
  liveActive,
  nextTraceSequence,
  runLive,
  runWithExecution,
} from './execution.js';
import { RECORD_BYTES_CAP } from './facts.js';
import { LONGEST_TIMER_MS } from './lifetime.js';
import { noteIdleChange } from './idle-signal.js';
import { emitTrace } from '../traces/trace.js';

/** The runtime's own tree: a call from a file under it is the
 * machine's, wherever the runtime is linked. */
const OWN_ROOT = posixPath(dirname(dirname(fileURLToPath(import.meta.url))));

/** A path with forward slashes whatever the system's separator: the
 * tests below read segments, and Windows spells them with `\\`. */
function posixPath(path: string): string {
  return path.replaceAll('\\', '/');
}
/** Where a module composed into its carrier lives: the agent's own
 * code, although under node_modules. */
const COMPOSED_MODULE_MARK = '/node_modules/cernanto-agent-';

type CallSite = NodeJS.CallSite;

const debug = debuglog('cernanto-globals');

/**
 * Whether the call under way came from the agent's own code, read off
 * the first call site outside the patched function: the world's
 * frames are node's builtins, anything under node_modules but a
 * composed module, and the runtime's own tree. A driver's keep-alive,
 * a client's backoff and the runtime's own bookkeeping keep real time
 * and real randomness; the agent's waits and draws are journaled.
 */
function askedByTheAgent(skip: (...args: never[]) => unknown): string | undefined {
  const first = firstCallSite(skip);
  if (first === undefined) return undefined;
  const { site, file, path } = first;
  const own = ownCodeFile(file);
  debug('%s asked by %s: %s', skip.name, own ? 'the agent' : 'the world', path);
  if (!own) return undefined;
  // The code site identifies timers and synchronous observations. The
  // file by its place in the agent's own folder, so the same code laid
  // in another version's folder, or under another plane's root,
  // names them the same, and a version that takes a log over finds
  // the records its code asks for.
  const named = placeOf(path);
  return createHash('sha256')
    .update(`${named}:${String(site.getLineNumber() ?? 0)}:${String(site.getColumnNumber() ?? 0)}`)
    .digest('hex')
    .slice(0, 10);
}

/** The folders the agent's own code lies under: the one its process
 * boots from, as it was named and as the system resolves it, each with
 * forward slashes and its closing one. */
let codeFolders: string[] = [];

/** Says where the agent's own code lies: whoever serves the agent says
 * the folder its process boots from. */
export function agentCodeLiesUnder(folder: string | undefined): void {
  if (folder === undefined) {
    codeFolders = [];
    return;
  }
  const named = new Set([folder]);
  try {
    named.add(realpathSync(folder));
  } catch {
    // A folder that does not resolve is named as it was said.
  }
  codeFolders = [...named].map((path) => `${posixPath(path).replace(/\/+$/, '')}/`);
}

/** A file's place in the agent's own folder; a file outside it (a
 * proof's own, served from no folder) keeps its whole path. */
function placeOf(path: string): string {
  for (const folder of codeFolders) if (path.startsWith(folder)) return path.slice(folder.length);
  return path;
}

/**
 * Whether the call under way came from the runtime's own tree: the
 * kernel's and the trace sink's bookkeeping (the sink's drain, the
 * kernel's own timers) keeps real time and is no
 * work of the copy's, so its timers are neither journaled nor counted
 * among a library's pending ones.
 */
function askedByTheRuntime(skip: (...args: never[]) => unknown): boolean {
  const first = firstCallSite(skip);
  return first !== undefined && first.path.startsWith(OWN_ROOT);
}

/** The first call site with a file outside the patched function, its
 * file as the site spells it and its path with forward slashes. */
function firstCallSite(
  skip: (...args: never[]) => unknown,
): { site: CallSite; file: string; path: string } | undefined {
  // The hook is read to be restored, never called as a method.
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const previous = Error.prepareStackTrace;
  const limit = Error.stackTraceLimit;
  Error.prepareStackTrace = (_error, sites) => sites;
  Error.stackTraceLimit = 6;
  const holder: { stack?: CallSite[] } = {};
  Error.captureStackTrace(holder, skip);
  const sites = holder.stack;
  Error.prepareStackTrace = previous;
  Error.stackTraceLimit = limit;
  if (!Array.isArray(sites)) return undefined;
  for (const site of sites) {
    const file = site.getFileName() ?? site.getScriptNameOrSourceURL();
    if (typeof file !== 'string' || file === '') continue;
    const path = posixPath(file.startsWith('file://') ? fileURLToPath(file) : file);
    return { site, file, path };
  }
  return undefined;
}

/**
 * Whether a call site's file is the agent's own code: not a builtin,
 * not the runtime's own tree, and not under node_modules unless the
 * last node_modules segment is a composed module's (a dependency
 * nested under it is the world's). The file is read by its segments
 * whatever the system's separator: on Windows a call site spells
 * `C:\\...\\node_modules\\...`, and a test on `/node_modules/` alone
 * would read every library there as the agent's.
 */
export function ownCodeFile(file: string): boolean {
  if (file.startsWith('node:')) return false;
  const path = posixPath(file.startsWith('file://') ? fileURLToPath(file) : file);
  if (path.startsWith(OWN_ROOT)) return false;
  const last = path.lastIndexOf('/node_modules/');
  return last === -1 || path.startsWith(COMPOSED_MODULE_MARK, last);
}

/** A journaled operation's execution and the code site that asked for it. */
interface Asked {
  execution: Execution;
  site: string;
}

/** The execution a journaled operation belongs to: the current one,
 * outside a live body or a lane's action, asked for by the agent's
 * own code. */
type InputSite = string | ((...args: never[]) => unknown);

function journaling(skip: InputSite): Asked | undefined {
  const execution = currentExecution();
  if (execution === undefined || liveActive()) return undefined;
  const site = typeof skip === 'string' ? skip : askedByTheAgent(skip);
  return site === undefined ? undefined : { execution, site };
}

// --- The clock -----------------------------------------------------

const RealDate = Date;
const realNow = Date.now.bind(Date);

function moment(skip: InputSite): number {
  const asked = journaling(skip);
  return asked === undefined ? realNow() : asked.execution.backend.clock(realNow, asked.site);
}

const realElapsed = performance.now.bind(performance);
function patchedElapsed(): number {
  return elapsedAt(patchedElapsed);
}
function elapsedAt(site: InputSite): number {
  const asked = journaling(site);
  return asked === undefined
    ? realElapsed()
    : asked.execution.backend.clock(realElapsed, `elapsed:${asked.site}`);
}

// Select the agent clock when the reference is read. A promise can call
// Date or Date.now without a user frame. All aliases share one identity.
function agentNow(): number {
  return moment(askedByTheAgent(agentNow) ?? 'Date.now');
}

const agentDate = new Proxy(RealDate, {
  apply: () => new RealDate(moment('Date()')).toString(),
  construct: (target, args, newTarget) =>
    Reflect.construct(target, args.length === 0 ? [moment('new Date()')] : args, newTarget) as Date,
  get: (target, key, receiver): unknown =>
    key === 'now' ? agentNow : Reflect.get(target, key, receiver),
});
// A method selected through a global alias can later be called without
// any JavaScript caller. Select the stable function while reading it.
// The function looks up the current execution only when it runs.
function exposeInput(target: object, key: string, machine: unknown, agent: unknown): void {
  const enumerable = Object.prototype.propertyIsEnumerable.call(target, key);
  Object.defineProperty(target, key, {
    configurable: true,
    enumerable,
    get: function readInput() {
      const caller = firstCallSite(readInput);
      return caller !== undefined && ownCodeFile(caller.file) ? agent : machine;
    },
    set(this: object, value: unknown) {
      Object.defineProperty(this, key, { value, configurable: true, writable: true, enumerable });
    },
  });
}

function agentElapsed(): number {
  return elapsedAt(askedByTheAgent(agentElapsed) ?? 'performance.now');
}

function installClock(): void {
  exposeInput(globalThis, 'Date', RealDate, agentDate);
  exposeInput(RealDate.prototype, 'constructor', RealDate, agentDate);
  exposeInput(performance, 'now', patchedElapsed, agentElapsed);
}

// --- The timers ----------------------------------------------------

const realSetTimeout = globalThis.setTimeout.bind(globalThis);
const realClearTimeout = globalThis.clearTimeout.bind(globalThis);
const realInterval = globalThis.setInterval.bind(globalThis);
const realClearInterval = globalThis.clearInterval.bind(globalThis);
const realImmediate = globalThis.setImmediate.bind(globalThis);
const realClearImmediate = globalThis.clearImmediate.bind(globalThis);
const realTimeoutSignal = AbortSignal.timeout.bind(AbortSignal);

// Native cancellation includes dispose(), numeric ids and functions
// imported from node:timers. Node reports the end of the resource in
// every case. Keep only deadlines, never a strong reference to a handle.
const timerIds = new WeakMap<object, number>();
const libraryTimers = new Map<number, number>();
const timerEvents = createHook({
  init(id, type, _trigger, resource) {
    if (type === 'Timeout') timerIds.set(resource, id);
  },
  destroy(id) {
    if (libraryTimers.delete(id)) {
      if (!libraryTimers.size) timerEvents.disable();
      // Run listeners outside the async hook.
      realImmediate(noteIdleChange);
    }
  },
});

export function libraryTimersDue(): number[] {
  return [...libraryTimers.values()];
}

function trackTimeout(
  schedule: () => NodeJS.Timeout,
  ms: number,
  previous?: number,
): NodeJS.Timeout {
  if (!libraryTimers.size) timerEvents.enable();
  try {
    const timer = schedule();
    const id = timerIds.get(timer);
    // Refreshing after firing creates a new resource. A cancelled
    // handle retains its old id and does not start a new timer.
    if (id !== undefined && (id !== previous || libraryTimers.has(id))) {
      libraryTimers.set(id, wallElapsedMs() + ms);
      noteIdleChange();
    }
    return timer;
  } finally {
    if (!libraryTimers.size) timerEvents.disable();
  }
}

/** A timer handle shaped enough for library code that calls unref and
 * friends on what setTimeout answered. */
interface TimerHandle {
  cleared: boolean;
  clear: () => void;
  ref: () => TimerHandle;
  unref: () => TimerHandle;
  hasRef: () => boolean;
  refresh: () => TimerHandle;
  [Symbol.toPrimitive]: () => number;
}

function timerHandle(): TimerHandle {
  const handle: TimerHandle = {
    cleared: false,
    clear: () => undefined,
    ref: () => handle,
    unref: () => handle,
    hasRef: () => false,
    refresh: () => handle,
    [Symbol.toPrimitive]: () => 0,
  };
  return handle;
}

function isTimerHandle(value: unknown): value is TimerHandle {
  return typeof value === 'object' && value !== null && 'cleared' in value && 'clear' in value;
}

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
}

function deferred(): Deferred {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** A timer's wait, as the journal records it: the command with its
 * remainder on a replay. A timer that ran its time was a sleep, and
 * the trace is told of it at the moment it ends; one cleared before
 * that was a bound on something else and leaves the trace nothing.
 * Answers how the wait ended. */
async function journaledWait(
  asked: Asked,
  ms: number,
  cleared: Promise<void>,
  deadline: (due: number) => void,
): Promise<'fired' | 'cleared'> {
  const { execution, site } = asked;
  const outcome = await execution.backend.sleep(ms, cleared, site, deadline);
  if (
    outcome === 'fired' &&
    ms > 0 &&
    !site.startsWith('signal:') &&
    !site.startsWith('interval:')
  ) {
    emitTrace({
      agentId: execution.context.agentId,
      callId: execution.context.callId,
      seq: nextTraceSequence(execution.trace),
      at: wallNowIso(),
      kind: 'sleep',
      durationMs: ms,
    });
  }
  return outcome;
}

function patchedSetTimeout(
  callback: (...args: unknown[]) => unknown,
  ms?: number,
  ...args: unknown[]
): unknown {
  const delayMs = ms ?? 0;
  const waits = Number.isFinite(delayMs) && delayMs > 0;
  if (!waits) return realSetTimeout(callback, ms, ...args);
  // The runtime's own timer keeps real time and counts for nothing,
  // and so does a library's timer set outside any call (a client's
  // keepalive under a stream, armed at the copy's boot): the copy's
  // work is what runs inside its calls.
  if (currentExecution() === undefined || askedByTheRuntime(patchedSetTimeout))
    return realSetTimeout(callback, ms, ...args);
  const timer = trackTimeout(() => realSetTimeout(callback, ms, ...args), delayMs);
  const refresh = timer.refresh.bind(timer);
  timer.refresh = () => trackTimeout(refresh, delayMs, timerIds.get(timer));
  return timer;
}

function agentTimeout(
  callback: (...args: unknown[]) => unknown,
  ms = 0,
  ...args: unknown[]
): unknown {
  const asked = journalFor(agentTimeout, 'setTimeout');
  if (asked === undefined) return realSetTimeout(callback, ms, ...args);
  return timeout(asked, Number.isFinite(ms) && ms > 0 ? ms : 0, () => callback(...args));
}

function journalFor(fn: (...args: never[]) => unknown, fallback: string): Asked | undefined {
  return journaling(askedByTheAgent(fn) ?? fallback);
}

function timeout(asked: Asked, duration: number, fire: () => unknown): TimerHandle {
  let due = wallNowMs() + duration;
  let release: (() => void) | undefined;
  let transferred: NodeJS.Timeout | undefined;
  let finished = false;
  const handle = schedule(
    asked,
    duration,
    () => {
      finished = true;
      release?.();
      return fire();
    },
    false,
    (at) => {
      due = at;
    },
  );

  // Only an explicitly unreferenced one-shot can outlive a call. Its
  // deadline stays in the journal while the call can observe it. Once
  // the live function returns, any remainder belongs to this process.
  const owner = asked.execution.owner;
  if (owner !== undefined && !owner.signal.aborted) {
    const clear = handle.clear;
    handle.clear = () => {
      release?.();
      if (transferred !== undefined) realClearTimeout(transferred);
      clear();
    };
    handle.hasRef = () => transferred?.hasRef() ?? release === undefined;
    handle.ref = () => {
      release?.();
      release = undefined;
      transferred?.ref();
      return handle;
    };
    handle.unref = () => {
      if (transferred !== undefined) transferred.unref();
      if (!finished && !handle.cleared && !owner.signal.aborted) {
        release ??= owner.afterReturn(() => {
          if (asked.execution.backend.isReplaying()) return;
          // Preserve the ended owner's guard on new durable commands.
          // Recheck the recorded wall deadline on every chunk. Passing
          // a larger delay directly to Node would fire it immediately.
          const arm = (): void => {
            const remaining = due - wallNowMs();
            transferred = realSetTimeout(
              () => {
                if (wallNowMs() < due) arm();
                else runLive(fire);
              },
              Math.max(0, Math.min(remaining, LONGEST_TIMER_MS)),
            );
            if (release !== undefined) transferred.unref();
          };
          runWithExecution(asked.execution, arm);
        });
      }
      return handle;
    };
  }
  return handle;
}

/** All durable waits use the same arm, clear and fire commands. Clearing
 * an interval cancels only its current tick. A failed wait ends its owner
 * without running the timer's callback. */
function schedule(
  asked: Asked,
  ms: number,
  fire: () => unknown,
  repeat = false,
  deadline: (due: number) => void = () => undefined,
): TimerHandle {
  const handle = timerHandle();
  const owner = asked.execution.owner;
  const active = (): boolean => !handle.cleared && owner?.signal.aborted !== true;
  function arm(): void {
    if (!active()) return;
    const ended = deferred();
    handle.clear = () => {
      handle.cleared = true;
      ended.resolve();
    };
    const failed = (error: unknown): void => {
      if (owner !== undefined && !owner.signal.aborted)
        owner.abandon(error instanceof Error ? error : new Error(String(error)));
    };
    void journaledWait(asked, ms, ended.promise, deadline).then((outcome) => {
      if (outcome !== 'fired' || !active()) return;
      try {
        // Intervals may overlap an asynchronous tick. Either kind of
        // callback failure ends the owner and clears its outstanding tick.
        const result = fire();
        if (result !== undefined) void Promise.resolve(result).catch(failed);
        if (repeat) arm();
      } catch (error) {
        failed(error);
      }
    }, failed);
  }
  arm();
  return handle;
}

function patchedInterval(
  callback: (...args: unknown[]) => unknown,
  ms = 0,
  ...args: unknown[]
): unknown {
  return interval(journalFor(patchedInterval, 'setInterval'), callback, ms, args);
}
function interval(
  asked: Asked | undefined,
  callback: (...args: unknown[]) => unknown,
  ms: number,
  args: unknown[],
): unknown {
  if (asked === undefined) return realInterval(callback, ms, ...args);
  return schedule(
    { ...asked, site: `interval:${asked.site}` },
    Number.isFinite(ms) && ms > 0 ? ms : 1,
    () => callback(...args),
    true,
  );
}

function patchedImmediate(callback: (...args: unknown[]) => unknown, ...args: unknown[]): unknown {
  return immediate(journalFor(patchedImmediate, 'setImmediate'), callback, args);
}
function immediate(
  asked: Asked | undefined,
  callback: (...args: unknown[]) => unknown,
  args: unknown[],
): unknown {
  if (asked === undefined) return realImmediate(callback, ...args);
  return schedule({ ...asked, site: `immediate:${asked.site}` }, 0, () => callback(...args));
}

function patchedTimeoutSignal(ms: number): AbortSignal {
  return deadlineSignal(journalFor(patchedTimeoutSignal, 'AbortSignal.timeout'), ms);
}
function deadlineSignal(asked: Asked | undefined, ms: number): AbortSignal {
  // The kernel supports deadlines longer than the native uint32 limit.
  if (
    asked === undefined ||
    !Number.isSafeInteger(ms) ||
    ms < 0 ||
    ms > Number.MAX_SAFE_INTEGER - wallNowMs()
  )
    return realTimeoutSignal(ms);
  const controller = new AbortController();
  schedule({ ...asked, site: `signal:${asked.site}` }, ms, () => {
    controller.abort(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
  });
  // A deadline bounds work owned by this call. Closing its owner must
  // also stop an outstanding fetch. Only actual expiry says TimeoutError.
  const owner = asked.execution.owner;
  return owner === undefined
    ? controller.signal
    : AbortSignal.any([controller.signal, owner.signal]);
}

function patchedClearTimeout(handle: unknown): void {
  if (isTimerHandle(handle)) {
    handle.clear();
    return;
  }
  realClearTimeout(handle as Parameters<typeof realClearTimeout>[0]);
  // A direct clear can release the hold immediately, before the next turn.
  const id = typeof handle === 'object' && handle !== null ? timerIds.get(handle) : undefined;
  if (id !== undefined && libraryTimers.delete(id)) {
    if (!libraryTimers.size) timerEvents.disable();
    noteIdleChange();
  }
}

// Install only the global APIs used by agent code. Imported Node timers
// and runtime deadlines keep their native implementations.
function installTimers(): void {
  exposeInput(globalThis, 'setTimeout', patchedSetTimeout, agentTimeout);
  globalThis.clearTimeout = patchedClearTimeout;
  exposeInput(globalThis, 'setInterval', realInterval, patchedInterval);
  globalThis.clearInterval = (handle) => {
    if (isTimerHandle(handle)) handle.clear();
    else realClearInterval(handle);
  };
  exposeInput(globalThis, 'setImmediate', realImmediate, patchedImmediate);
  globalThis.clearImmediate = (handle) => {
    if (isTimerHandle(handle)) handle.clear();
    else realClearImmediate(handle);
  };
  exposeInput(AbortSignal, 'timeout', realTimeoutSignal, patchedTimeoutSignal);
}

// --- The randomness ------------------------------------------------

// The coding assistant's world draws on the global crypto and Math.random (the
// doctrine; node:crypto is its deterministic subset there), and a
// library's draws are the world's by the frames rule: three patches.
// What a draw takes live comes from the kernel's keyed generator
// (entropy.ts), fresh in every life of a snapshot, never from OpenSSL's
// state alone, which a snapshot carries: a library's request tokens (the
// store's idempotency tokens among them) would repeat across two
// lives and be refused as tokens used before.
const realGetRandomValues = crypto.getRandomValues.bind(crypto);

/** Fills a typed array as the global crypto would, the values mixed
 * with the kernel's keyed bytes so no two lives of a snapshot share
 * them. */
function freshValues<T extends ArrayBufferView>(array: T): T {
  realGetRandomValues(array as never);
  const view = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  const keyed = freshBytes(view.length);
  for (let i = 0; i < view.length; i += 1) view[i] = (view[i] ?? 0) ^ (keyed[i] ?? 0);
  return array;
}

// The library road of Math.random is a generator of the kernel's own
// (xoshiro128**), seeded from the system's bytes at every boot and
// every resume: V8's own generator keeps its state in process memory,
// which a snapshot carries, so two lives of one snapshot would draw alike.
// The agent's own draws are journaled and replay by design.
const seed = new Uint32Array(4);
let seeded = false;

/** Seeds the library road from sixteen bytes of the system's own. */
export function reseedLibraryRandom(bytes: Uint8Array): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < 4; i += 1)
    seed[i] = view.getUint32((i * 4) % Math.max(4, bytes.byteLength - 3), true);
  if (seed.every((word) => word === 0)) seed[0] = 1;
  seeded = true;
}

function rotl(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

/** The next draw of the library road, a double in [0, 1). */
function libraryRandom(): number {
  if (!seeded) reseedLibraryRandom(freshBytes(16));
  const s0 = seed[0] ?? 0;
  const s1 = seed[1] ?? 0;
  const s2 = seed[2] ?? 0;
  const s3 = seed[3] ?? 0;
  const result = Math.imul(rotl(Math.imul(s1, 5) >>> 0, 7), 9) >>> 0;
  const t = (s1 << 9) >>> 0;
  seed[2] = (s2 ^ s0) >>> 0;
  seed[3] = (s3 ^ s1) >>> 0;
  seed[1] = (s1 ^ seed[2]) >>> 0;
  seed[0] = (s0 ^ seed[3]) >>> 0;
  seed[2] = (seed[2] ^ t) >>> 0;
  seed[3] = rotl(seed[3], 11);
  return result / 4294967296;
}

/** One draw, recorded as its json value: a number, a uuid, or bytes
 * as base64. */
function draw<T extends string | number>(skip: InputSite, live: () => T): T {
  const asked = journaling(skip);
  if (asked === undefined) return live();
  return asked.execution.backend.draw(live, asked.site);
}

function drawBytes(skip: InputSite, size: number): Buffer {
  if (size > RECORD_BYTES_CAP) {
    throw new CernantoError({
      kind: 'terminal',
      message: `a draw of ${String(size)} random bytes is past the ${String(RECORD_BYTES_CAP)} the journal records`,
    });
  }
  const encoded = draw(skip, () =>
    Buffer.from(freshValues(new Uint8Array(size))).toString('base64'),
  );
  return Buffer.from(encoded, 'base64');
}

function patchedMathRandom(): number {
  return draw(patchedMathRandom, libraryRandom);
}

function agentRandom(): number {
  return draw(askedByTheAgent(agentRandom) ?? 'Math.random', libraryRandom);
}

function patchedRandomUUID(): string {
  return draw(patchedRandomUUID, freshUUID);
}

function patchedGetRandomValues<T extends ArrayBufferView | null>(array: T): T {
  return fill(patchedGetRandomValues, array);
}
function fill<T extends ArrayBufferView | null>(site: InputSite, array: T): T {
  if (array === null) return realGetRandomValues(array as never);
  const view = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  if (journaling(site) === undefined) return freshValues(array);
  view.set(drawBytes(site, view.length));
  return array;
}

function agentUUID(): string {
  return draw(askedByTheAgent(agentUUID) ?? 'crypto.randomUUID', freshUUID);
}

function agentValues<T extends ArrayBufferView | null>(array: T): T {
  return fill(askedByTheAgent(agentValues) ?? 'crypto.getRandomValues', array);
}

function installRandomness(): void {
  exposeInput(Math, 'random', patchedMathRandom, agentRandom);
  exposeInput(crypto, 'randomUUID', patchedRandomUUID, agentUUID);
  exposeInput(crypto, 'getRandomValues', patchedGetRandomValues, agentValues);
}

let installed = false;

/** Installs the transparent globals once; every patched function
 * answers the real one outside a journaling execution. */
// --- The request body -----------------------------------------------

const realFetch = globalThis.fetch.bind(globalThis);

/** A request whose body is the empty string goes out with no body: the
 * two mean the same on the wire (a content length of zero), but some
 * providers' edges leave the first form from Node's fetch unanswered
 * while answering the second at once. The difference is invisible to
 * the agent's code and its libraries. */
type FetchInput = Parameters<typeof globalThis.fetch>[0];
type FetchInit = NonNullable<Parameters<typeof globalThis.fetch>[1]>;

/** The request as it goes out: the same, except that an empty-string
 * body is no body. */
export function requestAsSent(init: FetchInit | undefined): FetchInit | undefined {
  if (init === undefined || init.body !== '') return init;
  const rest: FetchInit = { ...init };
  delete rest.body;
  return rest;
}

function patchedFetch(input: FetchInput, init?: FetchInit): ReturnType<typeof globalThis.fetch> {
  return realFetch(input, requestAsSent(init));
}

function installFetch(): void {
  globalThis.fetch = patchedFetch;
}

export function installTransparentGlobals(): void {
  if (installed) return;
  installed = true;
  installClock();
  installTimers();
  installRandomness();
  installFetch();
}

/**
 * A materialized package gets its own input functions. Each captures a
 * stable source position, never the call, so a reference taken at module
 * scope works for every execution and survives passing through promises.
 * The other properties of the native objects keep their native receivers.
 */
const captured = new Map<string, unknown>();
export function agentInput(name: string, site: string): unknown {
  if (site !== '') return inputAt(name, site);
  // Capturing a built-in must not allocate a fresh object at each use.
  if (name === 'Date') return agentDate;
  if (name === 'Math') return Math;
  if (name === 'setTimeout') return agentTimeout;
  if (name === 'setInterval') return patchedInterval;
  if (name === 'setImmediate') return patchedImmediate;
  if (!captured.has(name))
    captured.set(name, inputAt(name, createHash('sha256').update(name).digest('hex').slice(0, 16)));
  return captured.get(name);
}

function inputAt(name: string, site: string): unknown {
  switch (name) {
    case 'Date': {
      const now = (): number => moment(site);
      return new Proxy(RealDate, {
        apply: () => new RealDate(now()).toString(),
        construct: (target, args, newTarget) =>
          Reflect.construct(target, args.length === 0 ? [now()] : args, newTarget) as Date,
        get: (target, key, receiver): unknown =>
          key === 'now' ? now : Reflect.get(target, key, receiver),
      });
    }
    case 'Math':
      return Object.create(Math, { random: { value: () => draw(site, libraryRandom) } }) as Math;
    case 'performance':
      return withMethods(performance, { now: () => elapsedAt(`elapsed:${site}`) });
    case 'crypto':
      return withMethods(crypto, {
        randomUUID: () => draw(`uuid:${site}`, freshUUID),
        getRandomValues: (view: ArrayBufferView | null) => fill(`bytes:${site}`, view),
      });
    case 'AbortSignal': {
      const bound = (ms: number): AbortSignal => deadlineSignal(journaling(site), ms);
      return new Proxy(AbortSignal, {
        get: (target, key, receiver): unknown =>
          key === 'timeout' ? bound : Reflect.get(target, key, receiver),
      });
    }
    case 'setTimeout':
      return (fn: (...args: unknown[]) => unknown, ms = 0, ...args: unknown[]) => {
        const asked = journaling(site);
        return asked === undefined
          ? realSetTimeout(fn, ms, ...args)
          : timeout(asked, Number.isFinite(ms) && ms > 0 ? ms : 0, () => fn(...args));
      };
    case 'setImmediate':
      return (fn: (...args: unknown[]) => unknown, ...args: unknown[]) =>
        immediate(journaling(site), fn, args);
    case 'setInterval':
      return (fn: (...args: unknown[]) => unknown, ms = 0, ...args: unknown[]) =>
        interval(journaling(site), fn, ms, args);
    default:
      throw new Error(`Unknown agent input ${name}`);
  }
}
function withMethods<T extends object>(target: T, methods: Record<string, unknown>): T {
  return new Proxy(target, {
    get(object, key): unknown {
      if (typeof key === 'string' && Object.hasOwn(methods, key)) return methods[key];
      const value: unknown = Reflect.get(object, key, object);
      return typeof value === 'function' ? value.bind(object) : value;
    },
  });
}
