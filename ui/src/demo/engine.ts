// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { CallSummary } from '../gateway/types.gen.js';
import { invoiceCost, invoiceLoop, invoiceRecording } from './invoice.js';
import { judge } from './decisions.js';
import {
  bytes,
  fields,
  identified,
  inputOf,
  iso,
  members,
  packageById,
  Refusal,
  spaceOf,
  uid,
  unsupported,
  wire,
  words,
} from './model.js';
import type { Catalog, Deployment, Run, Workspace } from './model.js';
import type { Command, WorkerCall, Notice } from './protocol.js';
import type { Store } from './store.js';

export const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// All offsets are relative to the original call. A slow tool or a transfer
// to another tab must not add a second wait for time that already passed.
function atOffset(run: Run, offsetMs: number) {
  const remaining = run.start + offsetMs - Date.now();
  return remaining > 0 ? delay(remaining) : undefined;
}

// Rounded medians of two local bakery traces (decideIf: 6033, 6179 ms;
// llmNumber: 5025, 5233 ms). These are estimates for unrecorded calls.
const modelMs = { 'cernanto/decision': 6100, 'cernanto/llm': 5100 };

// The IT investigator has no recorded timeline. Estimate the first lookup,
// each subsequent turn and the final answer from the three invoice loops.
const investigationMs = { first: 2000, turn: 2500, answer: 2100 };

export function argsWithFiles(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(argsWithFiles);
  if (!value || typeof value !== 'object') return value;
  const data = fields(value);
  if (typeof data['bytes'] === 'string' && typeof data['name'] === 'string')
    return { ...data, bytes: bytes(data['bytes']) };
  return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, argsWithFiles(v)]));
}
const investigation = 'examples/workflows/incident-investigation';
const platform = (id: string) => id.startsWith('cernanto/');
function callable(cat: Catalog, id: string, fn: string) {
  const p = packageById(cat, id);
  return p.functions.includes(fn) && (!!p.program || id === invoiceLoop || id === investigation);
}
export function begin(
  w: Workspace,
  cat: Catalog,
  ns: string,
  id: string,
  fn: string,
  args: unknown[],
  parent?: Run,
): Run {
  const s = spaceOf(w, ns);
  const system = platform(id) && parent !== undefined;
  const agent = system ? w.spaces['cernanto']?.agents[id] : s.agents[id];
  if (!agent) throw new Refusal('No agent called ' + id + '. Deploy the agent first.', 404);
  const p = identified(w, cat, agent);
  if (
    !system &&
    id.startsWith('solutions/') &&
    /\/(?:reader|matching-loop|policy-loop)$/.test(id) &&
    !callable(cat, agent.origin, fn)
  )
    unsupported('running this step without your own connected model');
  if (!system && !callable(cat, agent.origin, fn)) unsupported('calling ' + id + '.' + fn);
  const callId = `${ns}/${id}:${agent.version}:c-${uid()}`;
  const at = iso();
  const call: CallSummary = {
    namespace: ns,
    agentId: id,
    callId,
    function: fn,
    at,
    durationMs: 0,
    status: 'running',
    copy: { version: agent.version, copy: 1 },
    ...(parent ? { parentCallId: parent.call.callId, callerAgentId: parent.call.agentId } : {}),
  };
  const input = wire(system ? args : inputOf(p, fn, args));
  const run: Run = {
    call,
    trace: agent.traces !== 'off',
    debug: agent.traces === 'debug',
    kind: p.type,
    origin: agent.origin,
    incarnation: agent.incarnation,
    digest: agent.digest,
    args,
    input,
    records: [],
    children: [],
    observations: [],
    start: Date.parse(at),
  };
  run.records.push({
    kind: 'begin',
    of: 'function',
    agentId: id,
    callId,
    at,
    seq: 0,
    function: fn,
    input,
    ...(parent ? { parentCallId: parent.call.callId, callerAgentId: parent.call.agentId } : {}),
  });
  w.calls[callId] = run;
  return run;
}
export function finish(w: Workspace, r: Run, result: unknown, error?: string) {
  if (r.call.status !== 'running') return;
  const c = r.call;
  const durationMs = Date.now() - r.start;
  c.durationMs = durationMs;
  c.status = error ? 'error' : 'ok';
  if (error) {
    c.error = error;
    r.error = error;
  } else r.result = result;
  const outcome = error ? { error } : {};
  r.records.push({
    kind: 'function',
    function: c.function,
    seq: 0,
    agentId: c.agentId,
    callId: c.callId,
    at: iso(),
    input: r.input,
    output: wire(result),
    durationMs,
    ...outcome,
    ...(c.parentCallId
      ? { parentCallId: c.parentCallId, callerAgentId: c.callerAgentId ?? '' }
      : {}),
  });
  const parent = c.parentCallId ? w.calls[c.parentCallId] : undefined;
  if (parent && parent.call.status === 'running') {
    const seq = parent.children.indexOf(c.callId) + 1;
    parent.records.push({
      kind: 'agent-call',
      target: c.agentId,
      function: c.function,
      agentId: parent.call.agentId,
      callId: parent.call.callId,
      at: iso(),
      seq,
      args: r.input,
      result: wire(result),
      durationMs,
      ...outcome,
    });
  }
}
export function cancel(w: Workspace, id: string, message = 'The call was cancelled.') {
  const r = w.calls[id];
  if (!r || r.call.status !== 'running') return;
  for (const child of r.children) cancel(w, child, message);
  finish(w, r, undefined, message);
}
function waitFor(store: Store, id: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const check = (w: Workspace) => {
      const r = w.calls[id];
      if (r?.call.status === 'running') return;
      stop();
      if (!r || r.error) reject(new Error(r?.error ?? 'The call no longer exists.'));
      else resolve(r.result);
    };
    const stop = store.watch(check);
    check(store.snapshot);
  });
}
function putLog(r: Run, message: string, seq: number, debug = false) {
  if (!r.records.some((x) => x.seq === seq && x.kind === 'log'))
    r.records.push({
      kind: 'log',
      at: iso(),
      seq,
      level: debug ? 'debug' : 'info',
      agentId: r.call.agentId,
      callId: r.call.callId,
      message,
    });
}
export function startClock(w: Workspace, cat: Catalog, ns: string, id: string) {
  if (spaceOf(w, ns).agents[id]?.origin === 'examples/basics/clock')
    begin(w, cat, ns, id, 'run', [{}]);
}
interface Instance {
  worker: Worker;
  key: string;
  loaded: Set<string>;
  queue: Promise<void>;
}
const post = (instance: Instance, cmd: Command) => {
  instance.worker.postMessage(cmd);
};
const instanceKey = (ns: string, id: string, d: Deployment) =>
  `${ns}/${id}#${d.version}#${d.incarnation}`;
export class Engine {
  private store: Store;
  private cat: Catalog;
  private tasks = new Map<string, Instance>();
  private started = new Set<string>();
  private owner: number | undefined;
  constructor(store: Store, cat: Catalog) {
    this.store = store;
    this.cat = cat;
    store.onOwnership = (e) => {
      this.stop();
      this.owner = e;
      this.pump(store.snapshot);
    };
    store.watch((w) => {
      this.pump(w);
    });
  }
  private stop() {
    for (const actor of this.tasks.values()) actor.worker.terminate();
    this.tasks.clear();
    this.started.clear();
    this.owner = undefined;
  }
  private pump(w: Workspace) {
    const epoch = this.owner;
    if (epoch === undefined) return;
    if (w.epoch !== epoch) {
      this.stop();
      return;
    }
    for (const [key, actor] of this.tasks) {
      if (key === 'tasks') continue;
      const [name] = key.split('#');
      const [ns, ...segments] = (name ?? '').split('/');
      const id = segments.join('/'),
        d = w.spaces[ns ?? '']?.agents[id];
      if (!d || instanceKey(ns ?? '', id, d) !== key) {
        actor.worker.terminate();
        this.tasks.delete(key);
      }
    }
    for (const run of Object.values(w.calls)) {
      const { callId, namespace, agentId, status } = run.call;
      const d = w.spaces[namespace]?.agents[agentId];
      const tag = callId + ':' + String(run.incarnation);
      if (status !== 'running') {
        if (this.started.delete(tag) && run.error)
          for (const a of this.tasks.values()) post(a, { type: 'cancel', id: callId });
        continue;
      }
      if (this.started.has(tag) || (!d && !platform(agentId))) continue;
      this.started.add(tag);
      const ownsWorker =
        d &&
        (run.kind === 'service' ||
          run.kind === 'worker' ||
          run.kind === 'job' ||
          [
            'examples/workflows/mug-refund',
            'examples/basics/triage',
            'examples/workflows/support-follow-up',
          ].includes(run.origin));
      const key = ownsWorker ? instanceKey(namespace, agentId, d) : 'tasks';
      void this.execute(run, key, epoch).catch((e: unknown) =>
        this.complete(run, undefined, words(e), epoch),
      );
    }
  }
  private complete(run: Run, value: unknown, error: string | undefined, epoch: number) {
    return this.store
      .update((w) => {
        const r = w.calls[run.call.callId];
        if (r?.incarnation === run.incarnation) finish(w, r, value, error);
      }, epoch)
      .catch(() => undefined);
  }
  private async execute(r: Run, key: string, epoch: number) {
    const { origin, args, call: c } = r;
    const ctx = spaceOf(this.store.snapshot, c.namespace);
    if (platform(origin)) {
      const caller = c.callerAgentId ?? '';
      const cfg = ctx.config[caller] ?? {};
      let result: unknown;
      if (origin === 'cernanto/config') {
        if (c.function === 'settings') result = { values: cfg };
        else if (c.function === 'defaultOf')
          result = { value: ctx.config[String(args[0])]?.['default'] };
        else result = { value: cfg[String(args[0])] };
      } else {
        if (origin === 'cernanto/decision' || origin === 'cernanto/llm')
          await atOffset(r, modelMs[origin]);
        const parent = c.parentCallId ? this.store.snapshot.calls[c.parentCallId] : undefined;
        result = judge(parent?.origin ?? caller, c.function, args, this.cat.samples);
      }
      await this.complete(r, result, undefined, epoch);
      return;
    }
    if (origin === investigation) {
      await this.investigate(r, epoch);
      return;
    }
    if (origin === invoiceLoop) {
      const row = invoiceRecording(r);
      await this.note(
        r,
        'Sonnet replay · ' +
          (row.durationMs / 1000).toFixed(1) +
          ' s recorded · $' +
          invoiceCost(row).toFixed(4) +
          ' without caching · $' +
          row.costUsd.toFixed(4) +
          ' reported',
        0,
        epoch,
      );
      let ledgerEntryId = null;
      for (const [i, step] of row.steps.entries()) {
        await atOffset(r, step.offsetMs);
        const result = await this.child(
          r,
          'examples/sandbox/purchasing',
          step.fn,
          step.args,
          i,
          epoch,
        );
        // The compact exercise skips the first bill. Use the receipt the
        // practice service actually issued in this tab, including retries.
        if (step.fn === 'postInvoice') ledgerEntryId = fields(result)['entryId'];
      }
      await atOffset(r, row.durationMs);
      await this.complete(r, { ...row.answer, ledgerEntryId }, undefined, epoch);
      return;
    }
    if (this.owner !== epoch) return;
    const actor = this.instance(key, epoch);
    actor.queue = actor.queue.then(async () => {
      if (r.kind === 'service' && actor.loaded.size === 0) {
        // Restore the same service version, including calls that started before
        // the pending request. Replay a completion only as state, never as a new call.
        for (const previous of Object.values(this.store.snapshot.calls)) {
          if (
            previous.call.namespace !== c.namespace ||
            previous.call.agentId !== c.agentId ||
            previous.call.copy?.version !== c.copy?.version ||
            previous.error === 'The call was cancelled.'
          )
            continue;
          // Resume outstanding waits in admission order. A side effect admitted
          // during a wait (e.g. a deposit) also belongs to this service.
          await this.load(actor, previous, previous.call.status !== 'running');
        }
      }
      await this.load(actor, r, false);
    });
    await actor.queue;
  }
  private instance(key: string, epoch: number): Instance {
    const existing = this.tasks.get(key);
    if (existing) return existing;
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const a: Instance = { worker, key, loaded: new Set(), queue: Promise.resolve() };
    this.tasks.set(key, a);
    worker.onmessage = (event: MessageEvent<Notice>) => {
      if (this.tasks.get(key) !== a) return;
      const msg = event.data,
        r = this.store.snapshot.calls[msg.id];
      if (!r) return;
      void this.event(a, msg, r, epoch).catch((e: unknown) =>
        this.complete(r, undefined, words(e), epoch),
      );
    };
    worker.onerror = (e) => {
      for (const id of a.loaded) {
        const r = this.store.snapshot.calls[id];
        if (r?.call.status === 'running')
          void this.complete(r, undefined, e.message || 'Demo worker failed to start.', epoch);
      }
      worker.terminate();
      this.tasks.delete(key);
    };
    return a;
  }
  private async load(a: Instance, r: Run, replay: boolean) {
    if (a.loaded.has(r.call.callId)) return;
    const impl = packageById(this.cat, r.origin);
    const workspace = spaceOf(this.store.snapshot, r.call.namespace);
    const variant = this.store.snapshot.variants[r.digest];
    const template = variant?.step
      ? 'even'
      : variant?.interval
        ? 'ten'
        : variant?.triage
          ? 'triage'
          : variant?.price
            ? 'price' + String(variant.price)
            : '';
    const program = this.cat.templates[template] ?? impl.program;
    if (!program) unsupported('this agent');
    const files: WorkerCall['files'] = {};
    for (const [name, b] of Object.entries(await members(impl)))
      if (name.startsWith('files/')) files[name.slice(6)] = b;
    const composition = Object.fromEntries(
      Object.entries(workspace.agents).map(([id, d]) => [id, d.digest]),
    );
    const data: WorkerCall = {
      id: r.call.callId,
      namespace: r.call.namespace,
      agent: r.call.agentId,
      origin: impl.id,
      fn: r.call.function,
      args: r.args,
      observations: r.observations,
      files,
      composition,
      debug: r.debug,
      config: workspace.config,
      program,
      digest: r.digest,
      service: r.kind === 'service',
      caller: r.call.callerAgentId ?? 'cernanto/api',
      dependencies: impl.uses,
      replay,
    };
    a.loaded.add(data.id);
    post(a, { type: 'run', run: data });
  }
  private async note(r: Run, text: string, n: number, epoch: number, debug = false) {
    await this.store.update((w) => {
      const current = w.calls[r.call.callId];
      if (current?.call.status === 'running') putLog(current, text, 10000 + n, debug);
    }, epoch);
  }
  private async event(actor: Instance, m: Notice, r: Run, epoch: number) {
    if (m.observations.length > r.observations.length) {
      await this.store.update((w) => {
        const row = w.calls[m.id];
        if (row?.incarnation === r.incarnation && row.observations.length < m.observations.length)
          row.observations = m.observations;
      }, epoch);
    }
    if (m.type === 'snapshot') return;
    if (m.type === 'done') {
      if (r.call.status === 'running') await this.complete(r, m.value, m.error, epoch);
      return;
    }
    if (m.type === 'log') {
      if (r.call.status === 'running')
        await this.note(r, m.message, m.ordinal + 10, epoch, m.debug);
      return;
    }
    try {
      const value = await this.child(r, m.target, m.fn, m.args, m.ordinal, epoch);
      post(actor, { type: 'reply', key: m.key, value });
    } catch (e) {
      post(actor, { type: 'reply', key: m.key, error: words(e) });
    }
  }
  private async child(
    r: Run,
    target: string,
    fn: string,
    args: unknown[],
    index: number,
    epoch: number,
  ) {
    if (r.children[index]) {
      const existing = this.store.snapshot.calls[r.children[index]];
      if (!existing || existing.call.agentId !== target || existing.call.function !== fn)
        throw new Refusal('This call does not match its journal.');
      return waitFor(this.store, r.children[index]);
    }
    const child = await this.store.update((w) => {
      const parent = w.calls[r.call.callId];
      if (!parent || parent.incarnation !== r.incarnation || parent.call.status !== 'running')
        throw new Refusal('The call ended.');
      const earlier = parent.children[index];
      if (earlier) return earlier;
      const called = begin(w, this.cat, r.call.namespace, target, fn, args, parent);
      parent.children[index] = called.call.callId;
      parent.records.push({
        kind: 'begin',
        of: 'call',
        function: fn,
        target,
        seq: index + 1,
        at: called.call.at,
        agentId: r.call.agentId,
        callId: r.call.callId,
        args: called.input,
      });
      return called.call.callId;
    }, epoch);
    return waitFor(this.store, child);
  }
  private async investigate(r: Run, epoch: number) {
    const id = String(r.args[0]),
      agent = 'examples/workflows/incident-records';
    const path: Record<string, string[]> = {
      'IT-41': [],
      'IT-42': ['U12', 'N8', 'C18'],
      'IT-43': ['U51', 'K2', 'Q7'],
      'IT-44': ['W4', 'L9', 'Q1'],
    };
    const evidenceIds = path[id];
    if (!evidenceIds) unsupported('investigating this ticket');
    await this.note(r, 'Demo · Reviewing the ticket and its evidence', 1, epoch);
    const { first, turn, answer } = investigationMs;
    await atOffset(r, first);
    await this.child(r, agent, 'getTicket', [id], 0, epoch);
    for (const [i, ref] of evidenceIds.entries()) {
      await atOffset(r, first + turn * (i + 1));
      await this.child(r, agent, 'getRecord', [id, ref], i + 1, epoch);
    }
    await atOffset(r, first + turn * evidenceIds.length + answer);
    const cause =
      id === 'IT-42'
        ? 'Gateway G2 rejects uploads above 1 MiB. The same file worked through G5.'
        : id === 'IT-43'
          ? 'Atlas reached the project quota of 5,000,000,000 bytes. Birch still has space.'
          : id === 'IT-41'
            ? 'The recording exceeds the published 10 MiB size limit.'
            : null;
    await this.complete(
      r,
      {
        cause,
        evidenceIds,
        unknowns: cause ? [] : ['The original request ID and time are missing.'],
        nextCheck: cause
          ? 'Confirm the limit against a recent upload.'
          : 'Ask for the request ID and timestamp of the next failure.',
      },
      undefined,
      epoch,
    );
  }
}
