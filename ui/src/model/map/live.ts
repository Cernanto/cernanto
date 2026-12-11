// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { TraceRecord } from '../../gateway/types.gen.js';
import { lineByGrants } from './calls.js';
import type { Deployed } from './calls.js';

// WHAT MOVES IS WHAT A STREAM TOLD. The copies that run the agents of
// the namespace are followed over one stream, and its events say what
// runs now: a call that began on an agent, a call an agent made of
// another, and the end of each. THE STREAM IS OPENED FIRST AND THE
// CALLS ARE READ AFTER IT, so a call that the reading tells as running
// either runs still or has its end told by the stream: nothing falls
// between the two. NOTHING IS READ OF THE PLANE FOR AN EVENT: a change
// is an event, and an event is the whole of it. A reading that followed
// each event would be asked as often as the plane is busy.
//
// A copy that starts while the stream is open is followed from the
// moment it serves; an agent whose traces stand at off tells nothing.
// What no event told stands as the reading told it: this layer says
// less than is so, never more.

/** A call a stream told of and has not told the end of. */
export interface LiveCall {
  /** The agent that holds it. */
  agentId: string;
  /** The agent that made it, where an event said so. */
  callerAgentId: string | undefined;
  /** The call that made it, for a call an agent made of another. */
  by: string | undefined;
}

/** What the streams told, as it is kept between two events. */
export interface Heard {
  /** The calls the agents hold, by the call's id. */
  held: Map<string, LiveCall>;
  /** The calls the agents made of others and wait for, by the call
   * that made each and its place in that call. */
  made: Map<string, LiveCall>;
  /** The calls whose end was told: a late event of one tells nothing. */
  ended: Set<string>;
  /** The calls that a reading told as running and no event has told of
   * yet: the next reading says whether each still runs. */
  read: Set<string>;
  /** The agents whose own calls a reading made after the stream opened
   * told: what each of them holds is known call by call from then on,
   * where its traces are kept. */
  whole: Set<string>;
}

/** How many ended calls are remembered: an event that comes late comes soon. */
const ENDED_KEPT = 2000;

/** What is heard before any event. */
export function nothingHeard(): Heard {
  return {
    held: new Map(),
    made: new Map(),
    ended: new Set(),
    read: new Set(),
    whole: new Set(),
  };
}

/** A call a reading told as running. */
export interface Running {
  callId: string;
  agentId: string;
  callerAgentId?: string | undefined;
}

/**
 * Takes what a reading held: each call it told as running runs until
 * an event tells its end, or until a later reading no longer tells it.
 * A READING STANDS IN THE PLACE OF THE ONE BEFORE: a call that only an
 * earlier reading told, and this one does not, is let go, so a reading
 * made after the stream opened puts right what an older one held. A
 * call that an event told of is the stream's own from then on, and no
 * reading lets it go; one whose end was told is left ended.
 *
 * @param heard - What the stream told so far; it is changed in place.
 * @param running - The calls the reading told as running.
 * @param whole - The agents whose own calls this reading told, each asked for by itself.
 * @returns Whether what runs now changed by it.
 */
export function holdRunning(
  heard: Heard,
  running: readonly Running[],
  whole: Iterable<string> = [],
): boolean {
  let changed = false;
  // A reading stands in the place of the one before in this too.
  const now = new Set(whole);
  if (now.size !== heard.whole.size || [...now].some((id) => !heard.whole.has(id))) {
    heard.whole = now;
    changed = true;
  }
  const told = new Set(running.map((call) => call.callId));
  for (const id of heard.read) {
    if (told.has(id)) continue;
    heard.read.delete(id);
    changed = heard.held.delete(id) || changed;
  }
  for (const call of running) {
    if (heard.ended.has(call.callId) || heard.held.has(call.callId)) continue;
    heard.held.set(call.callId, {
      agentId: call.agentId,
      callerAgentId: call.callerAgentId,
      by: undefined,
    });
    heard.read.add(call.callId);
    changed = true;
  }
  return changed;
}

/** Begins with what a reading held running. */
export function heardFrom(running: readonly Running[], whole: Iterable<string> = []): Heard {
  const heard = nothingHeard();
  holdRunning(heard, running, whole);
  return heard;
}

/**
 * Takes one event of the stream.
 *
 * @param heard - What the streams told so far; it is changed in place.
 * @param record - The event: one record of an agent, as the stream tells it.
 * @returns Whether what runs now changed by it.
 */
export function hear(heard: Heard, record: TraceRecord): boolean {
  // A PROCESS'S BOOT IS NO CALL OF ANYONE. A copy tells its own life as
  // a call named `boot`, begun when it serves and ended when it leaves:
  // the lists of calls leave it out, and nothing is at work by it.
  const ofAFunction =
    record.kind === 'function' || (record.kind === 'begin' && record.of === 'function');
  if (ofAFunction && record.function === 'boot') return false;
  const call = record.callId;
  // A call an event tells of is the stream's own: no reading lets it go.
  heard.read.delete(call);
  if (record.kind === 'function') {
    // The call's own end: nothing it made is waited for any more.
    heard.ended.add(call);
    if (heard.ended.size > ENDED_KEPT) {
      const [oldest] = heard.ended;
      if (oldest !== undefined) heard.ended.delete(oldest);
    }
    let changed = heard.held.delete(call);
    for (const [key, made] of heard.made) {
      if (made.by === call) {
        heard.made.delete(key);
        changed = true;
      }
    }
    return changed;
  }
  const begins = record.kind === 'begin' && record.of === 'function';
  // A call that begins again after its end was told is a new attempt of it.
  if (begins) heard.ended.delete(call);
  if (heard.ended.has(call)) return false;
  let changed = false;
  const caller = 'callerAgentId' in record ? record.callerAgentId : undefined;
  const known = heard.held.get(call);
  if (known === undefined) {
    // Any event of a call says the call runs: its end is an event too.
    heard.held.set(call, { agentId: record.agentId, callerAgentId: caller, by: undefined });
    changed = true;
  } else if (known.callerAgentId === undefined && caller !== undefined) {
    known.callerAgentId = caller;
    changed = true;
  }
  // A call of another agent begins and ends at one place of its call.
  const place = `${call}#${String(record.seq)}`;
  if (record.kind === 'begin' && record.of === 'call' && record.target !== undefined) {
    heard.made.set(place, { agentId: record.target, callerAgentId: record.agentId, by: call });
    changed = true;
  } else if (record.kind === 'agent-call') {
    changed = heard.made.delete(place) || changed;
  }
  return changed;
}

/** What runs now, as the streams told it and the Map paints it. */
export interface Live {
  /** How many calls each agent holds now. */
  held: ReadonlyMap<string, number>;
  /** The lines a call runs on now. */
  lines: ReadonlySet<string>;
  /** The agents whose own calls a reading made after the stream opened told. */
  whole: ReadonlySet<string>;
}

/**
 * What the stream's calls say of the Map now: the calls each agent
 * holds, and the lines a call runs on. A call's line is told by
 * the grants of the packages that run, as a reading's call is: through
 * an interface where one stands between the two, and on no line where
 * two grants of the caller lead to the same agent.
 *
 * @param heard - What the stream told.
 * @param deployed - Each agent of the Map as the plane runs it.
 * @param callerOf - The agent that made a call, where the reading knows the call: an event of a call that began before the stream's first event names no caller.
 */
export function liveOf(
  heard: Heard,
  deployed: ReadonlyMap<string, Deployed>,
  callerOf: (callId: string) => string | undefined,
): Live {
  const held = new Map<string, number>();
  const lines = new Set<string>();
  const runs = (from: string | undefined, to: string): void => {
    const told = lineByGrants(from, to, deployed);
    if (told.how !== 'word' && told.how !== 'worked') return;
    for (const id of told.lines) lines.add(id);
  };
  for (const [id, call] of heard.held) {
    held.set(call.agentId, (held.get(call.agentId) ?? 0) + 1);
    runs(call.callerAgentId ?? callerOf(id), call.agentId);
  }
  for (const call of heard.made.values()) runs(call.callerAgentId, call.agentId);
  return { held, lines, whole: heard.whole };
}

/** One list of calls with the moment it was read, as a reading brought it. */
export interface CallsAt<Call extends { callId: string; status: string }> {
  calls: readonly Call[];
  /** The moment it was read, on the page's own clock. */
  at: number;
}

/**
 * THE CALLS A READING TELLS AS RUNNING NOW. A reading comes in parts,
 * the namespace's newest calls and each busy agent's own, and EACH PART
 * IS HELD TO ITS OWN MOMENT: only a list that was read after the stream
 * opened says what runs, since the stream tells the end of every call
 * from its opening on and of none before. A list from before it may
 * hold a call that ended while no stream was open, an end that nobody
 * told: taken with a newer list beside it, it would paint that call as
 * running for good. Where two lists that count tell one call
 * differently, the one read last is believed.
 *
 * @param lists - Every list the reading holds, each with its moment.
 * @param openedAt - The moment the stream opened; nothing where none is open.
 * @returns The calls that run, or nothing where no list was read after the stream opened.
 */
export function runningOf<Call extends { callId: string; status: string }>(
  lists: readonly CallsAt<Call>[],
  openedAt: number | undefined,
): Call[] | undefined {
  if (openedAt === undefined) return undefined;
  const fresh = lists.filter((list) => list.at > openedAt).sort((a, b) => a.at - b.at);
  if (fresh.length === 0) return undefined;
  const told = new Map<string, Call>();
  for (const list of fresh) for (const call of list.calls) told.set(call.callId, call);
  return [...told.values()].filter((call) => call.status === 'running');
}

/** One list of calls, as a reading brought it. */
export interface ListRead {
  /** How many calls it holds. */
  length: number;
  /** How many were asked for at the most. */
  asked: number;
  /** The moment it was read, on the page's own clock. */
  at: number;
}

/**
 * THE AGENTS WHOSE CALLS A READING TOLD WHOLE: each one of whose calls
 * a list read after the stream opened holds every one. A LIST IS ASKED
 * FOR WITH A LIMIT, AND ONE AS LONG AS ITS LIMIT MAY HAVE LEFT OLDER
 * CALLS OUT, a call that still runs among them. Such a list says what
 * its newest calls did, and nothing of how many calls its agent holds:
 * taken for the whole, it would count an agent that still works on an
 * old call as holding none. The agent's own list tells its calls whole
 * where it is shorter than was asked for, and so does the namespace's,
 * which then holds every call of every agent.
 *
 * @param input.busy - The agents that held a call at the listing.
 * @param input.own - Each such agent's own list, where it was read.
 * @param input.namespace - The list of the namespace's newest calls, where it was read.
 * @param input.openedAt - The moment the stream opened; nothing where none is open.
 */
export function toldWhole(input: {
  busy: readonly string[];
  own: (agentId: string) => ListRead | undefined;
  namespace: ListRead | undefined;
  openedAt: number | undefined;
}): Set<string> {
  const { busy, own, namespace, openedAt } = input;
  const whole = new Set<string>();
  if (openedAt === undefined) return whole;
  // An answer older than the stream may hold a call whose end nobody told.
  const every = (list: ListRead | undefined): boolean =>
    list !== undefined && list.at > openedAt && list.length < list.asked;
  const everyone = every(namespace);
  for (const id of busy) if (everyone || every(own(id))) whole.add(id);
  return whole;
}

/**
 * HOW MANY CALLS AN AGENT IS SAID TO HOLD NOW. Two things tell it: the
 * listing, which is each copy's own count at the moment it was read,
 * and the stream, which knows calls one by one, the ones a reading told
 * as running and the ones that began since, and hears the end of each.
 *
 * WHERE THE STREAM KNOWS THE AGENT'S CALLS, THE COUNT IS THE STREAM'S:
 * it rises with a call that begins and falls with one that ends, to
 * none. The stream knows them where the agent's traces are kept and a
 * list read after the stream opened holds every call of the agent
 * (`toldWhole`). The listing's count is no floor there: held as one, a
 * call that ended would be counted until the plane is read again.
 *
 * WHERE THE STREAM CANNOT TELL, THE LISTING'S COUNT STANDS, still and
 * dated, as everything the reading told does: an agent whose traces are
 * off tells no stream of its calls, and before the reading was taken
 * in the stream knows nothing of the calls that began before it. More
 * is said only where the stream holds more.
 *
 * @param told - The listing's count; nothing where the listing has no line of the agent.
 * @param holding - How many calls the stream holds of the agent now.
 * @param known - Whether the stream knows the agent's calls.
 * @returns The count, or nothing where nothing tells one.
 */
export function heldNow(
  told: number | undefined,
  holding: number,
  known: boolean,
): number | undefined {
  if (known) return holding;
  return holding > 0 ? Math.max(told ?? 0, holding) : told;
}

/** Whether an agent's calls are kept, so that a reading lists them and a stream tells them. */
export function tellsItsCalls(traces: string | undefined): boolean {
  return traces === 'on' || traces === 'debug';
}
