// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { CallSummary } from '../../gateway/types.gen.js';
import { lineOfCall } from './calls.js';
import type { Deployed, Running } from './calls.js';
import { thingLineId } from './picture.js';
import type { Picture } from './picture.js';

// ONE CALL ON THE MAP. A call that is chosen lights its route: the
// agent that made it, the agent that answered it, and every call it
// caused, down to the last. The Map still draws grants, and a route is
// what one call did on them: another call of the same function may
// take another route. The route is drawn on the grants as they stand
// now, so a call whose grant is gone has no line to be drawn on. Each
// call's time and its error are that call's own record; which
// interface a call went through is the one thing a route works out.
//
// WHERE A CALL RAN IS TOLD OF THE NAMESPACE, AND WHERE IT IS SHOWN OF
// THE PICTURE. A Map that is narrowed to some prefixes draws a part of
// the namespace: an agent outside them is a small thing under whoever
// uses it, in the full form, and nothing in the compact one. A call
// still ran on the grants of the whole namespace. So each call is
// first placed on the namespace's own picture, and that place is then
// looked for on what the Map draws: its line, the small thing the line
// is drawn as, or nothing, and then it is said that the call left the
// ticked prefixes, never that an agent of the namespace is a platform
// agent or somebody outside it.

/** A call with the calls it caused, as the plane tells them. */
export interface CallTree {
  call: CallSummary;
  children: CallTree[];
}

/** Why a call is on no line of the Map. */
export type OffMap =
  /** A platform agent answered it, which the compact form does not draw. */
  | 'platform'
  /** No grant of today leads from its caller to the agent that answered. */
  | 'grant'
  /** Nobody of the namespace made it. */
  | 'outside'
  /** It ran on a grant of the namespace that leaves the ticked prefixes, or lies outside them. */
  | 'prefix';

/** Where a call of a route is shown. */
export type HopPlace =
  /** On the line from its caller to the agent that answered: the plane's own word. */
  | { on: 'line'; lines: string[]; worked: false; things?: string[] }
  /** On lines that are worked out: through an interface, or on a grant the call does not name. */
  | { on: 'line'; lines: string[]; worked: true; through: string | undefined; things?: string[] }
  /** On the line to a thing under its caller: a platform agent, or an
   * agent outside the ticked prefixes, in the full form. */
  | { on: 'thing'; thing: string }
  /** On no line of the Map. */
  | { on: 'none'; why: OffMap };

/** One call of a route. */
export interface Hop {
  /** Its place in the order the calls began, from one. */
  order: number;
  call: CallSummary;
  place: HopPlace;
}

/** What a line of the Map carries of a route. */
export interface RouteLine {
  /** The places of the calls that ran on it. */
  orders: number[];
  /** How long they took together. */
  ms: number;
  failed: boolean;
  worked: boolean;
  /** Whether the line carries the calls' label: the line onward from an interface carries none. */
  labelled: boolean;
}

/** A call's route. */
export interface Route {
  hops: Hop[];
  /** What the route lights: its agents, its lines and its things. */
  lit: Set<string>;
  lines: Map<string, RouteLine>;
}

/**
 * The route of a call.
 *
 * @param tree - The call with the calls it caused, as far as they were read.
 * @param picture - The namespace as it is drawn: whole, or narrowed to some prefixes.
 * @param deployed - Each agent of the Map as the plane runs it.
 * @param running - The versions that run and what ran before.
 * @param full - Whether the Map draws what an agent uses that is no agent.
 * @param whole - The namespace's own picture, which a call's place is told of; the drawn one where nothing narrows it.
 */
export function routeOf(
  tree: CallTree,
  picture: Picture,
  deployed: ReadonlyMap<string, Deployed>,
  running: Running,
  full: boolean,
  whole: Picture = picture,
): Route {
  const calls: CallSummary[] = [];
  const walk = (at: CallTree): void => {
    calls.push(at.call);
    for (const child of at.children) walk(child);
  };
  walk(tree);
  // The order the calls began; of two that began at one moment, the
  // one the walk met first, which is the one that caused the other.
  const order = calls
    .map((call, met) => ({ call, met }))
    .sort((a, b) => a.call.at.localeCompare(b.call.at) || a.met - b.met);
  const lit = new Set<string>();
  const lines = new Map<string, RouteLine>();
  const hops = order.map(({ call }, index): Hop => {
    const place = shownOn(ranOn(call, whole, deployed, running), call, picture, whole, full);
    if (picture.byId.has(call.agentId)) lit.add(call.agentId);
    if (call.callerAgentId !== undefined && picture.byId.has(call.callerAgentId)) {
      lit.add(call.callerAgentId);
    }
    if (place.on === 'thing') lit.add(place.thing).add(thingLineId(place.thing));
    if (place.on === 'line') for (const thing of place.things ?? []) lit.add(thing);
    const drawn =
      place.on === 'thing' ? [thingLineId(place.thing)] : place.on === 'line' ? place.lines : [];
    drawn.forEach((id, at) => {
      lit.add(id);
      const held = lines.get(id) ?? {
        orders: [],
        ms: 0,
        failed: false,
        worked: false,
        labelled: false,
      };
      held.orders.push(index + 1);
      held.ms += call.durationMs;
      held.failed ||= call.status === 'error';
      held.worked ||= place.on === 'line' && place.worked;
      // The label stands on the call's first line: from its caller.
      held.labelled ||= at === 0;
      lines.set(id, held);
    });
    if (place.on === 'line' && place.worked && place.through !== undefined) lit.add(place.through);
    return { order: index + 1, call, place };
  });
  return { hops, lit, lines };
}

/** Where a call ran in the namespace, whatever the Map draws of it. */
type Ran =
  | { on: 'line'; lines: string[]; worked: false }
  | { on: 'line'; lines: string[]; worked: true; through: string | undefined }
  /** On a platform agent that its caller uses: a small thing of the caller. */
  | { on: 'thing'; thing: string }
  | { on: 'none'; why: 'grant' | 'outside' };

/**
 * Where a call ran, told of the namespace's own picture.
 *
 * @param call - The call.
 * @param whole - The namespace's own picture.
 * @param deployed - Each agent of the Map as the plane runs it.
 * @param running - The versions that run and what ran before.
 */
function ranOn(
  call: CallSummary,
  whole: Picture,
  deployed: ReadonlyMap<string, Deployed>,
  running: Running,
): Ran {
  const caller = call.callerAgentId === undefined ? undefined : whole.byId.get(call.callerAgentId);
  if (caller === undefined) return { on: 'none', why: 'outside' };
  if (!whole.byId.has(call.agentId)) {
    // No agent of the namespace: a platform agent hangs under its user.
    const thing = caller.things.find(
      (one) => (one.kind === 'platform' || one.kind === 'agent') && one.entry === call.agentId,
    );
    return thing === undefined ? { on: 'none', why: 'grant' } : { on: 'thing', thing: thing.id };
  }
  const told = lineOfCall(call, deployed, running);
  const granted = (id: string): boolean => whole.lines.some((line) => line.id === id);
  switch (told.how) {
    case 'word':
      return granted(told.lines[0])
        ? { on: 'line', lines: told.lines, worked: false }
        : { on: 'none', why: 'grant' };
    case 'worked':
      return told.lines.every(granted)
        ? { on: 'line', lines: told.lines, worked: true, through: told.through }
        : { on: 'none', why: 'grant' };
    case 'either':
    case 'before': {
      // The call does not say which grant it used, or ran under a
      // package that runs no more: it is drawn where a grant of today
      // leads, the direct one first, and said to be worked out.
      const [first, second] = told.lines;
      if (first === undefined || !granted(first)) return { on: 'none', why: 'grant' };
      const direct = first === `${caller.id} > ${call.agentId}`;
      if (direct) return { on: 'line', lines: [first], worked: true, through: undefined };
      if (second === undefined || !granted(second)) return { on: 'none', why: 'grant' };
      return {
        on: 'line',
        lines: [first, second],
        worked: true,
        through: first.slice(caller.id.length + 3),
      };
    }
    case 'none':
    case 'outside':
      return { on: 'none', why: 'grant' };
  }
}

/**
 * Where the Map shows a call that ran somewhere in the namespace: on
 * what it draws of that place. A line of the namespace is a line of
 * the Map, or the small thing a line that leaves the ticked prefixes
 * is drawn as, in the full form; and where the Map draws neither, the
 * call is on no line of it, and is said to have left the prefixes.
 *
 * @param ran - Where the call ran in the namespace.
 * @param call - The call.
 * @param picture - The namespace as it is drawn.
 * @param whole - The namespace's own picture.
 * @param full - Whether the Map draws the small things of every agent.
 */
function shownOn(
  ran: Ran,
  call: CallSummary,
  picture: Picture,
  whole: Picture,
  full: boolean,
): HopPlace {
  if (ran.on === 'none') return ran;
  if (ran.on === 'thing') {
    const drawn = call.callerAgentId !== undefined && picture.byId.has(call.callerAgentId);
    if (!drawn) return { on: 'none', why: 'prefix' };
    return full ? ran : { on: 'none', why: 'platform' };
  }
  /** What the Map draws of a line of the namespace: the line, or the small thing it is drawn as. */
  const drawnAs = (id: string): { line: string } | { thing: string } | undefined => {
    if (picture.lines.some((line) => line.id === id)) return { line: id };
    if (!full) return undefined;
    const line = whole.lines.find((one) => one.id === id);
    const thing =
      line === undefined
        ? undefined
        : picture.byId
            .get(line.from)
            ?.things.find((one) => one.kind === 'agent' && one.entry === line.to);
    return thing === undefined ? undefined : { thing: thing.id };
  };
  const shown = ran.lines.map(drawnAs);
  const all = shown.filter((one) => one !== undefined);
  if (all.length < shown.length) return { on: 'none', why: 'prefix' };
  const things = all.flatMap((one) => ('thing' in one ? [one.thing] : []));
  if (things.length === 0) return ran;
  // The one line of a call, drawn as a small thing, is that thing's own.
  const [only] = things;
  if (only !== undefined && all.length === 1) return { on: 'thing', thing: only };
  return {
    ...ran,
    lines: all.map((one) => ('thing' in one ? thingLineId(one.thing) : one.line)),
    things,
  };
}

/**
 * The words that say why the call that is open ran on no line of the
 * Map, as a part of a sentence. Each is said of the call itself: a call
 * that an agent of the namespace made is never said to have come from
 * outside it.
 *
 * @param why - Why the call is on no line.
 * @example noLineWords('prefix'); // 'it ran outside the ticked prefixes'
 */
export function noLineWords(why: OffMap): string {
  if (why === 'platform') return 'a platform agent answered it, which this form does not draw';
  if (why === 'outside') return 'it was called from outside the namespace';
  if (why === 'prefix') return 'it ran outside the ticked prefixes';
  return 'no grant leads from its caller to it now';
}

/** The words that say why a call is on no line of the Map. */
export function offMapWords(why: OffMap): string {
  if (why === 'platform') return 'a platform agent, not drawn in this form';
  if (why === 'outside') return 'called from outside the namespace';
  if (why === 'prefix') return 'outside the ticked prefixes';
  return 'no grant leads there now';
}
