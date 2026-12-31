// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { TraceRecord } from '../gateway/types.gen.js';
import type { Run, Workspace } from './model.js';
import { encode, serial, iso, Refusal } from './model.js';
import type { Store } from './store.js';

function label(name: string) {
  return name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
}
function render(value: unknown, indent = '', depth = 0): string[] {
  if (value === undefined) return [];
  if (depth > 6) return [indent + '…'];
  if (typeof value !== 'object' || value === null)
    return [indent + (typeof value === 'string' ? value : JSON.stringify(value))];
  const list = Object.entries(value);
  if (!list.length) return [indent + (Array.isArray(value) ? '[]' : '{}')];
  return list.slice(0, 100).flatMap(([k, v]: [string, unknown]) => {
    const name = Array.isArray(value) ? String(Number(k) + 1) : label(k);
    if (v && typeof v === 'object') return [indent + name, ...render(v, indent + '  ', depth + 1)];
    const text = String(v);
    const keep = k === 'bytes' || k === 'contentBase64' ? text : text.slice(0, 2048);
    return [indent + name + ': ' + keep];
  });
}
export function lines(r: TraceRecord) {
  const time = r.at.slice(11, 19);
  if (r.kind === 'log') return [time + '  ' + r.message];
  const what =
    r.kind === 'begin'
      ? (r.input ?? r.args)
      : r.kind === 'agent-call'
        ? r.result
        : r.kind === 'function'
          ? r.output
          : undefined;
  const fn = 'function' in r ? label(r.function ?? '') : '';
  return [
    time + '  ' + (r.kind === 'begin' ? '← ' : '→ ') + fn,
    ...render(what).map((s) => '            ' + s),
  ];
}
type Emit = (data: unknown) => void;
type Closable = (emit: Emit, end: () => void) => () => void;
export function events(signal: AbortSignal, start: Closable) {
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let done = false;
      const raw = (frame: string) => {
        if (!done) controller.enqueue(encode(frame + '\n\n'));
      };
      const ping = setInterval(() => {
        raw(': ping');
      }, 15000);
      const end = () => {
        if (done) return;
        done = true;
        clearInterval(ping);
        signal.removeEventListener('abort', end);
        stop();
        controller.close();
      };
      raw(': stream open');
      signal.addEventListener('abort', end, { once: true });
      const off = start((data) => {
        raw('data: ' + serial(data));
      }, end);
      stop = () => {
        clearInterval(ping);
        off();
        signal.removeEventListener('abort', end);
      };
      const closed = () => done;
      if (closed()) stop();
      else if (signal.aborted) end();
    },
    cancel() {
      stop();
    },
  });
  return new Response(stream, {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' },
  });
}
export function gitEvents(signal: AbortSignal, result: unknown, message: string) {
  return events(signal, (send, end) => {
    const callId = 'git:c-' + crypto.randomUUID();
    send({ accepted: { callId } });
    send({
      record: {
        callId,
        agentId: 'cernanto/git',
        at: iso(),
        seq: 1,
        kind: 'log',
        level: 'info',
        message,
      },
    });
    send({ result });
    end();
    return () => {};
  });
}
export function streamResult(store: Store, signal: AbortSignal, run: Run, query: URLSearchParams) {
  return events(signal, (send, end) => {
    const id = run.call.callId;
    if (query.get('earlyId') === 'true') send({ assigned: { callId: id } });
    send({ accepted: { callId: id } });
    let pos = 0;
    const step = (w: Workspace) => {
      const r = w.calls[id];
      if (!r) {
        end();
        return;
      }
      for (const record of r.records.slice(pos))
        send(query.get('view') === 'live' ? { record, lines: lines(record) } : { record });
      pos = r.records.length;
      if (r.call.status !== 'running') {
        send(r.error ? { error: { kind: 'terminal', message: r.error } } : { result: r.result });
        end();
      }
    };
    const stop = store.watch(step);
    const failure = store.onFailure((e) => {
      send({ error: { kind: 'terminal', message: e.message } });
      end();
    });
    step(store.snapshot);
    return () => {
      stop();
      failure();
    };
  });
}
export function summary(r: Run) {
  return {
    ...r.call,
    durationMs: r.call.status === 'running' ? Date.now() - r.start : r.call.durationMs,
  };
}

export function recordedCall(w: Workspace, id: string) {
  const run = w.calls[id];
  if (!run?.trace) throw new Refusal('no call ' + JSON.stringify(id) + ' is recorded', 404);
  return run;
}

// A view changes the rendering, never how long a stream follows a call.
// Enter each child once, after the parent record for that call.
export function historyStream(
  store: Store,
  id: string,
  query: URLSearchParams,
  signal: AbortSignal,
) {
  const tree = query.get('tree') === 'true';
  const view = query.get('view');
  if (tree && view !== null) throw new Refusal('a view reads one call: ask without tree');
  recordedCall(store.snapshot, id);
  return events(signal, (send, end) => {
    const entered = new Set<string>();
    const stack = [{ id, offset: 0, child: 0 }];
    function follow(state: Workspace) {
      while (stack.length) {
        const item = stack.at(-1);
        if (!item) break;
        const row = state.calls[item.id];
        if (!row?.trace) {
          stack.pop();
          continue;
        }
        if (!entered.has(item.id)) {
          entered.add(item.id);
          send({ call: summary(row), depth: stack.length - 1 });
        }
        const record = row.records[item.offset];
        if (record) {
          item.offset++;
          send(view ? { record, lines: lines(record) } : { record });
          if (!tree || record.kind !== 'agent-call') continue;
        } else if (row.call.status === 'running') return;

        const child = tree ? row.children[item.child++] : undefined;
        if (child && !entered.has(child)) stack.push({ id: child, offset: 0, child: 0 });
        else if (!record && !child) stack.pop();
      }
      end();
    }
    const stop = store.watch(follow);
    const failure = store.onFailure((error) => {
      send({ error: { kind: 'terminal', message: error.message } });
      end();
    });
    follow(store.snapshot);
    return () => {
      stop();
      failure();
    };
  });
}
export function subscribe(
  store: Store,
  signal: AbortSignal,
  ns: string,
  agent: string | undefined,
  query: URLSearchParams,
) {
  return events(signal, (send, end) => {
    const sizes = new Map<string, number>();
    const since = query.get('since') ?? '';
    const isAgent = agent !== undefined;
    const next = (w: Workspace, first = false) => {
      if (!w.spaces[ns]) {
        end();
        return;
      }
      const backlog: { record: TraceRecord; lines: string[] }[] = [];
      for (const [id, r] of Object.entries(w.calls)) {
        if (!r.trace || r.call.namespace !== ns || (isAgent && r.call.agentId !== agent)) continue;
        for (const record of r.records.slice(sizes.get(id) ?? 0)) {
          if (record.at < since) continue;
          if (isAgent) backlog.push({ record, lines: lines(record) });
          else if (!first && ['begin', 'function', 'agent-call'].includes(record.kind))
            send(record);
        }
        sizes.set(id, r.records.length);
      }
      const n = Number(query.get('backlog') ?? '100');
      const records = first && n >= 0 ? backlog.slice(Math.max(0, backlog.length - n)) : backlog;
      for (const row of records) send(query.get('view') === 'live' ? row : row.record);
    };
    next(store.snapshot, true);
    return store.watch(next);
  });
}
