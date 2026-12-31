// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { invoiceLoop, invoiceRecording } from './invoice.js';
import { NAMESPACE_PATTERN } from '@cernanto/package-format/browser';
import type { CompileRequest, LsLine } from '../gateway/types.gen.js';
import { demoSession } from './session.js';
import { catalogAnswer, picture } from './catalog.js';
import {
  driveCompiles,
  entry,
  land,
  prepare,
  progress,
  step,
  stopAgent,
  version,
} from './deploy.js';
import { argsWithFiles, begin, cancel, Engine, startClock } from './engine.js';
import { historyStream, lines, recordedCall, streamResult, subscribe, summary } from './events.js';
import {
  archive,
  argumentsOf,
  asset,
  bytes,
  checkName,
  decode,
  empty,
  fields,
  identified,
  install,
  iso,
  loadContracts,
  packageById,
  packageFile,
  Refusal,
  serial,
  spaceOf,
  unsupported,
  words,
  textOf,
} from './model.js';
import type { Catalog, Fields, Run, Workspace } from './model.js';
import { demoMap, demoSelection } from './map.js';
import { covers } from '../shared/agents.js';
import { Store } from './store.js';
import { documents, git, prepareWorkspace } from './workspace.js';

const gateway = '/api/cernanto/api';
function requestOperation(cat: Catalog, url: URL, method: string) {
  if (url.origin !== 'http://127.0.0.1:7434' || !url.pathname.startsWith(gateway + '/'))
    throw new Refusal('Unknown demo address', 404);
  const segments = url.pathname.slice(gateway.length).split('/');
  for (const [verb, path, name] of cat.routes) {
    if (verb !== method) continue;
    const pattern = path.split('/');
    if (pattern.length !== segments.length) continue;
    const values: Record<string, string> = {};
    if (
      pattern.every((s, i) => {
        const raw = segments[i] ?? '';
        if (!s.startsWith('{')) return raw === s;
        values[s.slice(1, -1)] = decodeURIComponent(raw);
        return raw !== '';
      })
    )
      return { name, values };
  }
  throw new Refusal('Unknown demo operation: ' + method + ' ' + url.pathname, 404);
}
async function start() {
  const catalog = (await (await asset('catalog.json')).json()) as Catalog;
  const store = await Store.open(catalog, demoSession().storeId);
  new Engine(store, catalog);
  driveCompiles(store, catalog);
  await prepareWorkspace(store, catalog);
  return { catalog, store };
}
let connection: ReturnType<typeof start> | undefined;
function recent(w: Workspace, ns: string, agent?: string) {
  return Object.values(w.calls)
    .filter(
      (r) =>
        (r.call.namespace === ns || ns === '*') && (!agent || agent === r.call.agentId) && r.trace,
    )
    .reverse();
}
/** Count the simulated work once at the agent that requested it. Use
 * the recorded inputs and replies, so a refresh or replay adds nothing. */
function demoUsage(calls: Run[], workspace: Workspace, catalog: Catalog) {
  let inputTokens = 0,
    outputTokens = 0;
  // The offline simulator uses four characters per token and $3 / $15 per
  // million input / output tokens for its examples.
  const tokens = (value: unknown) =>
    value === undefined ? 0 : Math.ceil(JSON.stringify(value).length / 4);
  let recordedUsd = 0,
    recordedInput = 0,
    recordedOutput = 0;
  const include = (turn: Run) => {
    if (turn.call.status !== 'ok') return;
    inputTokens += tokens(turn.input);
    outputTokens += tokens(turn.result);
  };
  for (const call of calls) {
    if (call.origin === invoiceLoop && call.call.status === 'ok') {
      const row = invoiceRecording(call);
      recordedInput += row.inputTokens;
      recordedOutput += row.outputTokens;
      recordedUsd += row.costUsd;
    } else if (catalog.packages[call.origin]?.loop) include(call);
    for (const id of call.children) {
      const child = workspace.calls[id];
      if (child && ['cernanto/llm', 'cernanto/decision', 'cernanto/search'].includes(child.origin))
        include(child);
    }
  }
  if (!inputTokens && !outputTokens && !recordedInput) return {};
  return {
    inputTokens: inputTokens + recordedInput,
    outputTokens: outputTokens + recordedOutput,
    costUsd: recordedUsd + (inputTokens * 3 + outputTokens * 15) / 1_000_000,
  };
}

async function listing(
  w: Workspace,
  cat: Catalog,
  ns: string,
  agent: string | null,
  op: string,
  prefixes: string[] = [],
) {
  const scopes = ns === '*' ? Object.keys(w.spaces) : [ns];
  if (ns !== 'cernanto' && prefixes.some((path) => covers(['cernanto'], path)))
    scopes.push('cernanto');
  const rows = scopes.flatMap((namespace) =>
    Object.entries(spaceOf(w, namespace).agents)
      .filter(([id]) => op === 'ls' || !agent || agent === id)
      .map(([id, d]) => ({ namespace, id, d })),
  );
  if (op === 'history')
    return {
      entries: scopes
        .flatMap((n) => spaceOf(w, n).history)
        .filter((h) => !agent || h.agentId === agent)
        .sort((a, b) => b.at.localeCompare(a.at)),
    };
  if (op === 'agents')
    await loadContracts(
      cat,
      rows.map(({ d }) => d),
    );
  if (op === 'agents')
    return {
      agents: rows.map(({ namespace, id, d }) => entry(w, cat, namespace, id, d)),
      versions: rows
        .filter(({ d }) => !['module', 'interface'].includes(identified(w, cat, d).type))
        .map(({ namespace, id, d }) => version(namespace, id, d)),
      conditions: [],
    };
  for (const prefix of prefixes)
    if (!rows.some((row) => covers([prefix], row.id)))
      throw new Refusal('No agents under ' + prefix + '.', 404);
  const calls = Object.values(w.calls);
  const lines = rows.map(({ namespace, id, d }): LsLine => {
    const p = identified(w, cat, d);
    const detached = p.type === 'module' || p.type === 'interface';
    const incoming = calls.filter((r) => r.call.namespace === namespace && r.call.agentId === id);
    const active = incoming.filter((r) => r.call.status === 'running');
    return {
      namespace,
      agentId: id,
      type: p.type,
      status: detached ? 'Installed' : p.type === 'worker' && !active.length ? 'Finished' : 'Ready',
      copies: detached ? 0 : 1,
      ready: detached ? '0/0' : '1/1',
      restarts: d.restarts,
      traces: d.traces,
      ...(id === agent ? { functions: p.functions.map((name) => ({ name })) } : {}),
      ...demoUsage(incoming, w, cat),
      ...(incoming.length ? { totalsSince: incoming[0]?.call.at ?? w.since } : {}),
      incomingTotal: incoming.length,
      incomingActive: active.length,
      outgoingTotal: incoming.reduce((n, r) => n + r.children.length, 0),
      outgoingActive: active.reduce(
        (n, r) => n + r.children.filter((k) => w.calls[k]?.call.status === 'running').length,
        0,
      ),
    };
  });
  // Count providers before filtering, even if only their interface is visible.
  const related = (line: LsLine) =>
    lines.filter((other, i) => {
      const row = rows[i];
      if (!row || other.namespace !== line.namespace) return false;
      const pkg = identified(w, cat, row.d);
      if (line.type === 'interface') return pkg.implements.some((face) => face.id === line.agentId);
      return line.type === 'module' && pkg.uses.includes(line.agentId);
    });
  for (const line of lines)
    if (line.type === 'interface') {
      const providers = related(line);
      for (const key of [
        'incomingTotal',
        'incomingActive',
        'outgoingTotal',
        'outgoingActive',
      ] as const)
        line[key] = providers.reduce((sum, row) => sum + (row[key] ?? 0), 0);
    }
  const focus = agent ? lines.find((line) => line.agentId === agent) : undefined;
  if (agent && !focus) throw new Refusal('No agent called ' + agent + '.', 404);
  const agents = focus
    ? [focus, ...related(focus)]
    : prefixes.length
      ? lines.filter((line) => covers(prefixes, line.agentId))
      : lines;
  const sampledAt = iso();
  return {
    agents,
    metrics: false,
    notices: [],
    sampledAt,
    usageSince:
      agents.flatMap((line) => (line.totalsSince ? [line.totalsSince] : [])).sort()[0] ?? sampledAt,
    callsComplete: true,
  };
}
function settings(w: Workspace, ns: string, q: URLSearchParams) {
  if (q.has('allNamespaces'))
    return {
      configuration: Object.fromEntries(Object.entries(w.spaces).map(([id, s]) => [id, s.config])),
    };
  const s = spaceOf(w, ns),
    place = q.get('place');
  return { configuration: place ? (s.config[place] ?? {}) : s.config };
}
async function callAgent(
  store: Store,
  cat: Catalog,
  ns: string,
  agent: string,
  fn: string,
  body: Fields,
  request: Request,
  url: URL,
  stream: boolean,
) {
  const r = await store.update((w) => {
    const d = spaceOf(w, ns).agents[agent];
    if (!d || !Object.hasOwn(spaceOf(w, ns).agents, agent))
      throw new Refusal('Deploy ' + agent + ' first.', 404);
    const p = identified(w, cat, d);
    if (body['contractHash'] && body['contractHash'] !== p.contractHash)
      throw new Refusal('The contract has changed. Reopen the form.', 409);
    const args = argumentsOf(p, fn, argsWithFiles(body['args']));
    if (
      d.origin === 'solutions/shared/inbox' &&
      fn === 'receiveDocument' &&
      typeof args[0] === 'string'
    )
      args[0] = bytes(args[0]);
    return begin(w, cat, ns, agent, fn, args);
  });
  if (stream) return streamResult(store, request.signal, r, url.searchParams);
  return new Promise((ok, no) => {
    const read = (w: Workspace) => {
      const result = w.calls[r.call.callId];
      if (result?.call.status === 'running') return;
      off();
      offFailure();
      if (result && !result.error) ok({ callId: r.call.callId, result: result.result });
      else no(new Refusal(result?.error ?? 'Call is gone.'));
    };
    const off = store.watch(read);
    const offFailure = store.onFailure((error) => {
      off();
      offFailure();
      no(error);
    });
    read(store.snapshot);
  });
}

async function handle(request: Request, url: URL, cat: Catalog, store: Store): Promise<unknown> {
  if (url.origin !== 'http://127.0.0.1:7434') return catalogAnswer(cat, url);
  const { name: op, values } = requestOperation(cat, url, request.method);
  const q = url.searchParams;
  const body = request.body && op !== 'packagePut' ? fields(await request.json()) : {};
  request.signal.throwIfAborted();
  const w = store.snapshot;
  const id = values['agentId'] ?? q.get('agent') ?? '';
  const ns = id.startsWith('cernanto/') ? 'cernanto' : (q.get('namespace') ?? 'default');
  const all = q.get('allNamespaces') === 'true';
  if (op.startsWith('git')) return git(store, cat, op, ns, q, body, request.signal);
  const name = values['name'] ?? textOf(body['name']);
  const callId = values['callId'] ?? '';
  const key = textOf(body['key']);
  const place = key.slice(0, key.lastIndexOf('/')),
    setting = key.slice(key.lastIndexOf('/') + 1);
  switch (op) {
    case 'healthz':
      return { ok: true };
    case 'hosts':
      return { hosts: [] };
    case 'upgrade':
    case 'drainHost':
      throw new Refusal('This is a single-machine demo.');
    case 'namespaces':
      return {
        namespaces: Object.entries(w.spaces).map(([name, s]) => ({
          name,
          fixed: ['default', 'cernanto'].includes(name),
          agents: Object.keys(s.agents).length,
        })),
      };
    case 'namespaceCreate':
      return store.update((state) => {
        checkName(name);
        if (!NAMESPACE_PATTERN.test(name) || Object.hasOwn(Object.prototype, name))
          throw new Refusal('Invalid namespace');
        const created = !Object.hasOwn(state.spaces, name);
        if (created) state.spaces[name] = empty();
        return { name, created };
      });
    case 'namespaceDelete':
      return store.update((state) => {
        const s = spaceOf(state, name);
        if (['default', 'cernanto'].includes(name) || Object.keys(s.agents).length)
          throw new Refusal('This namespace cannot be deleted.');
        Reflect.deleteProperty(state.spaces, name);
        return { name, removed: true };
      });
    case 'ls': {
      const prefixes = q.has('prefix') ? demoSelection(q).prefixes : [];
      if (all && id) throw new Refusal('Choose one namespace for an agent.');
      return listing(w, cat, all ? '*' : ns, q.get('agent'), op, prefixes);
    }
    case 'agents':
    case 'history':
      return listing(w, cat, all ? '*' : ns, q.get('agent'), op);
    case 'agentMap':
      return demoMap(w, cat, q.get('namespace') ?? 'default', q);
    case 'agentContract':
    case 'describe': {
      const d = spaceOf(w, ns).agents[id];
      if (!d?.origin) throw new Refusal('No agent called ' + id + '. Deploy it first.', 404);
      const p = identified(w, cat, d);
      const identity = {
        namespace: ns,
        agentId: id,
        type: p.loop ? 'loop' : p.type,
        description: p.description,
      };
      if (op === 'describe') return { agent: { ...identity, digest: d.digest } };
      return {
        ...identity,
        functions: p.functions,
        contract: decode(
          await packageFile(packageById(cat, d.origin), 'contract.d.ts', w.variants[d.digest]),
        ),
      };
    }
    case 'agentStart':
    case 'agentCrash':
    case 'agentDelete':
    case 'agentTraces':
      return store.update((state) => {
        const s = spaceOf(state, ns),
          d = s.agents[id];
        if (!d?.origin) throw new Refusal('No agent called ' + id, 404);
        const result = { agentId: id, namespace: ns };
        if (op === 'agentTraces') {
          const v = body['traces'];
          if (v !== 'on' && v !== 'off' && v !== 'debug')
            throw new Refusal('Invalid trace setting.');
          const changed = d.traces !== v;
          d.traces = v;
          return { ...result, traces: v, changed, starts: [] };
        }
        if (ns === 'cernanto') unsupported('changing the platform');
        if (op === 'agentCrash') {
          d.incarnation++;
          d.restarts++;
          for (const run of Object.values(state.calls))
            if (
              run.call.agentId === id &&
              run.call.namespace === ns &&
              run.call.status === 'running'
            ) {
              run.incarnation = d.incarnation;
              run.records.push({
                kind: 'log',
                message: 'Recovering the same call from the journal.',
                level: 'info',
                agentId: id,
                callId: run.call.callId,
                at: iso(),
                seq: 90000 + d.restarts,
              });
            }
          return { ...result, copy: 1, elapsedMs: 1, version: d.version };
        }
        if (op === 'agentDelete') {
          if (q.has('life') && q.get('life') !== d.life)
            throw new Refusal('The deployment has changed. Refresh before removing it.', 409);
          const consumers = Object.entries(s.agents)
            .filter(([, a]) => {
              const p = identified(state, cat, a);
              return p.uses.includes(id) || p.implements.some((x) => x.id === id);
            })
            .map(([k]) => k);
          if (consumers.length && q.get('force') !== 'true')
            throw new Refusal('Other agents depend on ' + id, 409, consumers);
          stopAgent(state, ns, id);
          Reflect.deleteProperty(s.agents, id);
          for (const [key, r] of Object.entries(state.calls))
            if (r.call.agentId === id && r.call.namespace === ns)
              Reflect.deleteProperty(state.calls, key);
          return { ...result, removed: id, consumers };
        }
        const kind = identified(state, cat, d).type;
        if (!['worker', 'service', 'job'].includes(kind))
          throw new Refusal('Only a worker, service or job can be restarted.');
        stopAgent(state, ns, id);
        install(state, cat, ns, id, d.origin, d.registry, state.variants[d.digest]);
        startClock(state, cat, ns, id);
        return Response.json(result, { status: 202 });
      });
    case 'notebooks':
    case 'notebook':
    case 'notebookWrite':
    case 'notebookRemove':
    case 'workspaceFiles':
    case 'workspaceFile':
    case 'workspaceFileWrite':
    case 'workspaceFileRemove':
      return documents(store, op, ns, q, body);
    case 'packageGet':
    case 'packageFile':
    case 'packagePut':
    case 'packageExists': {
      const digest = values['digest'] ?? '';
      const variant = w.variants[digest];
      const p = variant
        ? cat.packages[variant.origin]
        : Object.values(cat.packages).find((x) => x.digest === digest);
      if (op === 'packageExists') return { exists: !!p };
      if (op === 'packagePut') {
        if (variant || !p || p.platform) unsupported('uploading executable packages');
        if (Number(request.headers.get('content-length')) > p.size)
          throw new Refusal('Unexpected package size.', 413);
        const input = new Uint8Array(await request.arrayBuffer());
        if (input.length !== p.size) throw new Refusal('Unexpected package size.');
        const expected = await archive(p);
        if (!expected.every((b, i) => b === input[i]))
          throw new Refusal('This package does not match its digest.');
        return { stored: digest };
      }
      if (!p) throw new Refusal('Missing package', 404);
      if (op === 'packageFile')
        return new Response(await packageFile(p, q.get('name') ?? '', variant), {
          headers: { 'content-type': 'text/plain;charset=UTF-8' },
        });
      if (variant || p.platform)
        unsupported('exporting this demo agent as a verified package. Export its source');
      return new Response(await archive(p), {
        headers: { 'content-type': 'application/octet-stream' },
      });
    }
    case 'land': {
      const target = body['targets'];
      const names = Array.isArray(target) ? target.map(String) : [String(body['target'])];
      return store.update((state) => land(state, cat, ns, names, body['noDeps'] !== true));
    }
    case 'compile':
    case 'deploy': {
      const submitted = body as unknown as CompileRequest;
      const id = submitted.compileId;
      if (
        !id ||
        Object.hasOwn(Object.prototype, id) ||
        !Array.isArray(submitted.targets) ||
        ns === 'cernanto'
      )
        throw new Refusal('Invalid compile request.');
      const variants = await prepare(cat, submitted);
      request.signal.throwIfAborted();
      const active = await store.update((state) => {
        if (Object.hasOwn(state.compiles, id)) throw new Refusal('Compile already started.', 409);
        const b = progress(id);
        for (const v of variants)
          b.steps.push({
            ...step(b, 'agent', 'Reading the example'),
            subject: v.id,
            state: 'begin',
          });
        const agents = spaceOf(state, ns).agents;
        const versions = Object.fromEntries(
          variants.map((v) => [v.id, agents[v.id]?.version ?? 0]),
        );
        state.jobs[id] = {
          namespace: ns,
          deploy: op === 'deploy',
          variants,
          started: Date.now(),
          phase: 0,
          versions,
        };
        state.compiles[id] = b;
        return b;
      });
      return Response.json({ callId: active.callId }, { status: 202 });
    }
    case 'compileProgress': {
      const compile = w.compiles[values['compileId'] ?? ''];
      if (!compile) throw new Refusal('No such compile.', 404);
      return compile;
    }
    case 'callAgent':
    case 'callAgentStream':
      return callAgent(
        store,
        cat,
        ns,
        id,
        values['function'] ?? '',
        body,
        request,
        url,
        op === 'callAgentStream',
      );
    case 'cancel':
      return store.update((state) => {
        let ok = state.calls[callId]?.call.status === 'running';
        cancel(state, callId);
        for (const b of Object.values(state.compiles))
          if (b.callId === callId && b.status === 'running') {
            ok = true;
            b.status = 'failed';
            b.error = { kind: 'terminal', message: 'Canceled' };
            Reflect.deleteProperty(state.jobs, b.compileId);
          }
        return { ok };
      });
    case 'calls':
      return {
        calls: recent(w, all ? '*' : ns, id)
          .slice(0, Number(q.get('limit') ?? 100))
          .map(summary),
      };
    case 'call': {
      const r = recordedCall(w, callId);
      const start = Number(q.get('after') ?? 0),
        records = r.records.slice(start, start + 500);
      return {
        call: summary(r),
        records,
        children: r.children.flatMap((k) => {
          const child = w.calls[k];
          return child ? [summary(child)] : [];
        }),
        ...(q.get('view') === 'live' ? { lines: records.map(lines) } : {}),
        ...(start + records.length < r.records.length ? { next: start + records.length } : {}),
      };
    }
    case 'callStream':
      return historyStream(store, callId, q, request.signal);
    case 'callsStream':
    case 'namespaceCallsStream':
      return subscribe(store, request.signal, ns, id || undefined, q);
    case 'icon': {
      const name = q.get('entry') ?? textOf(body['entry']);
      const file = picture(cat, name);
      if (!file) throw new Refusal('no picture for ' + JSON.stringify(name), 404);
      return asset(file);
    }
    case 'configList':
      return settings(w, ns, q);
    case 'configGet':
      return { value: spaceOf(w, ns).config[place]?.[setting] ?? null };
    case 'configSet':
      return store.update((state) => {
        if (
          ns === 'cernanto' ||
          place.startsWith('cernanto/') ||
          /token|key|password|secret/i.test(setting)
        )
          unsupported('live credentials or platform settings');
        checkName(place);
        checkName(setting);
        const config = spaceOf(state, ns).config;
        const data = { ...config[place] };
        const value = body['value'];
        if (setting === 'default' && typeof value === 'string') {
          const provider = spaceOf(state, ns).agents[checkName(value)];
          if (!provider || !identified(state, cat, provider).implements.some((i) => i.id === place))
            throw new Refusal('Select an installed implementation of ' + place + '.');
        }
        if (value == null) Reflect.deleteProperty(data, setting);
        else data[setting] = value;
        config[place] = data;
        return { present: value != null };
      });
    case 'authList':
      return { accounts: [], asks: [] };
    case 'tokenList':
      return { tokens: [] };
    case 'assistantView':
      return { assistant: null };
    case 'assistantModels':
      return { models: [], efforts: [] };
    case 'assistantCommands':
      return { commands: [] };
    case 'assistantAsk':
    case 'assistantCheck':
    case 'assistantSet':
    case 'assistantFill':
    case 'assistantChanges':
    case 'assistantStop':
    case 'decisionCheck':
      unsupported('a live model connection');
    case 'authLogin':
    case 'authLogout':
    case 'tokenCreate':
    case 'tokenRevoke':
    case 'oauthCallback':
      unsupported('real credentials');
    case 'importFile':
    case 'remoteFile':
      unsupported('remote files');
    case 'installDefaults':
      return store.update((state) => {
        if (ns === 'cernanto') unsupported('changing platform providers');
        const s = spaceOf(state, ns);
        const result = { added: 0, kept: 0 };
        for (const [contract, id] of Object.entries(fields(body['defaultImplementors']))) {
          const provider = typeof id === 'string' ? s.agents[checkName(id)] : undefined;
          if (
            !provider ||
            !identified(state, cat, provider).implements.some((i) => i.id === contract)
          )
            throw new Refusal('Select an installed implementation of ' + contract + '.');
          if (s.config[contract]?.['default'] !== undefined) {
            result.kept++;
            continue;
          }
          s.config[contract] = { ...s.config[contract], default: id };
          result.added++;
        }
        return result;
      });
    default:
      throw new Refusal('Unknown operation: ' + op, 404);
  }
}

export const dispatch: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  try {
    request.signal.throwIfAborted();
    const { catalog, store } = await (connection ??= start().catch((e: unknown) => {
      connection = undefined;
      throw e;
    }));
    const value = await handle(request, new URL(request.url), catalog, store);
    if (value instanceof Response) return value;
    return new Response(serial(value), { headers: { 'content-type': 'application/json' } });
  } catch (e) {
    if (request.signal.aborted) throw e;
    const refusal = e instanceof Refusal ? e : new Refusal(words(e), 500);
    return Response.json(
      { error: { kind: 'terminal', message: refusal.message }, consumers: refusal.consumers },
      { status: refusal.status },
    );
  }
};
