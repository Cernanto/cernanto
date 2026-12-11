// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { CallSummary, HistoryEntry, VersionSummary } from '../../gateway/types.gen.js';
import { lineId } from './picture.js';

// THE CALLS ON THE LINES. The calls paint what the grants drew: a call
// never draws a line of its own. A reading of the plane brings calls
// by several requests, the namespace's newest and the newest of each
// agent that holds one now, and every call they brought is kept once,
// by its id: that is THE SAMPLE, and every list, every count and every
// caption the Map shows of calls is taken over that one sample.
//
// A call's record names the agent that called and the agent that
// answered. It never names an interface: where the code called through
// one, the record names the agent that answered. So which line a call
// ran on is the plane's own word for a direct use, and worked out
// wherever an interface stands between the two, and the Map says which.
// It is read against the grants of the packages the plane runs, never a
// draft's: a line a draft adds carries no call before its deploy.

/** An agent as the plane runs it: what its package grants. */
export interface Deployed {
  /** The agents its package uses, by their ids. */
  uses: readonly string[];
  /** The interfaces its package implements. */
  implements: readonly string[];
  /** The package it runs. */
  digest: string | undefined;
}

/** What the plane says of the versions that run, and of what ran before. */
export interface Running {
  /** The versions the plane lists now. */
  versions: readonly Pick<VersionSummary, 'agentId' | 'port' | 'digest' | 'composition'>[];
  /** Which package ran when, where it was read. */
  history: readonly Pick<HistoryEntry, 'agentId' | 'digest' | 'at'>[] | undefined;
}

/**
 * How the line of a call is known.
 * - `word`: the caller uses the answerer, and no interface it implements: the plane's own word.
 * - `worked`: the caller uses one interface that the answerer implements: worked out.
 * - `either`: more than one grant of the caller leads to the answerer, and the call does not say which.
 * - `before`: the call ran under a package its caller, or its answerer, runs no more.
 * - `none`: no grant of the caller leads to the answerer as its package stands.
 * - `outside`: the caller is no agent of the Map: a person, the cli, a caller over HTTP, another namespace's platform agent.
 */
export type Told =
  | { how: 'word'; lines: [string] }
  | { how: 'worked'; lines: [string, string]; through: string }
  | { how: 'either'; lines: string[] }
  | { how: 'before'; lines: string[] }
  | { how: 'none' }
  | { how: 'outside' };

/** What the sample holds of one line. */
export interface LineFacts {
  /** The calls counted on the line, newest first. */
  calls: CallSummary[];
  /** How many of them run now. */
  running: number;
  /** Whether the calls are on this line by working it out, through an interface. */
  worked: boolean;
  /** On a line to an interface: each agent that answered its calls, with how many. */
  answerers: Map<string, number>;
  /** Calls between the line's two agents that this line or another carried: they count on neither. */
  either: number;
  /** Calls that ran under a package that runs no more: they count on no line. */
  before: number;
}

/** What one reading's calls say of the Map. */
export interface CallsRead {
  /** Every call the reading brought, once, newest first. */
  sample: CallSummary[];
  /** How each call's line is known, by the call's id. */
  told: ReadonlyMap<string, Told>;
  /** What the sample holds of each line, by the line's id. */
  lines: ReadonlyMap<string, LineFacts>;
  /** The agents that answered a call from outside the Map. */
  fromOutside: ReadonlySet<string>;
}

/**
 * The sample of a reading: every call its requests brought, each once.
 *
 * @param lists - What each request answered.
 * @returns The calls, newest first; of two tellings of one call, the one that says more of its end.
 */
export function sampleOf(lists: readonly (readonly CallSummary[])[]): CallSummary[] {
  const byId = new Map<string, CallSummary>();
  for (const list of lists) {
    for (const call of list) {
      const told = byId.get(call.callId);
      // A call told as running by one request and as ended by another has ended.
      if (told === undefined || (told.status === 'running' && call.status !== 'running')) {
        byId.set(call.callId, call);
      }
    }
  }
  return [...byId.values()].sort(
    (a, b) => b.at.localeCompare(a.at) || a.callId.localeCompare(b.callId),
  );
}

/** The port of the version that held a call, read off the call's id: a
 * call's id begins with the whole id of the agent that held it, then
 * the port of the version that did. */
export function portOfCall(callId: string | undefined): number | undefined {
  if (callId === undefined) return undefined;
  const [, port] = callId.split(':');
  if (port === undefined || !/^\d+$/.test(port)) return undefined;
  return Number(port);
}

/**
 * The package an agent ran when a call of it was held: by the version
 * that held the call where the plane still lists it, a module's by what
 * that version composes; else by which package the plane says ran at
 * the call's moment. Nothing where the plane says neither.
 */
function packageAt(
  agentId: string,
  heldBy: string | undefined,
  at: string,
  running: Running,
): string | undefined {
  const port = portOfCall(heldBy);
  const version =
    port === undefined ? undefined : running.versions.find((one) => one.port === port);
  if (version !== undefined) {
    return version.agentId === agentId ? version.digest : version.composition?.[agentId];
  }
  let newest: Pick<HistoryEntry, 'agentId' | 'digest' | 'at'> | undefined;
  for (const entry of running.history ?? []) {
    if (entry.agentId !== agentId || entry.at > at) continue;
    if (newest === undefined || entry.at > newest.at) newest = entry;
  }
  return newest?.digest;
}

/**
 * How the line of a call between two agents is known by the grants
 * alone, as the packages that run stand: whether the call ran under
 * them is another question, which a call that runs now does not ask.
 *
 * @param from - The agent that called; nothing for a caller that is no agent.
 * @param to - The agent that answered.
 * @param deployed - Each agent of the Map as the plane runs it.
 */
export function lineByGrants(
  from: string | undefined,
  to: string,
  deployed: ReadonlyMap<string, Deployed>,
): Told {
  const caller = from === undefined ? undefined : deployed.get(from);
  const answerer = deployed.get(to);
  if (from === undefined || caller === undefined) return { how: 'outside' };
  if (answerer === undefined) return { how: 'none' };
  const direct = caller.uses.includes(to);
  const faces = answerer.implements.filter((face) => caller.uses.includes(face));
  const lines = [
    ...(direct ? [lineId(from, to)] : []),
    ...faces.flatMap((face) => [lineId(from, face), lineId(face, to)]),
  ];
  if (lines.length === 0) return { how: 'none' };
  const [face] = faces;
  if (direct && faces.length === 0) return { how: 'word', lines: [lineId(from, to)] };
  if (!direct && faces.length === 1 && face !== undefined) {
    return {
      how: 'worked',
      lines: [lineId(from, face), lineId(face, to)],
      through: face,
    };
  }
  return { how: 'either', lines };
}

/**
 * How the line of one call is known.
 *
 * @param call - The call, as a list of calls tells it.
 * @param deployed - Each agent of the Map as the plane runs it.
 * @param running - The versions that run and what ran before.
 */
export function lineOfCall(
  call: CallSummary,
  deployed: ReadonlyMap<string, Deployed>,
  running: Running,
): Told {
  const told = lineByGrants(call.callerAgentId, call.agentId, deployed);
  if (told.how === 'outside' || told.how === 'none' || call.callerAgentId === undefined) {
    return told;
  }
  // A call counts on the lines of today only where it ran under the
  // packages that run today: the grants are a package's.
  const caller = deployed.get(call.callerAgentId);
  const answerer = deployed.get(call.agentId);
  const ranAnswerer = packageAt(call.agentId, call.callId, call.at, running);
  const ranCaller = packageAt(call.callerAgentId, call.parentCallId, call.at, running);
  if (
    answerer?.digest === undefined ||
    caller?.digest === undefined ||
    ranAnswerer !== answerer.digest ||
    ranCaller !== caller.digest
  ) {
    return { how: 'before', lines: told.lines };
  }
  return told;
}

/**
 * What one reading's calls say of the Map: each call's line, and what
 * each line carried.
 *
 * @param lists - What each request of the reading answered.
 * @param deployed - Each agent of the Map as the plane runs it.
 * @param running - The versions that run and what ran before.
 */
export function readCalls(
  lists: readonly (readonly CallSummary[])[],
  deployed: ReadonlyMap<string, Deployed>,
  running: Running,
): CallsRead {
  const sample = sampleOf(lists);
  const told = new Map<string, Told>();
  const lines = new Map<string, LineFacts>();
  const fromOutside = new Set<string>();
  const at = (id: string): LineFacts => {
    let facts = lines.get(id);
    if (facts === undefined) {
      facts = { calls: [], running: 0, worked: false, answerers: new Map(), either: 0, before: 0 };
      lines.set(id, facts);
    }
    return facts;
  };
  for (const call of sample) {
    const how = lineOfCall(call, deployed, running);
    told.set(call.callId, how);
    if (how.how === 'outside') {
      if (deployed.has(call.agentId)) fromOutside.add(call.agentId);
      continue;
    }
    if (how.how === 'none') continue;
    if (how.how === 'either' || how.how === 'before') {
      for (const id of how.lines) at(id)[how.how] += 1;
      continue;
    }
    for (const id of how.lines) {
      const facts = at(id);
      facts.calls.push(call);
      facts.worked ||= how.how === 'worked';
      if (call.status === 'running') facts.running += 1;
    }
    if (how.how === 'worked') {
      const answerers = at(how.lines[0]).answerers;
      answerers.set(call.agentId, (answerers.get(call.agentId) ?? 0) + 1);
    }
  }
  return { sample, told, lines, fromOutside };
}

/** How a line stands by its calls. */
export type LineState = 'quiet' | 'lately' | 'now' | 'failed';

/** How long after its newest call a line counts as called lately: the
 * list's own measure of an agent that is active. */
const LATELY_MS = 60_000;

/**
 * How a line stands by the calls the sample holds of it: at work while
 * one of them runs, failing while the newest of them ended in an error,
 * called lately where the newest began within the minute before the
 * reading, and quiet otherwise.
 *
 * @param facts - What the sample holds of the line; nothing where it holds no call of it.
 * @param sampledAt - The moment of the reading.
 */
export function lineState(facts: LineFacts | undefined, sampledAt: string | undefined): LineState {
  const newest = facts?.calls[0];
  if (facts === undefined || newest === undefined) return 'quiet';
  if (facts.running > 0) return 'now';
  if (newest.status === 'error') return 'failed';
  if (sampledAt === undefined) return 'quiet';
  return Date.parse(sampledAt) - Date.parse(newest.at) < LATELY_MS ? 'lately' : 'quiet';
}

/** How often each function was called on a line, among the line's calls. */
export function functionCounts(facts: LineFacts | undefined): Map<string, number> {
  const counts = new Map<string, number>();
  for (const call of facts?.calls ?? []) {
    counts.set(call.function, (counts.get(call.function) ?? 0) + 1);
  }
  return counts;
}

/** The agents whose own newest calls a reading asks for beside the
 * namespace's: each one that holds a call now. A namespace's newest
 * calls may all be of a few busy agents, and a call that runs is older
 * than any of them. */
export function holdsACall(
  agents: readonly { id: string; incomingActive?: number | undefined }[],
): string[] {
  return agents
    .filter((agent) => (agent.incomingActive ?? 0) > 0)
    .map((agent) => agent.id)
    .sort();
}

/**
 * An agent's newest calls among the calls the Map read: the ones that
 * run first, then the newest.
 *
 * @param sample - The calls of the reading, each once.
 * @param agentId - The agent that was called.
 * @param most - How many are listed.
 */
export function newestCalls(
  sample: readonly CallSummary[],
  agentId: string,
  most: number,
): CallSummary[] {
  return sample
    .filter((call) => call.agentId === agentId)
    .sort(
      (a, b) =>
        Number(b.status === 'running') - Number(a.status === 'running') ||
        b.at.localeCompare(a.at) ||
        a.callId.localeCompare(b.callId),
    )
    .slice(0, most);
}
