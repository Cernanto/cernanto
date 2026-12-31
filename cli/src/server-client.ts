// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import {
  CernantoError,
  selectionParameters,
  PLATFORM_NAMESPACE,
  wholeIdOf,
} from '@cernanto/package-format';

import type { AgentSelection } from '@cernanto/package-format';
import {
  accepted,
  currentPlane,
  gatewayBase,
  gatewayClients,
  kindOfRefusal,
  planeFetch,
  statusOf,
  unread,
  unwrap,
} from './gateway-client.js';
import type { GatewayClients, Plane } from './gateway-client.js';
import * as gateway from './gateway/sdk.gen.js';
import { commandNamespace, namespaceQuery } from './namespace.js';
import { localZone } from './output.js';
import type {
  AgentCallStreamEvent,
  AgentCrashResult,
  AgentDeleteResult,
  AgentEntry,
  AgentContract,
  AgentMapResult,
  DescribeResult,
  AgentsResult,
  AgentStartResult,
  AgentTracesResult,
  AssistantCheckBody,
  InstallDefaultsResult,
  CancelResponse,
  CompileRequest,
  HistoryEntry,
  LandResult,
  DrainHostResult,
  HostsResult,
  UpgradeResult,
  CompileProgressResponse,
  CallStarted,
  CallStreamEvent,
  CallSummary,
  LiveRecord,
  TraceRecord,
  TokenCreated,
  TokenRevokeResult,
  TokensResult,
  LsResult,
  AuthListResult,
  NamespaceLine,
  Notebook,
  NotebookListed,
  ImportedFile,
  FileImportRequest,
  WorkspaceFile,
  NotebookSaved,
  NotebookWriteBody,
  VersionSummary,
} from './gateway/types.gen.js';

/** How long a landing request and a package's put wait for the plane's
 * answer before they are made again by the landing: a request the
 * plane holds past that (a call it never answers) is not waited out. */
const LANDING_REQUEST_MS = 60_000;
const PACKAGE_REQUEST_MS = 120_000;

// The plane's client: one API, spoken through the functions generated
// from its OpenAPI document (src/gateway). One method per operation, named
// as the operation is, so a verb module, this file and the document
// read as one. Every shape here is the document's, and what the cli
// offers is what the API serves.

const enc = encodeURIComponent;

/** The enclosing call of a record, including nested linked functions. */
export function callRoot(id: string): string {
  return id.split('~', 1)[0] ?? id;
}

/**
 * The key a follow shows each record once by: the request, the attempt,
 * the sequence and the kind, and for a function's end the run as well,
 * so a request that ran again and ended again shows each end in its
 * turn.
 *
 * @param record - A record a stream or a read of the plane told.
 * @returns The key two tellings of one record share.
 * @example
 * if (!shown.has(recordKeyOf(record))) shown.add(recordKeyOf(record));
 */
export function recordKeyOf(record: TraceRecord): string {
  return JSON.stringify([
    record.callId,
    record.attemptId ?? '',
    record.seq,
    record.kind,
    record.kind === 'function' ? (record.run ?? '') : '',
  ]);
}

/** A run's id as two numbers, its grant and its count: runs order by
 * them, and a record without a run comes before every run. */
function runOrder(run: string | undefined): [number, number] {
  if (run === undefined) return [-1, -1];
  const [grant = '0', count = '0'] = run.split('.');
  return [Number(grant), Number(count)];
}

/**
 * The order a request's records are shown in: run by run in the order of
 * runs (each run's grant, then its count), and inside one run by the
 * place the sink gave each record. A record's moment is shown beside it;
 * two runs' hosts keep different clocks, and a clock can step back
 * inside a run, so the runs and the places give the order.
 *
 * @param records - One request's records, as the plane answered them.
 * @returns The records' indexes, in the order they are told.
 * @example
 * for (const index of recordsAsTheyHappened(answer.records)) show(answer.records[index]);
 */
export function recordsAsTheyHappened(records: TraceRecord[]): number[] {
  return records
    .map((record, index) => ({ record, index, run: runOrder(record.run) }))
    .sort(
      (left, right) =>
        left.run[0] - right.run[0] ||
        left.run[1] - right.run[1] ||
        (left.record.place ?? left.index) - (right.record.place ?? right.index) ||
        left.index - right.index,
    )
    .map((placed) => placed.index);
}

/** What a call names beside its arguments. */
export interface CallBeside {
  /** For a module's function: the agent to run it inside. */
  in?: string;
  /** The contract the arguments were read against, the sha256 hex of
   * its text: the plane refuses the call when the agent was deployed
   * again since under a contract this one does not fit. */
  contractHash?: string;
}

/** What a caller hears beside a call's answer. */
export interface CallHeard {
  /** Hears the module's standalone agent when this call started the
   * module by itself: the plane says so, and nothing is guessed. */
  onStarted?: (standaloneId: string) => void;
}

interface StreamEvents extends CallHeard {
  signal?: AbortSignal;
  onAccepted?: (callId: string) => void;
  onRecord?: (record: TraceRecord, lines?: string[]) => void;
}

/** The fields of a call's body that stand beside its arguments, each
 * present where the call names it. */
function besideArgs(call: CallBeside): CallBeside {
  return {
    ...(call.in === undefined ? {} : { in: call.in }),
    ...(call.contractHash === undefined ? {} : { contractHash: call.contractHash }),
  };
}

/** The words a stream's refusal carries: the plane's own when it
 * answered its error envelope, the status otherwise. */
async function streamRefusal(response: Response, what: string): Promise<string> {
  const text = await response.text().catch(() => '');
  try {
    const parsed = JSON.parse(text) as { error?: { message?: string } };
    if (typeof parsed.error?.message === 'string') return parsed.error.message;
  } catch {
    // Not the plane's JSON: the status is the word.
  }
  return `${what} answered ${String(response.status)}`;
}

/** The zone a view read carries so the plane renders its clocks for
 * this reader: this machine's, unless utc was asked. */
function zoneQuery(options: { utc?: boolean }): { zone?: string } {
  if (options.utc === true) return {};
  const zone = localZone();
  return zone === undefined ? {} : { zone };
}

/** Which namespaces a listing answers for: this run's own, or every
 * namespace of the plane at once. */
export interface ListingOf {
  all?: boolean;
}

export class ServerClient {
  private readonly gateways: GatewayClients;
  /** The namespace this client's requests act in. */
  readonly namespace: string;
  /** Whether this client's reading of the plane's agents holds the
   * platform's beside its namespace's own. */
  private readonly withPlatform: boolean;

  constructor(
    plane: Plane = currentPlane(),
    namespace: string = commandNamespace(),
    options: { withPlatform?: boolean } = {},
  ) {
    this.gateways = gatewayClients(plane);
    this.namespace = namespace;
    this.withPlatform = options.withPlatform === true;
  }

  /**
   * THE PLANE A DEPLOY READS: the agents its ids may name, the run's
   * namespace's own and the platform's, a platform agent's id being the
   * platform's from every namespace. It is the plane the compiler itself
   * reads for the same compile, so a target, a use or a pin that names a
   * platform agent is found where it stands; every other command reads
   * its own namespace alone.
   * @param plane - The plane.
   * @param namespace - The namespace the deploy acts in.
   * @returns The client.
   * @example const client = ServerClient.ofDeploy();
   */
  static ofDeploy(
    plane: Plane = currentPlane(),
    namespace: string = commandNamespace(),
  ): ServerClient {
    return new ServerClient(plane, namespace, { withPlatform: true });
  }

  private get plane(): Plane {
    return this.gateways.plane;
  }

  /** The namespace a request carries: none in `default`, where a
   * request reads as it always did. */
  private get named(): { namespace?: string } {
    return namespaceQuery(this.namespace);
  }

  /** The namespace of a listing: this client's own, or the word that
   * asks for every namespace at once. */
  private listed(of: ListingOf): { namespace?: string; allNamespaces?: 'true' } {
    return of.all === true ? { allNamespaces: 'true' } : this.named;
  }

  /** The query a path carries after it, as the fetch is handed it: the
   * namespace beside what the request names. */
  private suffixOf(query: URLSearchParams = new URLSearchParams()): string {
    const namespace = this.named.namespace;
    if (namespace !== undefined) query.set('namespace', namespace);
    return query.size === 0 ? '' : `?${query.toString()}`;
  }

  /** Every agent of a namespace, with the
   * figures the plane samples; focused on one agent, its functions
   * and outstanding runs. */
  async ls(agent?: string, of: ListingOf & { prefixes?: string[] } = {}): Promise<LsResult> {
    return unwrap(
      await gateway.ls({
        client: this.gateways.client,
        query: {
          ...selectionParameters({
            ...(agent === undefined ? {} : { agent }),
            prefixes: of.prefixes ?? [],
          }),
          ...this.listed(of),
        },
      }),
      '/v1/ls',
    );
  }
  /** The agents' entries as shipped, their versions and the plane's
   * conditions. */
  async agents(of: ListingOf = {}): Promise<AgentsResult> {
    const own = unwrap(
      await gateway.agents({ client: this.gateways.client, query: this.listed(of) }),
      '/v1/agents',
    );
    if (!this.withPlatform || of.all === true || this.namespace === PLATFORM_NAMESPACE) return own;
    // The platform's agents beside the namespace's own: a platform
    // agent's id never names an agent of a namespace, so the two never meet.
    const platform = unwrap(
      await gateway.agents({
        client: this.gateways.client,
        query: { namespace: PLATFORM_NAMESPACE },
      }),
      '/v1/agents',
    );
    return {
      ...own,
      agents: [...own.agents, ...platform.agents],
      versions: [...own.versions, ...platform.versions],
    };
  }

  /** The entries alone. */
  async entries(of: ListingOf = {}): Promise<AgentEntry[]> {
    return (await this.agents(of)).agents;
  }

  /** The agents' accounts and the asks they are parked on; one
   * agent's alone when named. */
  async auth(agent?: string, of: ListingOf = {}): Promise<AuthListResult> {
    return unwrap(
      await gateway.authList({
        client: this.gateways.client,
        query: { ...(agent === undefined ? {} : { agent }), ...this.listed(of) },
      }),
      '/v1/auth/accounts',
    );
  }

  /** Forgets one account of an agent, whole. */
  async authLogout(agent: string, name: string): Promise<void> {
    unwrap(
      await gateway.authLogout({
        client: this.gateways.client,
        query: { agent, name, ...this.named },
      }),
      '/v1/auth/accounts',
    );
  }

  /** The plane's namespaces, each with the count of its agents. */
  async namespaces(): Promise<NamespaceLine[]> {
    return unwrap(await gateway.namespaces({ client: this.gateways.client }), '/v1/namespaces')
      .namespaces;
  }

  /** Makes a namespace. */
  async namespaceCreate(name: string): Promise<void> {
    unwrap(
      await gateway.namespaceCreate({ client: this.gateways.client, body: { name } }),
      '/v1/namespaces',
    );
  }

  /** Removes a namespace that holds nothing; the plane refuses one
   * under which an agent still stands or is still ending. */
  async namespaceDelete(name: string): Promise<void> {
    unwrap(
      await gateway.namespaceDelete({ client: this.gateways.client, path: { name } }),
      `/v1/namespaces/${enc(name)}`,
    );
  }

  /** The agents parked on an ask, by their whole ids, for a status
   * column. */
  async waitingAgents(of: ListingOf = {}): Promise<string[]> {
    return [
      ...new Set(
        (await this.auth(undefined, of)).asks.map((ask) =>
          wholeIdOf({ namespace: ask.namespace, agentId: ask.agent }),
        ),
      ),
    ];
  }

  /** The versions alone; polled, this watches old versions
   * retire and new ones activate. */
  async versions(of: ListingOf = {}): Promise<VersionSummary[]> {
    return (await this.agents(of)).versions;
  }

  async agentMap(selection: AgentSelection): Promise<AgentMapResult> {
    return unwrap(
      await gateway.agentMap({
        client: this.gateways.client,
        query: { ...this.named, ...selectionParameters(selection) },
      }),
      '/v1/map',
    );
  }

  async agentContract(agentId: string): Promise<AgentContract> {
    return unwrap(
      await gateway.agentContract({
        client: this.gateways.client,
        path: { agentId },
        query: this.named,
      }),
      `/v1/agents/${enc(agentId)}/contract`,
    );
  }

  /** Only the identity and package reference are needed to read an agent's files. */
  async describe(agentId: string): Promise<DescribeResult> {
    return unwrap(
      await gateway.describe({
        client: this.gateways.client,
        path: { agentId },
        query: this.named,
      }),
      `/v1/agents/${enc(agentId)}`,
    );
  }

  /** Undeploys one agent; consumers block it unless forced. A delete
   * that names the life the agent was listed under removes it only
   * while it stands under that life: an agent deployed again since is
   * left as it is, and the plane refuses in words. */
  async agentDelete(agentId: string, force: boolean, life?: string): Promise<AgentDeleteResult> {
    return unwrap(
      await gateway.agentDelete({
        client: this.gateways.client,
        path: { agentId },
        query: {
          ...(force ? { force: 'true' as const } : {}),
          ...(life === undefined ? {} : { life }),
          ...this.named,
        },
      }),
      `/v1/agents/${enc(agentId)}${force ? '?force=true' : ''}`,
    );
  }

  /** The gateway's three config operations, marked secret in its
   * document as the config agent's asks are: no record on the plane
   * keeps a path, a value or the listing. */
  async configGet(key: string): Promise<{ value?: unknown }> {
    const body = unwrap(
      await gateway.configGet({ client: this.gateways.client, body: { key }, query: this.named }),
      '/v1/config/get',
    );
    return { value: body.value };
  }

  async configSet(key: string, value: unknown): Promise<{ present: boolean }> {
    const body = unwrap(
      await gateway.configSet({
        client: this.gateways.client,
        body: { key, value },
        query: this.named,
      }),
      '/v1/config/set',
    );
    return { present: body.present };
  }

  async configList(place?: string, of: ListingOf = {}): Promise<{ configuration?: unknown }> {
    const body = unwrap(
      await gateway.configList({
        client: this.gateways.client,
        query: { ...(place === undefined ? {} : { place }), ...this.listed(of) },
      }),
      '/v1/config',
    );
    return { configuration: body.configuration };
  }

  /** Set the initial providers in the deploy's namespace, keeping existing choices. */
  async installDefaults(
    defaultImplementors: Record<string, string>,
  ): Promise<InstallDefaultsResult> {
    return unwrap(
      await gateway.installDefaults({
        client: this.gateways.longHaul,
        query: this.named,
        body: { defaultImplementors },
      }),
      '/v1/config/defaults',
    );
  }

  /** Check a coding assistant without changing the plane's choice. */
  async assistantCheck(
    body: AssistantCheckBody,
    events: StreamEvents,
  ): Promise<{ result: unknown; callId?: string }> {
    return this.streamAnswer('/v1/assistant/check', body, events);
  }

  /** Calls one exported function and answers its result. */
  async callAgent(
    agentId: string,
    fn: string,
    args: unknown,
    options: CallBeside & CallHeard = {},
  ): Promise<unknown> {
    const answer = await this.callAgentAnswer(agentId, fn, args, options);
    if (answer.started !== undefined) options.onStarted?.(answer.started);
    return answer.result;
  }

  /** Calls one exported function and answers the result with the
   * run's id (the handle of its trace). The call rides the long-haul
   * client: a function lawfully runs for as long as it works. */
  async callAgentAnswer(
    agentId: string,
    fn: string,
    args: unknown,
    options: CallBeside = {},
  ): Promise<{ result: unknown; callId?: string; started?: string }> {
    const body = unwrap(
      await gateway.callAgent({
        client: this.gateways.longHaul,
        path: { agentId, function: fn },
        body: { args, ...besideArgs(options) },
        query: this.named,
      }),
      `/v1/agents/${enc(agentId)}/call/${enc(fn)}`,
    );
    return {
      result: body.result,
      callId: body.callId,
      ...(body.started === undefined ? {} : { started: body.started }),
    };
  }

  /**
   * Calls one exported function and follows it as it runs, the one that
   * makes the call following it: the plane tells the call's id once a
   * copy took it, each record as the copy makes it (with the lines the
   * plane rendered it as, under `view: 'live'`), then the answer. The
   * call rides the long-haul client; a refusal before any copy took the
   * call fails in the plane's words and status, as `callAgent`'s does.
   */
  async callAgentStream(
    agentId: string,
    fn: string,
    args: unknown,
    options: {
      view?: 'live';
      details?: boolean;
      debug?: boolean;
      utc?: boolean;
    } & CallBeside &
      StreamEvents,
  ): Promise<{ result: unknown; callId?: string }> {
    const query = new URLSearchParams();
    if (options.view !== undefined) {
      query.set('view', options.view);
      if (options.details === true) query.set('details', 'true');
      if (options.debug === true) query.set('debug', 'true');
      const zone = zoneQuery(options).zone;
      if (zone !== undefined) query.set('zone', zone);
    }
    const path = `/v1/agents/${enc(agentId)}/call/${enc(fn)}/stream`;
    return this.streamAnswer(path, { args, ...besideArgs(options) }, options, this.suffixOf(query));
  }

  private async streamAnswer(
    path: string,
    json: unknown,
    options: StreamEvents,
    suffix = '',
  ): Promise<{ result: unknown; callId?: string }> {
    const response = await planeFetch(this.plane, `${gatewayBase(this.plane)}${path}${suffix}`, {
      longHaul: true,
      ...(options.signal === undefined ? {} : { signal: options.signal }),
      json,
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      let error: { kind?: string; message?: string } | undefined;
      try {
        error = (JSON.parse(text) as { error?: { kind?: string; message?: string } }).error;
      } catch {
        // Not the plane's JSON: the status is the word.
      }
      throw new CernantoError({
        // The plane's own word when it gave one; a front's answer in
        // its place is no refusal of the plane's.
        kind:
          error?.kind === 'retryable'
            ? 'retryable'
            : kindOfRefusal(error === undefined ? {} : { error }, response.status),
        message: error?.message ?? `the plane answered ${String(response.status)} for ${path}`,
      });
    }
    let callId: string | undefined;
    const frames = (response.body ?? []) as AsyncIterable<Uint8Array>;
    const decoder = new TextDecoder();
    let buffer = '';
    for await (const chunk of frames) {
      buffer += decoder.decode(chunk, { stream: true });
      for (;;) {
        const end = buffer.indexOf('\n\n');
        if (end < 0) break;
        const frame = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (!frame.startsWith('data: ')) continue;
        const event = JSON.parse(frame.slice(6)) as AgentCallStreamEvent;
        if (event.accepted !== undefined) {
          callId = event.accepted.callId;
          if (event.accepted.started !== undefined) options.onStarted?.(event.accepted.started);
          options.onAccepted?.(callId);
        } else if (event.record !== undefined) {
          options.onRecord?.(event.record, event.lines);
        } else if (event.error !== undefined) {
          throw new CernantoError({
            kind: event.error.kind ?? 'terminal',
            message: event.error.message,
            ...(event.error.details === undefined ? {} : { details: event.error.details }),
          });
        } else if (event.lines === undefined && event.traces === undefined) {
          // The answer: what the function answered, absent for a function
          // that answered nothing, which JSON drops as the plain call's
          // answer drops it. The word that the agent's traces are off
          // (`traces`) is no answer: the answer follows it.
          return { result: event.result, ...(callId === undefined ? {} : { callId }) };
        }
      }
    }
    throw new CernantoError({
      kind: 'retryable',
      message: `${path}: the stream ended before the call's answer`,
    });
  }

  /** Starts an agent's program again: a new version of the same code
   * runs it from the top, with an empty memory. */
  async agentStart(agentId: string): Promise<AgentStartResult> {
    return unwrap(
      await gateway.agentStart({
        client: this.gateways.client,
        path: { agentId },
        query: this.named,
      }),
      `/v1/agents/${enc(agentId)}/start`,
    );
  }

  /** Ends a running copy without warning and waits for its replacement. */
  async agentCrash(agentId: string): Promise<AgentCrashResult> {
    return unwrap(
      await gateway.agentCrash({
        client: this.gateways.client,
        path: { agentId },
        query: this.named,
      }),
      `/v1/agents/${enc(agentId)}/crash`,
    );
  }

  /** Sets what an agent's traces stand at: on, debug or off. */
  async agentTraces(agentId: string, traces: 'on' | 'debug' | 'off'): Promise<AgentTracesResult> {
    return unwrap(
      await gateway.agentTraces({
        client: this.gateways.client,
        path: { agentId },
        body: { traces },
        query: this.named,
      }),
      `/v1/agents/${enc(agentId)}/traces`,
    );
  }

  /** Which package ran when, newest first. */
  async history(agent?: string, of: ListingOf = {}): Promise<HistoryEntry[]> {
    return unwrap(
      await gateway.history_({
        client: this.gateways.client,
        query: { ...(agent === undefined ? {} : { agent }), ...this.listed(of) },
      }),
      '/v1/history',
    ).entries;
  }

  /** Recent calls, newest first. */
  async calls(
    filter: { agent?: string; limit?: number },
    of: ListingOf = {},
  ): Promise<CallSummary[]> {
    return unwrap(
      await gateway.calls({
        client: this.gateways.client,
        query: {
          ...(filter.agent === undefined ? {} : { agent: filter.agent }),
          ...(filter.limit === undefined ? {} : { limit: filter.limit }),
          ...this.listed(of),
        },
      }),
      '/v1/calls',
    ).calls;
  }

  /** One call whole: its records page by page (the gateway answers a page
   * from `after` and names `next` while records remain), the calls it
   * caused as calls, and under `view: 'live'` the lines the plane
   * rendered each record as (an agent's live stream's reading). Each
   * page is a bounded read. */
  async call(
    callId: string,
    options: {
      view?: 'live';
      details?: boolean;
      debug?: boolean;
      /** Clocks in utc rather than this machine's zone. */
      utc?: boolean;
      timeoutMs?: number;
    } = {},
  ): Promise<{
    call: CallSummary;
    records: TraceRecord[];
    children: CallSummary[];
    lines?: string[][];
  }> {
    const records: TraceRecord[] = [];
    const lines: string[][] = [];
    let after: number | undefined;
    for (;;) {
      const query = {
        ...(after === undefined ? {} : { after }),
        ...(options.view === undefined ? {} : { view: options.view }),
        ...(options.details === true ? { details: 'true' as const } : {}),
        ...(options.debug === true ? { debug: 'true' as const } : {}),
        ...(options.view === undefined ? {} : zoneQuery(options)),
      };
      const page = unwrap(
        await gateway.call({
          client:
            options.timeoutMs === undefined
              ? this.gateways.client
              : this.gateways.within(options.timeoutMs),
          path: { callId },
          ...(Object.keys(query).length === 0 ? {} : { query }),
        }),
        `/v1/calls/${enc(callId)}`,
      );
      records.push(...page.records);
      if (page.lines !== undefined) lines.push(...page.lines);
      if (page.next === undefined || page.records.length === 0) {
        return {
          call: page.call,
          records,
          children: page.children,
          ...(options.view === undefined ? {} : { lines }),
        };
      }
      after = page.next;
    }
  }

  /** One call as the gateway streams it, however large: the callback
   * sees each event in order (the call entered, each record with the
   * lines a view adds, the conversation's own lines, or the error that
   * ended the stream); `onEnd` hears the stream close, with the error
   * when it broke; the returned function stops the read. Server-sent
   * events over the API's own frames, read by hand as the agent
   * stream is. */
  callStream(
    callId: string,
    options: {
      tree?: boolean;
      view?: 'conversation' | 'live';
      details?: boolean;
      debug?: boolean;
      utc?: boolean;
      onOpen?: () => void;
      onEnd?: (error?: unknown) => void;
    },
    onEvent: (event: CallStreamEvent) => void,
  ): () => void {
    const controller = new AbortController();
    const query = new URLSearchParams();
    if (options.tree === true) query.set('tree', 'true');
    if (options.view !== undefined) {
      query.set('view', options.view);
      if (options.details === true) query.set('details', 'true');
      if (options.debug === true) query.set('debug', 'true');
      const zone = zoneQuery(options).zone;
      if (zone !== undefined) query.set('zone', zone);
    }
    const suffix = query.size === 0 ? '' : `?${query.toString()}`;
    void (async () => {
      const response = await planeFetch(
        this.plane,
        `${gatewayBase(this.plane)}/v1/calls/${enc(callId)}/stream${suffix}`,
        { signal: controller.signal, longHaul: true },
      );
      if (!response.ok) {
        let words = await streamRefusal(response, 'the call stream');
        if (response.status === 404 && !words.includes('is recorded')) {
          words = `the plane serves no call stream for "${callId}"; its gateway predates the call stream and needs a deploy`;
        }
        throw new CernantoError({ kind: 'terminal', message: words });
      }
      options.onOpen?.();
      const frames = (response.body ?? []) as AsyncIterable<Uint8Array>;
      const decoder = new TextDecoder();
      let buffer = '';
      for await (const chunk of frames) {
        buffer += decoder.decode(chunk, { stream: true });
        for (;;) {
          const end = buffer.indexOf('\n\n');
          if (end < 0) break;
          const frame = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          if (frame.startsWith('data: ')) onEvent(JSON.parse(frame.slice(6)) as CallStreamEvent);
        }
      }
    })().then(
      () => {
        if (!controller.signal.aborted) options.onEnd?.();
      },
      (error: unknown) => {
        if (!controller.signal.aborted) options.onEnd?.(error);
      },
    );
    return () => {
      controller.abort();
    };
  }

  /** A compile's narration and outcome off its document: the steps so
   * far, its answer or its failure once it ended; `take` on an ended
   * compile removes the document as it is answered. */
  async compileProgress(
    compileId: string,
    options: { take?: boolean; call?: string; attemptId?: string; timeoutMs?: number } = {},
  ): Promise<CompileProgressResponse> {
    return unwrap(
      await gateway.compileProgress({
        client:
          options.timeoutMs === undefined
            ? this.gateways.client
            : this.gateways.within(options.timeoutMs),
        path: { compileId },
        query: {
          ...(options.take === true ? { take: 'true' as const } : {}),
          ...(options.attemptId === undefined ? {} : { attemptId: options.attemptId }),
          ...(options.call === undefined ? {} : { call: options.call }),
        },
      }),
      `/v1/compiles/${enc(compileId)}/progress`,
    );
  }

  /** Ends a call. */
  async cancel(callId: string): Promise<CancelResponse> {
    const answer = unwrap(
      await gateway.cancel({ client: this.gateways.client, path: { callId } }),
      `/v1/calls/${enc(callId)}/cancel`,
    );
    if (!answer.ok)
      throw new CernantoError({
        kind: 'terminal',
        message: `Cancellation of ${callId} was not confirmed. The call may have ended or its copy may be unavailable.`,
      });
    return answer;
  }

  /** Names the release the plane's hosts upgrade to, one at a time. */
  async upgrade(release: string): Promise<UpgradeResult> {
    return unwrap(
      await gateway.upgrade({ client: this.gateways.client, body: { release } }),
      '/v1/upgrade',
    );
  }

  /** Tells one host to let its copies go for the others to take. */
  async drainHost(host: string): Promise<DrainHostResult> {
    return unwrap(
      await gateway.drainHost({ client: this.gateways.client, path: { host } }),
      `/v1/hosts/${enc(host)}/drain`,
    );
  }

  /** The plane's hosts, one per heartbeat that stands. */
  async hosts(): Promise<HostsResult> {
    return unwrap(await gateway.hosts({ client: this.gateways.client }), '/v1/hosts');
  }

  /** Lands packages the plane holds among the plane's agents, with what
   * they need: one target, or several as one landing. */
  async land(body: {
    target?: string;
    targets?: string[];
    noDeps?: boolean;
    installed?: boolean;
  }): Promise<LandResult> {
    return unwrap(
      await gateway.land({
        client: this.gateways.client,
        body,
        query: this.named,
        signal: AbortSignal.timeout(LANDING_REQUEST_MS),
      }),
      '/v1/land',
    );
  }

  /** Compiles the targets: the compile runs behind the API as a run of
   * its own and stops at the packages; the answer is the run to
   * follow. */
  async compile(request: CompileRequest): Promise<CallStarted> {
    return unwrap(
      await gateway.compile({ client: this.gateways.client, body: request, query: this.named }),
      '/v1/compile',
    );
  }

  /** The whole road: the plane compiles, verifies when asked and ships
   * the entries inside itself; the answer is the run to follow. */
  async deploy(request: CompileRequest): Promise<CallStarted> {
    return unwrap(
      await gateway.deploy({ client: this.gateways.client, body: request, query: this.named }),
      '/v1/deploy',
    );
  }

  /** The package whole, its slices joined and verified by its digest. */
  async packageGet(digest: string): Promise<Buffer> {
    const result = await gateway.packageGet({
      client: this.gateways.client,
      path: { digest },
      parseAs: 'arrayBuffer',
    });
    const lost = unread(result, `/v1/packages/${enc(digest)}`);
    if (lost !== undefined) throw lost;
    if (!accepted(result)) {
      throw new CernantoError({
        kind: 'terminal',
        message: `no package "${digest}" on this plane (${statusOf(result)})`,
      });
    }
    return Buffer.from(result.data as unknown as ArrayBuffer);
  }

  /** Stores a package's bytes on the plane, idempotent. */
  async packagePut(digest: string, bytes: Buffer): Promise<void> {
    const result = await gateway.packagePut({
      client: this.gateways.client,
      signal: AbortSignal.timeout(PACKAGE_REQUEST_MS),
      path: { digest },
      body: new Blob([new Uint8Array(bytes)]),
    });
    const lost = unread(result, `/v1/packages/${enc(digest)}`);
    if (lost !== undefined) throw lost;
    if (!accepted(result)) {
      throw new CernantoError({
        kind: 'terminal',
        message: `the package put answered ${statusOf(result)}`,
      });
    }
  }

  /** Whether the plane holds a package of the digest. */
  async packageExists(digest: string): Promise<boolean> {
    return unwrap(
      await gateway.packageExists({ client: this.gateways.client, path: { digest } }),
      `/v1/packages/${enc(digest)}/exists`,
    ).exists;
  }

  /** Prepare a single public URL on the platform. A package is staged for a separate landing. */
  async importFile(url: string, target: FileImportRequest['target']): Promise<ImportedFile> {
    return unwrap(
      await gateway.importFile({ client: this.gateways.client, body: { url, target } }),
      '/v1/files/import',
    );
  }

  /** The notebooks of this client's namespace: its own, and in
   * `default` the release's before them. */
  async notebooks(): Promise<NotebookListed[]> {
    return unwrap(
      await gateway.notebooks({ client: this.gateways.client, query: { ...this.named } }),
      '/v1/notebooks',
    );
  }

  /** One notebook of this client's namespace whole, at the revision
   * the plane holds it at. */
  async notebook(origin: 'release' | 'namespace', name: string): Promise<Notebook> {
    return unwrap(
      await gateway.notebook({
        client: this.gateways.client,
        query: { origin, name, ...this.named },
      }),
      '/v1/notebook',
    );
  }

  /** List independent files when removing a namespace. */
  async workspaceFiles(): Promise<WorkspaceFile[]> {
    return unwrap(
      await gateway.workspaceFiles({ client: this.gateways.client, query: { ...this.named } }),
      '/v1/workspace/files',
    );
  }

  /** Remove one path at its expected hash. */
  async workspaceFileRemove(path: string, expected: string): Promise<unknown> {
    return unwrap(
      await gateway.workspaceFileRemove({
        client: this.gateways.client,
        query: { ...this.named },
        body: { path, expected },
      }),
      '/v1/workspace/file/remove',
    );
  }

  /** Saves a notebook as this client's namespace's own: over none, or
   * over the revision named. */
  async notebookWrite(body: NotebookWriteBody): Promise<NotebookSaved> {
    return unwrap(
      await gateway.notebookWrite({
        client: this.gateways.client,
        body,
        query: { ...this.named },
      }),
      '/v1/notebook/write',
    );
  }

  /** Removes a notebook of this client's namespace's own, at the
   * revision its remover read. */
  async notebookRemove(name: string, expected: string): Promise<NotebookSaved> {
    return unwrap(
      await gateway.notebookRemove({
        client: this.gateways.client,
        body: { name, expected },
        query: { ...this.named },
      }),
      '/v1/notebook/remove',
    );
  }

  /** Mints a named operator token; the plaintext comes back once. */
  async tokenCreate(name: string): Promise<TokenCreated> {
    return unwrap(
      await gateway.tokenCreate({ client: this.gateways.client, body: { name } }),
      '/v1/tokens',
    );
  }

  async tokenList(): Promise<TokensResult> {
    return unwrap(await gateway.tokenList({ client: this.gateways.client }), '/v1/tokens');
  }

  async tokenRevoke(name: string): Promise<TokenRevokeResult> {
    return unwrap(
      await gateway.tokenRevoke({ client: this.gateways.client, path: { name } }),
      `/v1/tokens/${enc(name)}`,
    );
  }

  /** Follows an agent's runs live; the callback sees each record and,
   * under `view: 'live'`, the lines the plane rendered it as (the
   * trace view's reading of one record of a live stream, the open
   * requests remembered for the stream's life); `onOpen` hears the
   * stream connect, `onEnd` hears it close (with the error when it
   * broke), and the returned function stops the watch. The stream is
   * the one operation read by hand: server-sent events over the API's
   * own frames, a socket held for hours. */
  callsStream(
    agentId: string,
    options: {
      backlog?: number;
      /** The ISO moment the stream reads from: a deploy names the
       * moment it began, so the agent's earlier history stays unread. */
      since?: string;
      /** Asks the plane to render each record as a live stream shows it. */
      view?: 'live';
      details?: boolean;
      debug?: boolean;
      utc?: boolean;
      onOpen?: () => void;
      onEnd?: (error?: unknown) => void;
    },
    onRecord: (record: TraceRecord, lines?: string[]) => void,
  ): () => void {
    const controller = new AbortController();
    const query = new URLSearchParams();
    if (options.backlog !== undefined) query.set('backlog', String(options.backlog));
    if (options.since !== undefined) query.set('since', options.since);
    if (options.view !== undefined) {
      query.set('view', options.view);
      if (options.details === true) query.set('details', 'true');
      if (options.debug === true) query.set('debug', 'true');
      const zone = zoneQuery(options).zone;
      if (zone !== undefined) query.set('zone', zone);
    }
    const suffix = this.suffixOf(query);
    void (async () => {
      const response = await planeFetch(
        this.plane,
        `${gatewayBase(this.plane)}/v1/agents/${enc(agentId)}/calls/stream${suffix}`,
        { signal: controller.signal, longHaul: true },
      );
      if (!response.ok) {
        throw new CernantoError({
          kind: 'terminal',
          message: await streamRefusal(response, `the call stream of ${agentId}`),
        });
      }
      options.onOpen?.();
      const frames = (response.body ?? []) as AsyncIterable<Uint8Array>;
      const decoder = new TextDecoder();
      let buffer = '';
      for await (const chunk of frames) {
        buffer += decoder.decode(chunk, { stream: true });
        for (;;) {
          const end = buffer.indexOf('\n\n');
          if (end < 0) break;
          const frame = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          if (frame.startsWith('data: ')) {
            if (options.view === undefined) {
              onRecord(JSON.parse(frame.slice(6)) as TraceRecord);
            } else {
              const event = JSON.parse(frame.slice(6)) as LiveRecord;
              onRecord(event.record, event.lines);
            }
          }
        }
      }
    })().then(
      () => {
        if (!controller.signal.aborted) options.onEnd?.();
      },
      (error: unknown) => {
        if (!controller.signal.aborted) options.onEnd?.(error);
      },
    );
    return () => {
      controller.abort();
    };
  }
}
