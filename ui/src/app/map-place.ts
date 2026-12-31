// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { wholeIdOf } from '@cernanto/package-format/browser';
import { defaultStringifySearch } from '@tanstack/react-router';

import { holderOf, kindOfEntry, lineId } from '../model/map/picture.js';
import type { MapThing } from '../model/map/picture.js';
import { agentOnPage, nameOnPage } from '../model/namespaces.js';
import type { Chosen } from '../model/map/spotlight.js';
import { patched } from './search.js';
import type { AgentSearch, MapSearch, Patch } from './search.js';

// The source editor and call view also run inside the Map. Translate between the Map selection
// and the agent page's URL here so those components can use the same navigation on both
// screens.
//
// The Map holds no tab: what an agent's page shows on its tabs is that
// page's, and the Map's column is where an agent is written. A call
// that is open on the Map is the call that is chosen: its route is lit,
// and what it was opened from stands behind it, to come back to.

/** What is chosen on the Map, as its address says it. */
export function chosenOf(search: MapSearch): Chosen | undefined {
  if (search.call !== undefined) return { kind: 'call', id: search.call };
  return behindCall(search);
}

/** What stands behind a call that is open: what it was opened from, and
 * what is chosen once it is closed. What an agent's tests use, and the
 * document it implements, are chosen as the connection from what holds
 * them to their entry. */
export function behindCall(search: MapSearch): Exclude<Chosen, { kind: 'call' }> | undefined {
  const agent = search.agent;
  if (agent === undefined) return undefined;
  if (search.part === 'tests') {
    if (search.uses !== undefined) {
      return { kind: 'line', id: lineId(holderOf(agent, 'tests'), search.uses) };
    }
    return { kind: 'tests', id: agent };
  }
  if (search.uses !== undefined) return { kind: 'line', id: lineId(agent, search.uses) };
  if (search.servedBy !== undefined) return { kind: 'line', id: lineId(agent, search.servedBy) };
  if (search.implements !== undefined) {
    return { kind: 'line', id: lineId(holderOf(agent, 'serves'), search.implements) };
  }
  return { kind: 'agent', id: agent };
}

/** What narrows the picture whatever is chosen: the filter that is pressed. */
function kept(search: MapSearch): MapSearch {
  return patched<MapSearch>({}, { filter: search.filter, prefix: search.prefix });
}

/**
 * What is open of the agent chosen on the Map, as the agent's own parts
 * read it.
 *
 * @param search - The Map's address.
 * @returns The page its source is written on, and the call that is open, in the agents' page's words.
 */
export function openOnMap(search: MapSearch): AgentSearch {
  return patched<AgentSearch>({ tab: 'source' }, { call: search.call });
}

/**
 * The Map's address once an agent is opened on it: its block is chosen.
 *
 * @param previous - The Map's address as it stands.
 * @param agentId - The agent to open.
 * @param open - What is to be open of it, in the agents' page's words: of them the Map holds the call.
 */
export function onMap(
  previous: MapSearch,
  agentId: string,
  open: AgentSearch | undefined,
): MapSearch {
  return patched<MapSearch>(kept(previous), { agent: agentId, call: open?.call });
}

/**
 * Keep the Map selection while a panel opens a call. Closing the call should reveal the same
 * connection.
 * @param previous - The Map's address as it stands.
 * @param change - The change, in the agents' page's words.
 */
export function patchedOnMap(previous: MapSearch, change: Patch<AgentSearch>): MapSearch {
  return 'call' in change ? patched<MapSearch>(previous, { call: change.call }) : previous;
}

/** What can be chosen on the picture, as a press names it. */
export type Choice =
  | { kind: 'agent'; id: string }
  | { kind: 'line'; from: string; to: string; serves: boolean }
  | { kind: 'tests'; id: string }
  | { kind: 'thing'; thing: Pick<MapThing, 'owner' | 'part' | 'entry'> }
  | { kind: 'call'; id: string };

/**
 * The Map's address once something is chosen on the picture, or let go.
 * The filter that is pressed stays.
 *
 * @param previous - The Map's address as it stands.
 * @param chosen - An agent, a connection by its two ends, an agent's tests, what an agent or its tests hold by its entry, a call; nothing lets go.
 */
export function chosenOnMap(previous: MapSearch, chosen: Choice | undefined): MapSearch {
  const base = kept(previous);
  if (chosen === undefined) return base;
  switch (chosen.kind) {
    case 'agent':
      return { ...base, agent: chosen.id };
    case 'line':
      return chosen.serves
        ? { ...base, agent: chosen.from, servedBy: chosen.to }
        : { ...base, agent: chosen.from, uses: chosen.to };
    case 'tests':
      return { ...base, agent: chosen.id, part: 'tests' };
    case 'thing': {
      const { owner, part, entry } = chosen.thing;
      if (part === 'tests') return { ...base, agent: owner, part: 'tests', uses: entry };
      if (part === 'serves') return { ...base, agent: owner, implements: entry };
      return { ...base, agent: owner, uses: entry };
    }
    case 'call':
      // The call lies over what it was opened from.
      return { ...previous, call: chosen.id };
  }
}

/**
 * Open a cross-namespace agent in its own Map. Rewrite every agent ID for the destination page.
 * The platform page uses full IDs, while an agent's own namespace uses local IDs. Leave grant
 * entries that refer to files and other resources unchanged. Drop the previous namespace's
 * prefix filters.
 * @param search - The Map's address as the page it stands on reads it.
 * @param from - The page it stands on.
 * @param to - The namespace it is opened in.
 * @returns The address for that namespace's page; an end it has no name for is let go.
 * @example mapSearchIn({ agent: 'staging/desk/router' }, { namespace: 'cernanto', all: false }, 'staging'); // { agent: 'desk/router' }
 */
export function mapSearchIn(
  search: MapSearch,
  from: { namespace: string; all: boolean },
  to: string,
): MapSearch {
  const there = { namespace: to, all: false };
  /** An agent's id as the page it opens in writes it; nothing where that page has no name for it. */
  const agent = (id: string | undefined): string | undefined =>
    id === undefined ? undefined : nameOnPage(wholeIdOf(agentOnPage(id, from)), there);
  /** An end of a connection: an agent, or an entry that is none. */
  const end = (entry: string | undefined): string | undefined =>
    entry === undefined || kindOfEntry(entry) !== 'agent' ? entry : agent(entry);
  return patched<MapSearch>(
    {},
    {
      filter: search.filter,
      call: search.call,
      agent: agent(search.agent),
      part: search.part,
      uses: end(search.uses),
      servedBy: agent(search.servedBy),
      implements: end(search.implements),
    },
  );
}

/**
 * The Map's place in an address made by hand, where the page leads to
 * another namespace and so opens afresh: after the `#`, the Map's path
 * and what narrows it, written by the router's own writer of a search,
 * so that a text which reads as a number or a word of JSON comes back
 * as the text it was.
 *
 * @param search - What the Map's address says.
 * @param mark - The mark after it, said once; none where there is none.
 * @returns The place, with its `#`.
 * @example mapPlace({ prefix: 'git' }); // '#/map?prefix=git'
 */
export function mapPlace(search: MapSearch, mark = ''): string {
  return `#/map${defaultStringifySearch(search)}${mark === '' ? '' : `#${mark}`}`;
}
