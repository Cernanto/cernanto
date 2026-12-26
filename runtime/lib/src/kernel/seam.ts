// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// THE SEAM: everything the runtime knows of the platform, in one file.
// The platform's agents are compiled from their own sources and move by
// their own deploys; the runtime is written by hand and moves with a
// release. So what the runtime depends on of an agent is said here
// once, with its types: the agents it reaches by name, each function it
// calls with what it sends and what it reads of the answer, the
// implementors a machine fits, the records of other owners it reads,
// and the words of its own the platform speaks to it.
//
// No other file of the runtime names a platform agent (the style check
// refuses one), the runtime's code is held to these types by its own
// type-check, and a census compiles them against the contracts of the
// packages in the tree. The runtime sends every call by name and knows
// no order of parameters: a function's one parameter rides as itself,
// several as one record keyed by the contract's names.

// --- The agents -------------------------------------------------------

/** The controller: told of a need, of a copy ready and of a copy gone. */
export const CONTROLLER_AGENT = 'cernanto/controller';
/** The host job: the one agent of a release that keeps a root
 * launcher's privileges, asked for a copy's start and its snapshot, rung
 * by `cernanto-agent` and told the host's stop. */
export const HOST_AGENT = 'cernanto/host';
/** The configuration: asked which implementor an interface defaults
 * to, and for a loop agent's own settings. */
export const CONFIG_AGENT = 'cernanto/config';
/** The packages agent: asked for a package the release does not carry. */
export const PACKAGES_AGENT = 'cernanto/packages';
/** The auth agent: the auth agent a lane module asks for its credentials. */
export const AUTH_AGENT = 'cernanto/auth';
/** The module that runs a loop: linked into every loop agent, and
 * asked for the model's next move by the body the materialize writes
 * for one. */
export const LOOP_MODULE = 'cernanto/loop';

/** The plane's API: the agent whose two generic operations call any
 * function of any agent for a person. */
const API_AGENT = 'cernanto/api';

/** A generic call of the plane's API can wrap another of its
 * operations. The outer record carries the same arguments and answer,
 * so it inherits the operation's secret mark. Token creation also has
 * a direct auth entry point with the same name. */
export function forwardedOperation(
  agentId: string,
  name: string,
  input: unknown,
): string | undefined {
  if (agentId !== API_AGENT) return undefined;
  while (name === 'callAgent' || name === 'callAgentStream') {
    const request = input as
      { path?: { agentId?: string; function?: string }; body?: { args?: unknown } } | undefined;
    const path = request?.path;
    if (typeof path?.agentId !== 'string' || typeof path.function !== 'string') return undefined;
    let target: string;
    try {
      target = decodeURIComponent(path.agentId);
    } catch {
      return undefined;
    }
    name = path.function;
    if (target === AUTH_AGENT && name === 'tokenCreate') return name;
    if (target !== agentId) return undefined;
    input = request?.body?.args;
  }
  return name;
}

/** The namespace the platform's agents stand in. Their ids begin with
 * its name and a slash, and such an id is whole as it is: it names the
 * same agent from every namespace, and no namespace is put before it.
 * Any other agent's whole id is its namespace, a slash and the id its
 * package carries. */
export const PLATFORM_NAMESPACE = 'cernanto';

/** The namespace of whoever names none: a person who never heard of a
 * namespace, and every function and every call that leaves it out. */
export const DEFAULT_NAMESPACE = 'default';

/** The port the host job's version boots on: the one entry of the
 * release's bring-up set `cernanto-agent` itself reads. */
export const HOST_PORT = 19995;

// --- The functions ----------------------------------------------------

/** One function of a platform agent as the runtime calls it. `Sends`
 * is what the runtime sends: the function's one parameter as itself,
 * or several as one record keyed by the contract's parameter names.
 * `Reads` is what the runtime reads of the answer. Neither is a value:
 * the entry carries the two types for the type-check and the census. */
export interface SeamFunction<Sends, Reads> {
  readonly agentId: string;
  readonly function: string;
  /** The contract marks the function's values secret, so the call
   * keeps its arguments and its answer out of the traces. */
  readonly secret?: true;
  /** The entry's two types; never set. */
  readonly types?: { readonly sends: Sends; readonly reads: Reads };
}

/** What an entry sends. */
export type SendsOf<Entry> = Entry extends { readonly types?: { readonly sends: infer Sends } }
  ? Sends
  : never;
/** What the runtime reads of an entry's answer. */
export type ReadsOf<Entry> = Entry extends { readonly types?: { readonly reads: infer Reads } }
  ? Reads
  : never;

function plain<Sends, Reads>(agentId: string, functionName: string): SeamFunction<Sends, Reads> {
  return { agentId, function: functionName };
}

function secret<Sends, Reads>(agentId: string, functionName: string): SeamFunction<Sends, Reads> {
  return { agentId, function: functionName, secret: true };
}

/** A copy as the kernel holds it: its agent's whole id, its version's
 * port, its number and the host that holds it. */
export interface CopyNamed {
  agentId: string;
  port: number;
  copy: number;
  host: string;
}

/** An agent as the plane's words name it to the controller: by its two
 * values, its namespace and its id as that namespace writes it. */
export interface AgentWord {
  agentId: string;
  namespace: string;
}

/** A copy as the controller is told of it: its agent by its two values,
 * its version's port, its number and the host that holds it. */
export interface CopyWord extends AgentWord {
  port: number;
  copy: number;
  host: string;
}

/** A copy's snapshot as the host job names it, in its answer to a snapshot and
 * on the copy's record: the archive's name and the position each of
 * the copy's logs stood at when it was taken. */
export interface SnapshotNamed {
  snapshot: string;
  journals: { subject: string; position: number }[];
}

/** A granted file of a loop agent's version: its name as the source
 * grants it, and the place it is laid at. */
export interface LoopFile {
  name: string;
  path: string;
}

/** One entry of a loop agent's `Uses:` line, as its version was laid:
 * its key in the version, what it is, its id as the package wrote it
 * (a granted server's module name), its description when it has one,
 * and the contract its stub was made from, or a granted server's
 * listing. */
export interface LoopEntry {
  key: string;
  kind: 'agent' | 'interface' | 'module' | 'server';
  id: string;
  description?: string;
  contract?: string;
  listing?: string;
}

/** What a loop agent's version was laid from, handed to the module
 * once, when the copy loads: the source's text, the agent's own
 * contract, the folder of this copy's turns, the granted files and the
 * entries of the `Uses:` line. */
export interface LoopVersion {
  source: string;
  contract: string;
  folder: string;
  files: LoopFile[];
  entries: LoopEntry[];
}

/** What a tool's call came to, as the body hands it to the next move:
 * its value as JSON carries it, or its failure in its own words. */
export interface LoopAnswer {
  value?: unknown;
  failed?: { message: string; kind?: string; status?: number };
}

/** The model's final reply: an answer of the function's type, or the
 * function's way of failing. */
export interface LoopReply {
  outcome: 'answer' | 'failed';
  answer?: unknown;
  failed?: { message: string; status?: number; kind?: string; body?: unknown };
}

/** One move of a loop's turn, as the body reads it: a tool to call,
 * by its entry's key in the laid version, with its arguments; the
 * reply; or the turn's end, in words. */
export interface LoopMove {
  call?: { entry: string; tool: string; arguments: Record<string, unknown> };
  reply?: LoopReply;
  end?: { message: string };
}

/** The settings of a loop agent's own that its body reads for the
 * module, in one ask, at each call. */
export const LOOP_SETTINGS: readonly string[] = [
  'assistant',
  'model',
  'effort',
  'turn-minutes',
  'wait-seconds',
];

/** One credential field the operator fills, as the auth agent is asked it. */
export interface AuthField {
  name: string;
  label: string;
  secret?: boolean;
}

/** The functions of the platform the runtime calls, by agent. */
export const SEAM = {
  controller: {
    /** An agent no copy of which takes a call. */
    need: plain<AgentWord, unknown>(CONTROLLER_AGENT, 'need'),
    /** A copy serves. */
    copyReady: plain<CopyWord, unknown>(CONTROLLER_AGENT, 'copyReady'),
    /** A copy left, and why. */
    copyExited: plain<CopyWord & { why?: string }, unknown>(CONTROLLER_AGENT, 'copyExited'),
  },
  host: {
    /** A copy that serves asks its host's host job to look at its record. */
    start: plain<{ port: number; copy: number }, unknown>(HOST_AGENT, 'start'),
    /** A copy asks for its own snapshot once its journal passed its bound. */
    snapshot: plain<{ port: number; copy: number }, SnapshotNamed>(HOST_AGENT, 'snapshot'),
    /** `cernanto-agent` rings the host job's one run for the life of the host. */
    serve: plain<Record<string, never>, { ended: string }>(HOST_AGENT, 'serve'),
    /** The host's stop, with the grace its copies are given; answers
     * whether a serve took it, which a host job whose serve does not
     * run did not. */
    stopAll: plain<number | undefined, { asked: boolean }>(HOST_AGENT, 'stopAll'),
  },
  config: {
    /** The implementor an interface defaults to, when one is set: the
     * interface by its two values, and the implementor's id as the
     * interface's namespace writes it. */
    defaultOf: secret<{ interfaceId: string; namespace: string }, { value: unknown }>(
      CONFIG_AGENT,
      'defaultOf',
    ),
    /** Several of the asking agent's own settings in one ask: the body
     * of a loop agent reads the settings its turn runs on. */
    settings: secret<string[], { values: Record<string, unknown> }>(CONFIG_AGENT, 'settings'),
  },
  loop: {
    /** What the version was laid from, handed when the copy loads the
     * body: a helper, so no call and no record. */
    laid: plain<LoopVersion, unknown>(LOOP_MODULE, 'laid'),
    /** A call's turn begun: the function, its arguments under their
     * names as the wire carried them, and the agent's settings. */
    open: plain<
      { functionName: string; args: Record<string, unknown>; settings: Record<string, unknown> },
      unknown
    >(LOOP_MODULE, 'open'),
    /** The model's next move, after the answer of the last tool's call. */
    next: plain<LoopAnswer | undefined, LoopMove>(LOOP_MODULE, 'next'),
    /** The call's turn let go. */
    close: plain<Record<string, never>, unknown>(LOOP_MODULE, 'close'),
  },
  packages: {
    /** How many slices and bytes a package has, when the plane holds it. */
    packageManifest: plain<string, { manifest: { slices: number; bytes: number } | null }>(
      PACKAGES_AGENT,
      'packageManifest',
    ),
    /** One slice of a package, as base64. */
    packageSlice: plain<{ digest: string; index: number }, { data: string | null }>(
      PACKAGES_AGENT,
      'packageSlice',
    ),
  },
  auth: {
    login: secret<
      {
        provider: string;
        instructions: string;
        fields: AuthField[];
        helpUrl: string;
        settings?: { name?: string; scopes?: string[]; refused?: string };
      },
      { fields: Record<string, string>; scopes: string[] }
    >(AUTH_AGENT, 'login'),
    pin: plain<{ provider: string; name?: string }, { state: string; redirectUrl: string }>(
      AUTH_AGENT,
      'pin',
    ),
    authorize: secret<
      {
        provider: string;
        authUrl: string;
        scopes?: string[];
        name?: string;
        settings?: { state?: string; codeVerifier?: string };
      },
      { code: string; codeVerifier?: string }
    >(AUTH_AGENT, 'authorize'),
    read: secret<{ name: string }, { value: string | null }>(AUTH_AGENT, 'read'),
    store: secret<
      { provider: string; kind: string; value: string; name?: string },
      { ok: boolean }
    >(AUTH_AGENT, 'store'),
    saveState: secret<{ name: string; state: unknown; grantedScopes?: string[] }, { ok: boolean }>(
      AUTH_AGENT,
      'saveState',
    ),
    state: secret<{ name: string; requiredScopes?: string[] }, { state: unknown; stale: boolean }>(
      AUTH_AGENT,
      'state',
    ),
    accepted: plain<{ name: string }, { ok: boolean }>(AUTH_AGENT, 'accepted'),
  },
} as const;

// --- The fit ----------------------------------------------------------

/** The store's implementors on each kind of place: the interfaces the
 * plane's place decides, each with the implementor of that place. */
export const STORE_IMPLEMENTORS: Readonly<
  Record<'files' | 'dynamodb', Readonly<Record<string, string>>>
> = {
  files: {
    'cernanto/documents': 'cernanto/documents/sqlite',
    'cernanto/objects': 'cernanto/objects/files',
    'cernanto/trace/reader': 'cernanto/trace/reader/sqlite',
  },
  dynamodb: {
    'cernanto/documents': 'cernanto/documents/dynamodb',
    'cernanto/objects': 'cernanto/objects/s3',
    'cernanto/trace/reader': 'cernanto/trace/reader/dynamodb',
  },
};

// --- The records of other owners ---------------------------------------

/** The agents record, the controller's, kept in parts: the names, which
 * hold a line for each agent that has an entry, and each agent's part,
 * which holds its entry. The materialize and a copy that serves read a
 * deployed agent's facts off its entry. */
export const AGENTS_RECORD = 'controller/agents';

/** A line of the names: the agent's whole id, the token of its part,
 * and the token of its contract when its entry has one. */
export interface AgentLine {
  agentId: string;
  part: string;
  contract?: string;
}

/** The names as the runtime reads them: the lines of the agents that
 * have an entry. */
export interface AgentNames {
  agents?: AgentLine[];
}

/** The key of an agent's part: under the names' own key, the agent's
 * whole id and the token its line names. */
export function agentPartKey(agentId: string, part: string): string {
  return `${AGENTS_RECORD}/${agentId}/${part}`;
}

/** An agent's part as the runtime reads it: its entry, when it has
 * one. */
export interface AgentPart {
  agent?: AgentEntry;
}

/** The key of an agent's contract: the agent's whole id and the token
 * its line names. */
export function agentContractKey(agentId: string, contract: string): string {
  return `controller/contracts/${agentId}/${contract}`;
}

/** An agent's contract as the runtime reads it: its text. */
export interface AgentContract {
  text?: string;
}

/** A provider can export functions outside the interface. Only the
 * interface matching its stamp can establish which methods it implements. */
export interface InterfaceStamp {
  id: string;
  contractHash: string;
  methods?: readonly string[];
}

/** A newer implementation covers the older contract. An older one
 * covers only the methods already in its contract. Two previous pins
 * have no guaranteed relationship. */
export function compatiblePins(
  pin: string,
  current: string | undefined,
  previous: readonly string[] = [],
): { compatible: readonly string[]; requiresMethod: boolean } {
  if (current && pin === current) return { compatible: previous, requiresMethod: true };
  return {
    compatible: current && pin && previous.includes(pin) ? [current] : [],
    requiresMethod: false,
  };
}

/** One entry of the agents record, as its part holds it and the runtime
 * reads it: what the agents record says of a deployed agent. An entry
 * names its contract by its hash; the text stands in the contract its
 * line names. */
export interface AgentEntry {
  agentId: string;
  digest?: string | undefined;
  verified?: { at: string; mocks?: string[] } | undefined;
  type?: 'service' | 'task' | 'job' | 'module' | 'worker' | 'interface' | undefined;
  functions?: string[] | undefined;
  /** The sha256 hex of the text of the agent's contract, when it has
   * one. */
  contractHash?: string | undefined;
  /** The earlier contracts this one is compatible with, as the compile
   * judged them and the landing wrote them on the entry. */
  contractCompatibleWith?: string[] | undefined;
  /** What the agent does, in the sentence its package carries. */
  description?: string | undefined;
}

/** The orders, the controller's records: one per version under its
 * port. */
export const ORDERS_PREFIX = 'versions/';

/** A version's order as the kernel reads it: the agent it launches
 * and the life it launches it under, and whether it was retired. */
export interface OrderRecord {
  launch?: { agentId?: unknown; life?: unknown };
  retiredAt?: unknown;
}

/** The trace agent's retention setting, as the configuration's record
 * of it holds it: the value's JSON text. */
export const TRACE_RETENTION_RECORD = 'config/setting/cernanto/trace/retention-minutes';

/** A copy's record, `copies/<version>/<copy>`, in the fields the
 * platform's agents write on it and the kernel reads: the controller's
 * (the host it placed the copy on and the epoch of that tenure, the
 * launch, the word `draining`, the closed mark, the host found gone) and the
 * host job's (the stop word, the snapshot). The runtime writes the rest of
 * the record itself, the launcher the process it started and the copy's
 * own kernel its entry; `kernel/copy-record.ts` reads the whole. */
export interface CopyRecord {
  /** The host the copy is placed on. */
  host?: string;
  /** The epoch of the holder's tenure: one for a fresh record, one
   * more at every move. */
  epoch?: number;
  /** The agent, its version's package and the life it runs under. */
  launch?: { agentId?: string; digest?: string; life?: string };
  /** The word that the copy drains: a newer version serves, or its
   * host leaves. */
  draining?: true;
  /** The mark that the copy is closed, with why: the lookup passes it
   * by, it still takes what reaches it, and it leaves by itself at the
   * first moment it holds nothing. Taken off, the copy is open again. */
  closed?: string;
  /** The mark of a copy of an agent that runs on every server, which
   * its host job writes: a caller takes the one on its own server
   * first. */
  everyHost?: true;
  /** The step of the copy's load in milliseconds, and the time to add
   * and the time to close in steps: they reach a copy when it starts. */
  stepMs?: number;
  addSteps?: number;
  closeSteps?: number;
  /** The moment the plane found the copy's host gone. */
  hostGoneAt?: number;
  /** The stop word: the attempt it stops, when it names one, and the
   * moment it was said. */
  stop?: { attempt?: string; at?: number };
  /** The copy's snapshot, when the host job took one. */
  snapshot?: SnapshotNamed;
}

/** WHY A COPY IS CLOSED, as its record's `closed` says. The plane
 * decides by them which closed copy it may open again. They change
 * what the copy itself does: a copy closed to `park` writes at its
 * leave that it is parked, and its record stays for the same copy to
 * wake under; a copy closed for a newer `version` follows its kind's
 * own rule at an upgrade; and a copy closed for a reason the plane
 * opens no copy again from has another copy in its place, and opens
 * no port of its agent's (`listeners.ts`). */
export const CLOSED_FOR = {
  /** The load fell: the agent needs fewer copies. */
  load: 'load',
  /** Nobody used the agent for the idle time. */
  idle: 'idle',
  /** The one copy of an agent that may park is put to sleep. */
  park: 'park',
  /** A newer version of the agent serves in its place. */
  version: 'version',
  /** Its server is emptied, or pressed. */
  server: 'server',
  /** The copy is in trouble. */
  trouble: 'trouble',
} as const;

/** Whether a copy closed for this reason may be opened again: one the
 * load closed, one nobody used, one put to sleep. Every other reason
 * means that another copy takes the closed copy's place. */
export function mayBeOpenedAgain(closed: string): boolean {
  return closed === CLOSED_FOR.load || closed === CLOSED_FOR.idle || closed === CLOSED_FOR.park;
}

// --- The kernel's own words --------------------------------------------

/** The runtime's own function on every agent that answers the life an
 * agent's name stands under, made when none stands:
 * `{agentId, ending?}` answered `{life}`, the kernel acting since it
 * owns the record, the files and the keys. The controller asks it of
 * the host job at an agent's admission, the host job of itself at a
 * plane's birth. */
export const LIFE_FUNCTION = '#life';

/** The runtime's own function on every agent that ends a life: the
 * name's record stops naming it and everything kept under it is
 * removed, `{agentId, life}` answered `{done}` (false asks again
 * later). The controller asks it. */
export const END_LIFE_FUNCTION = '#endLife';

/** The roads of a copy's call server the platform comes by, beside the
 * two the copies speak to each other on: the two words the host job
 * says to a copy and the gate it tells it (closed or open, as the
 * copy's record says), the stream a follower of its traces reads, the
 * workload a listing asks, and the road a request of the world comes
 * by to an agent that implements an OpenAPI document, the request's
 * own path after it. */
export const COPY_ROADS = {
  stop: '/stop',
  drain: '/drain',
  gate: '/gate',
  stream: '/stream',
  workload: '/workload',
  openapi: '/openapi',
} as const;

/** `cernanto-agent`'s words about the machine it runs on, which the
 * platform's sources say to the runtime as commands, `<node>
 * <cernanto-agent> <word> ...`: each answers one JSON document on its standard output
 * and exits 0, or fails with its words on its standard error, the last
 * line the reason. The host job says the measure and the end; a
 * coding assistant's agent says the toolbox. A pid never comes alone: the
 * start and the boot's identity a record has of it come with it, and
 * `cernanto-agent` checks all three against a read of its own before it
 * looks under the pid or signals anything. */
export const MACHINE_WORDS = {
  /** What a read says of recorded processes: handed a `MeasureAsk` on
   * the standard input, answers a `MeasureAnswer`. */
  measure: '--measure',
  /** The last resort for a recorded process and the cleaning after one
   * that died: `--end [--at-once | --left-only] <pid> <start> <boot> [<word>]`, the
   * word the one its launch laid into the environment of every command
   * it ran, whole; answers an `EndAnswer`. */
  end: '--end',
  /** Before the pid of an end: the process is killed with no term
   * first, for a stop that has no grace. */
  atOnce: '--at-once',
  /** Before the pid of an end: the process the record names is left
   * as it is, whoever holds it, and what its launch left is ended
   * alone. The cleaning before a copy is started again, where the
   * record may name a process another host started. */
  leftOnly: '--left-only',
  /** After the end's word, in place of one process: the ends are
   * handed on the standard input, an `EndOfMany[]`, made by one
   * command over shared reads, and answered as an `EndOutcome[]`, one
   * for each in the order asked. */
  many: '--many',
  /** A coding assistant's toolbox, made and kept current: `--toolbox <folder>
   * <program> ...`; answers a `ToolboxAnswer`. */
  toolbox: '--toolbox',
} as const;

/** What `cernanto-agent`'s read says of a recorded process: `same`, a process
 * is at the pid and it is the record's by its start and its boot;
 * `another`, a process is at the pid and it is not the record's;
 * `gone`, no process is at the pid; `unknown`, a process is there and
 * the read cannot tell whether it is the record's, or the record names
 * no start or no boot yet. */
export type ProcessAnswer = 'same' | 'another' | 'gone' | 'unknown';

/** What a measure is handed: the processes asked about, each as a
 * record names it. */
export type MeasureAsk = { pid: number; started?: string; boot?: string }[];

/** What a measure answers: this boot's identity, and one entry for
 * each process asked about, in the order asked. */
export interface MeasureAnswer {
  boot: string;
  processes: {
    pid: number;
    answer: ProcessAnswer;
    /** The start the read tells of the process at the pid; absent when
     * it tells none. */
    started?: string;
    /** For a process that is the same: the pids of its tree, the
     * process first. */
    tree?: number[];
    /** The first process of a pid namespace of its own in the tree,
     * when there is one. */
    init?: number;
  }[];
}

/** What an end answers: what the read said of the process, the pids
 * that were signalled, and the ones that are left: those that would
 * not go, and those no read vouches for while the system says a
 * process is there, the process itself among them when the answer is
 * `unknown`. An end is whole when nothing is left, and `cernanto-agent`'s
 * word fails otherwise. */
export interface EndAnswer {
  answer: ProcessAnswer;
  ended: number[];
  left: number[];
}

/** One end among several handed to `cernanto-agent` at once: the process as
 * its record names it, the word its launch laid into the environment
 * of every command it ran, whole, and how the end is made: the word the
 * end of one process takes before its pid, `--at-once` or `--left-only`,
 * or neither for a term first. */
export interface EndOfMany {
  pid: number;
  started?: string;
  boot?: string;
  word?: string;
  how?: '--at-once' | '--left-only';
}

/** What each of several ends answers: an `EndAnswer`, or the words of
 * an end that could not be made. */
export type EndOutcome = EndAnswer | { failed: string };

/** What a toolbox answers: the `PATH` value a coding assistant's shell is
 * handed, the programs of the list the toolbox holds, and the
 * toolbox's own shell where it is a root of its own and holds one. */
export interface ToolboxAnswer {
  path: string;
  programs: string[];
  shell?: string;
}
