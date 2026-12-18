// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  agentNamedIn,
  agentOfWholeId,
  DEFAULT_NAMESPACE,
  PLATFORM_NAMESPACE,
  wholeIdOf,
} from '@cernanto/package-format/browser';
import type { AgentName } from '@cernanto/package-format/browser';

import type {
  AgentEntry,
  AgentsResult,
  AuthListResult,
  CallSummary,
  HistoryEntry,
  LsResult,
  NamespaceLine,
} from '../gateway/types.gen.js';
import { screenOf } from './screens.js';

// The namespaces as the screens read them. The plane answers an agent
// by two fields, its namespace and its id as that namespace writes it,
// and a page stands in one namespace, where an id is one agent. A page
// that shows every namespace at once holds agents of one id twice: there
// each is named by its whole id, its namespace before its id, so every
// list and every join of the page still goes by one name an agent.

/** The whole id of another agent an item names, written for the item's
 * namespace. */
function whole(namespace: string, agentId: string): string {
  return wholeIdOf(agentNamedIn(namespace, agentId));
}

/** A mapping keyed by agents' ids, keyed by their whole ids. */
function wholeKeys<T>(
  namespace: string,
  mapping: Record<string, T> | undefined,
): Record<string, T> | undefined {
  if (mapping === undefined) return undefined;
  return Object.fromEntries(
    Object.entries(mapping).map(([id, held]) => [whole(namespace, id), held]),
  );
}

function wholeEntry(entry: AgentEntry): AgentEntry {
  const ns = entry.namespace;
  const usesContracts = wholeKeys(ns, entry.usesContracts);
  return {
    ...entry,
    agentId: whole(ns, entry.agentId),
    uses: entry.uses.map((id) => whole(ns, id)),
    ...(entry.links === undefined ? {} : { links: entry.links.map((id) => whole(ns, id)) }),
    ...(usesContracts === undefined ? {} : { usesContracts }),
    ...(entry.implements === undefined
      ? {}
      : {
          implements: entry.implements.map((stamp) => ({
            ...stamp,
            id: stamp.id.startsWith('openapi:') ? stamp.id : whole(ns, stamp.id),
          })),
        }),
    ...(entry.testOf === undefined ? {} : { testOf: whole(ns, entry.testOf) }),
    ...(entry.target === undefined ? {} : { target: whole(ns, entry.target) }),
  };
}

/** Why a page stands in no namespace: its address names none by its
 * form, or names one the plane does not have. */
export interface NoNamespace {
  said: string;
  why: 'form' | 'absent';
}

/**
 * The namespace a page cannot stand in, or nothing where it stands. A
 * PAGE STANDS IN A NAMESPACE THE PLANE HAS, OR IN NONE: an address
 * whose namespace is no namespace's name names none, whatever the
 * plane holds; and one that names a namespace the plane does not list
 * (a name mistyped, a namespace removed since the address was kept)
 * stands in none once the plane's list is read. The page of every
 * namespace names no one, and stands. Until the list is read nothing
 * is said: the plane itself refuses a request for a namespace it does
 * not have.
 * @param page - Where the address says the page stands.
 * @param listed - The plane's namespaces by name, nothing while they are not read.
 * @returns What the page cannot stand in and why, or nothing.
 * @example noNamespaceOf({ namespace: 'default', all: false, refused: 'Production' }, undefined); // { said: 'Production', why: 'form' }
 */
export function noNamespaceOf(
  page: { namespace: string; all: boolean; refused?: string },
  listed: readonly string[] | undefined,
): NoNamespace | undefined {
  if (page.refused !== undefined) return { said: page.refused, why: 'form' };
  if (page.all || listed === undefined || listed.includes(page.namespace)) return undefined;
  return { said: page.namespace, why: 'absent' };
}

// WHAT A PAGE KNOWS OF THE PLANE. An agent of a namespace reaches its
// own namespace and the platform's: it grants a platform agent, calls
// it, links its modules and is served by it. So a page of a namespace
// reads the two: its own agents, which its list shows, and the
// platform's beside them, which the list does not show and every other
// part of the page may ask about: the type of an agent a source
// grants, a call into a platform agent, the implementors the plane
// binds, the coding assistant's own agent. The platform's page holds
// its agents as its own, and the page of every namespace holds every
// agent, so each of the two reads the plane once.

/** Whether a page reads the platform's agents beside its own: a page
 * of one namespace that is not the platform's. A page whose address
 * names no namespace stands in none and reads nothing of any.
 * @param page - Where the page stands.
 * @returns True where the platform's agents are read beside the page's own.
 * @example readsPlatformBeside({ namespace: 'staging', all: false }); // true
 */
export function readsPlatformBeside(page: {
  namespace: string;
  all: boolean;
  refused?: string;
}): boolean {
  return !page.all && page.refused === undefined && page.namespace !== PLATFORM_NAMESPACE;
}

/** A namespace's listing with the platform's beside it: the lines of
 * both, the namespace's first; a notice each answer carries said once;
 * and the calls complete only where both read them so. What is of the
 * sample (when it was taken, since when the usage counts) is the
 * namespace's own answer's.
 * @param own - The listing of the page's namespace.
 * @param platform - The listing of the platform's namespace.
 * @returns The one listing the page lays its agents out from.
 */
export function lsBesidePlatform(own: LsResult, platform: LsResult): LsResult {
  return {
    ...own,
    agents: [...own.agents, ...platform.agents],
    metrics: own.metrics && platform.metrics,
    notices: [
      ...own.notices,
      ...platform.notices.filter((notice) => !own.notices.includes(notice)),
    ],
    callsComplete: own.callsComplete && platform.callsComplete,
  };
}

/** A namespace's agents as shipped with the platform's beside them: the
 * entries and the versions of both, the namespace's first. The plane's
 * conditions are one answer whoever asks, and the namespace's own
 * answer's are kept.
 * @param own - The agents of the page's namespace.
 * @param platform - The agents of the platform's namespace.
 * @returns The one answer the page reads its entries from.
 */
export function agentsBesidePlatform(own: AgentsResult, platform: AgentsResult): AgentsResult {
  return {
    ...own,
    agents: [...own.agents, ...platform.agents],
    versions: [...own.versions, ...platform.versions],
  };
}

/** The agents as shipped, each named by its whole id under every
 * namespace at once; as the plane answered them otherwise. */
export function wholeAgents(result: AgentsResult, all: boolean): AgentsResult {
  if (!all) return result;
  return {
    ...result,
    agents: result.agents.map(wholeEntry),
    versions: result.versions.map((version) => {
      const composition = wholeKeys(version.namespace, version.composition);
      return {
        ...version,
        agentId: whole(version.namespace, version.agentId),
        ...(composition === undefined ? {} : { composition }),
      };
    }),
  };
}

/** The listing, each line named by its whole id under every namespace
 * at once. */
export function wholeLs(result: LsResult, all: boolean): LsResult {
  if (!all) return result;
  return {
    ...result,
    agents: result.agents.map((line) => ({
      ...line,
      agentId: whole(line.namespace, line.agentId),
    })),
  };
}

/** The accounts and the asks, each agent named by its whole id under
 * every namespace at once. */
export function wholeAuth(result: AuthListResult, all: boolean): AuthListResult {
  if (!all) return result;
  return {
    accounts: result.accounts.map((account) => ({
      ...account,
      agent: whole(account.namespace, account.agent),
    })),
    asks: result.asks.map((ask) => ({
      ...ask,
      agent: whole(ask.namespace, ask.agent),
      agentId: whole(ask.namespace, ask.agentId),
    })),
  };
}

/** The history, each agent named by its whole id under every namespace
 * at once. */
export function wholeHistory(entries: HistoryEntry[], all: boolean): HistoryEntry[] {
  if (!all) return entries;
  return entries.map((entry) => ({ ...entry, agentId: whole(entry.namespace, entry.agentId) }));
}

/** The calls, each agent named by its whole id under every namespace
 * at once. */
export function wholeCalls(calls: CallSummary[], all: boolean): CallSummary[] {
  if (!all) return calls;
  return calls.map((call) => ({
    ...call,
    agentId: whole(call.namespace, call.agentId),
    ...(call.callerAgentId === undefined
      ? {}
      : { callerAgentId: whole(call.namespace, call.callerAgentId) }),
  }));
}

/** The configuration of every namespace at once, which the plane
 * answers as a mapping from each namespace to its places: one mapping,
 * each place named by its whole id. As the plane answered it otherwise. */
export function wholeConfig(
  configuration: Record<string, unknown>,
  all: boolean,
): Record<string, unknown> {
  if (!all) return configuration;
  const places: Record<string, unknown> = {};
  for (const [namespace, held] of Object.entries(configuration)) {
    if (typeof held !== 'object' || held === null) continue;
    for (const [place, mapping] of Object.entries(held)) places[whole(namespace, place)] = mapping;
  }
  return places;
}

/** The agent an id on a page names: on a page of one namespace, as that
 * namespace writes it; on a page of every namespace, by its whole id. */
export function agentOnPage(agentId: string, page: { namespace: string; all: boolean }): AgentName {
  return page.all ? agentOfWholeId(agentId) : agentNamedIn(page.namespace, agentId);
}

/** Whether an id on a page names an agent whose own page this is: one
 * of the namespace the page stands in. The page of every namespace is
 * no agent's own, and an id that names no agent is none either. */
export function ofThisPage(agentId: string, page: { namespace: string; all: boolean }): boolean {
  if (page.all || agentId === '') return false;
  const agent = agentOnPage(agentId, page);
  return agent.agentId !== '' && agent.namespace === page.namespace;
}

/** The id a page writes for the agent a whole id names. A call's id
 * begins with its agent's whole id, which is how a page reads whose
 * call it is. A page of one namespace writes its own agents by their
 * ids there and the platform's by theirs, and has no name for an agent
 * of another namespace: an id there is one of its own agents'. The
 * platform's page, and the page of every namespace, write every agent
 * by its whole id.
 * @param wholeId - A whole id, as the plane keeps it.
 * @param page - The namespace the page stands in, and whether it shows every one.
 * @returns The id as the page writes it, or nothing where the page has no name for the agent.
 * @example nameOnPage('staging/desk/router', { namespace: 'staging', all: false }); // 'desk/router'
 */
export function nameOnPage(
  wholeId: string,
  page: { namespace: string; all: boolean },
): string | undefined {
  if (page.all || page.namespace === PLATFORM_NAMESPACE) return wholeId;
  const agent = agentOfWholeId(wholeId);
  if (agent.namespace === PLATFORM_NAMESPACE) return wholeId;
  return agent.namespace === page.namespace ? agent.agentId : undefined;
}

/** What a page reads for each agent of the plane, for the ways a text
 * leads by: every agent of every namespace, each by the id the page
 * would write for it. A page of one namespace names its own agents by
 * their ids there and the platform's by theirs; the platform's own
 * page names an agent of another namespace by its whole id, as a call
 * of a platform agent does; and a page of every namespace names each
 * by its whole id.
 * @param agents - Every agent of every namespace, as the plane answers them.
 * @param page - The namespace the page stands in, and whether it shows every one.
 * @returns The ids a text of the page may name.
 */
export function namedOnPage(
  agents: readonly AgentName[],
  page: { namespace: string; all: boolean },
): Set<string> {
  const named = new Set<string>();
  for (const agent of agents) {
    if (page.all || page.namespace === PLATFORM_NAMESPACE) named.add(wholeIdOf(agent));
    else if (agent.namespace === page.namespace || agent.namespace === PLATFORM_NAMESPACE) {
      named.add(agent.agentId);
    }
  }
  return named;
}

/**
 * Whether a text of the page may name an agent of another namespace
 * than its own and the platform's: on the platform's own page and on
 * the page of every namespace. A page of one namespace names its own
 * agents and the platform's, which it reads for its own lists, so it
 * asks for the agents of no other namespace.
 * @param page - The namespace the page stands in, and whether it shows every one.
 * @returns Whether every agent of every namespace is read for the names.
 * @example namesElsewhere({ namespace: 'staging', all: false }); // false
 */
export function namesElsewhere(page: { namespace: string; all: boolean }): boolean {
  return page.all || page.namespace === PLATFORM_NAMESPACE;
}

/** The namespace the chooser offers to delete: the one the page stands
 * in, when a person made it. The plane marks the two that stand on
 * every plane, `default` and `cernanto`, and keeps them.
 * @param namespaces - The plane's namespaces, as it answers them.
 * @param standsIn - The namespace the page stands in; none on the page
 *   of every namespace.
 * @returns Its line, or undefined.
 */
export function deletableNamespace(
  namespaces: readonly NamespaceLine[],
  standsIn: string | undefined,
): NamespaceLine | undefined {
  if (standsIn === undefined) return undefined;
  const line = namespaces.find((one) => one.name === standsIn);
  if (line === undefined || line.fixed === true) return undefined;
  return line.name === DEFAULT_NAMESPACE || line.name === PLATFORM_NAMESPACE ? undefined : line;
}

/** What the chooser asks once before it deletes a namespace: its name
 * and what goes with it, its agents and the notebooks of its own, which
 * a person wrote and no other place keeps.
 * @param line - The namespace's line.
 * @param notebooks - How many notebooks of its own the namespace holds.
 * @param files - How many independent files the namespace holds.
 * @returns The question.
 */
export function deleteQuestion(line: NamespaceLine, notebooks = 0, files = 0): string {
  const held = [
    ...(line.agents === 0
      ? []
      : [`its ${String(line.agents)} ${line.agents === 1 ? 'agent' : 'agents'}`]),
    ...(notebooks === 0
      ? []
      : [`its ${String(notebooks)} ${notebooks === 1 ? 'notebook' : 'notebooks'}`]),
  ];
  if (files > 0) held.push(`its ${String(files)} workspace ${files === 1 ? 'file' : 'files'}`);
  if (held.length === 0) return `Delete ${line.name}? It holds no agents.`;
  return `Delete ${line.name} and ${held.join(' and ')}?`;
}

/**
 * The place the page of every namespace opens at, from the screen the
 * reader was on. It has no Map and no notebooks, each being of one
 * namespace, so from those it opens on its agents.
 * @param place - The screen's place, with its `#`.
 * @returns The place to open.
 * @example placeOfEveryNamespace('#/notebooks'); // '#/agents'
 */
export function placeOfEveryNamespace(place: string): string {
  return place === '#/map' || place === '#/notebooks' ? '#/agents' : place;
}

/** The namespaces as the chooser lists them: the reader's own first,
 * `default` at their head, then the platform's.
 * @param namespaces - The plane's namespaces, as it answers them.
 * @returns The reader's namespaces, and the platform's.
 */
export function chooserNamespaces(namespaces: readonly NamespaceLine[]): {
  own: NamespaceLine[];
  platform: NamespaceLine | undefined;
} {
  const own = namespaces.filter((one) => one.name !== PLATFORM_NAMESPACE);
  own.sort((a, b) =>
    a.name === DEFAULT_NAMESPACE
      ? -1
      : b.name === DEFAULT_NAMESPACE
        ? 1
        : a.name.localeCompare(b.name),
  );
  return { own, platform: namespaces.find((one) => one.name === PLATFORM_NAMESPACE) };
}

/**
 * The screen a page stands on, as the place another namespace is
 * opened at: choosing a namespace keeps the reader on the screen of the
 * rail they were on. An agent's page is the Agents screen, since an
 * agent is its namespace's own; and a path that names no screen is the
 * Agents screen too.
 * @param pathname - The path of the place the page is at, after the `#`.
 * @returns The place, with its `#`.
 * @example screenPlace('/git'); // '#/git'
 * @example screenPlace('/agents/desk/router'); // '#/agents'
 */
export function screenPlace(pathname: string): string {
  return `#/${screenOf(pathname)}`;
}
