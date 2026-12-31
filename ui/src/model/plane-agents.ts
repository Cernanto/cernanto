// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { agentOfWholeId, PLATFORM_NAMESPACE } from '@cernanto/package-format/browser';
import { keepPreviousData, useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';

import { plane, unwrap } from '../api/plane.js';
import { useAgents, useAuth, useEveryAgent, useLs } from '../api/queries.js';
import * as gateway from '../gateway/sdk.gen.js';
import type { AgentAsk, AgentEntry, LsLine, VersionSummary } from '../gateway/types.gen.js';
import { ALL_NAMESPACES, NAMESPACE } from '../state/namespace.js';
import { isPlatform } from './agent.js';
import { namedOnPage, nameOnPage, namesElsewhere } from './namespaces.js';

/** One agent as the screens draw it: its line of the listing, its entry
 * as shipped, and the asks that wait for a person on it. */
export interface PlaneAgent {
  id: string;
  ls: LsLine;
  /** The entry as shipped, once the plane was read. */
  entry: AgentEntry | undefined;
  asks: AgentAsk[];
  platform: boolean;
  /** One of the pair a compile proves an agent with: its test form, or its tester. */
  pair: boolean;
  /** The module this agent is, started by itself: a service that links
   * the module and has no function of its own. */
  standaloneOf: string | undefined;
  /** The moment of its newest call, when the plane holds one. */
  lastCallAt: string | undefined;
}

/** How long after its last call an agent counts as active. */
const ACTIVE_MS = 60_000;

/** Whether an agent is active: it holds a call now, or the plane holds
 * a call of it made within the last minute before the listing. */
export function isActive(agent: PlaneAgent, sampledAt: string): boolean {
  if ((agent.ls.incomingActive ?? 0) > 0 || (agent.ls.outgoingActive ?? 0) > 0) return true;
  if (agent.lastCallAt === undefined) return false;
  return Date.parse(sampledAt) - Date.parse(agent.lastCallAt) < ACTIVE_MS;
}

/**
 * The moment of each agent's newest call. The listing does not answer
 * it, so it is read from the agent's own calls, one small asking an
 * agent, made again only when the listing shows that the agent's calls
 * moved. The platform's own agents are not asked: they answer every
 * request the screen itself makes.
 */
function useLastCalls(lines: LsLine[]): { moments: Map<string, string>; read: boolean } {
  const asked = useMemo(
    () => lines.filter((line) => !isPlatform(line.agentId) && (line.incomingTotal ?? 0) > 0),
    [lines],
  );
  const results = useQueries({
    queries: asked.map((line) => ({
      queryKey: ['last-call', line.agentId, line.incomingTotal ?? 0] as const,
      queryFn: async (): Promise<string | null> => {
        // On the page of every namespace a line is named by its whole id,
        // and its calls are asked in its own namespace.
        const named = ALL_NAMESPACES ? agentOfWholeId(line.agentId) : undefined;
        const calls = unwrap(
          await gateway.calls({
            client: plane,
            query:
              named === undefined
                ? { agent: line.agentId, limit: 1 }
                : { agent: named.agentId, namespace: named.namespace, limit: 1 },
          }),
          `the calls of ${line.agentId}`,
        ).calls;
        return calls[0]?.at ?? null;
      },
      staleTime: Infinity,
      placeholderData: keepPreviousData,
      retry: false,
    })),
  });
  const stamp = results.map((result) => result.data ?? '').join('|');
  const read = results.every((result) => !result.isPending);
  return useMemo(() => {
    const moments = new Map<string, string>();
    asked.forEach((line, index) => {
      const at = results[index]?.data;
      if (typeof at === 'string') moments.set(line.agentId, at);
    });
    return { moments, read };
    // The results' own identity changes at every render; their moments say when to read them again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, stamp, read]);
}

/** The plane's agents as the screens draw it, and when the plane was asked. */
export interface PlaneAgents {
  agents: PlaneAgent[];
  byId: Map<string, PlaneAgent>;
  sampledAt: string | undefined;
  usageSince: string | undefined;
  notices: string[];
  loading: boolean;
  /** Whether the plane's listing was read. Where it was not, no agent is
   * listed, and that says nothing of which agents the plane holds. */
  read: boolean;
  /** Whether any reading of the plane this window holds names an agent
   * under an id: its listing, or its agents as shipped. The two are
   * asked apart, so one may name an agent the other, read before it or
   * not read again, does not. */
  occupied: (agentId: string) => boolean;
  /** Whether every agent's newest call was read, so that the order by
   * activity is the one that will stand. */
  callsRead: boolean;
  error: unknown;
}

/** The plane's agents: the listing, the entries as shipped and the asks, laid over each other by id. */
export function usePlaneAgents(refreshOnMount = false): PlaneAgents {
  const ls = useLs(refreshOnMount);
  const shipped = useAgents(refreshOnMount);
  const auth = useAuth();
  const lines = ls.data?.agents;
  const lastCalls = useLastCalls(lines ?? NO_LINES);
  return useMemo(() => {
    const shippedById = new Map(
      (shipped.data?.agents ?? []).map((entry) => [entry.agentId, entry]),
    );
    const asks = auth.data?.asks ?? [];
    const agents = (lines ?? []).map((line): PlaneAgent => {
      const shippedEntry = shippedById.get(line.agentId);
      return {
        id: line.agentId,
        ls: line,
        entry: shippedEntry,
        asks: asks.filter((ask) => ask.agent === line.agentId),
        // A platform agent shown beside the reader's own; on the page of
        // the platform's namespace its agents are the page's own.
        platform: isPlatform(line.agentId) && (ALL_NAMESPACES || NAMESPACE !== PLATFORM_NAMESPACE),
        pair: shippedEntry?.form === 'test' || shippedEntry?.form === 'tester',
        standaloneOf: shippedEntry?.form === 'standalone' ? shippedEntry.target : undefined,
        lastCallAt: lastCalls.moments.get(line.agentId),
      };
    });
    const byId = new Map(agents.map((agent) => [agent.id, agent]));
    return {
      agents,
      byId,
      sampledAt: ls.data?.sampledAt,
      usageSince: ls.data?.usageSince,
      notices: ls.data?.notices ?? [],
      loading: ls.isPending,
      read: ls.data !== undefined,
      occupied: (agentId) => byId.has(agentId) || shippedById.has(agentId),
      callsRead: !ls.isPending && lastCalls.read,
      error: ls.data === undefined ? ls.error : null,
    };
  }, [lines, shipped.data, auth.data, lastCalls, ls.data, ls.isPending, ls.error]);
}

const NO_LINES: LsLine[] = [];

/**
 * The agents whose AI cost a page adds up: its own. A page of a
 * namespace reads the platform's agents beside its own, and what the
 * platform's agents cost is no cost of that namespace, so it is left
 * out there and counted on the platform's own page; the page of every
 * namespace adds every agent's. An interface's line is its
 * implementors' figures added up, so it is left out everywhere.
 * @param agents - The page's agents, the platform's flagged.
 * @param all - Whether the page shows every namespace at once.
 * @returns The agents that carry a cost of the page's own.
 * @example pricedOnPage(planeAgents.agents, false).reduce((sum, agent) => sum + (agent.ls.costUsd ?? 0), 0);
 */
export function pricedOnPage(agents: readonly PlaneAgent[], all: boolean): PlaneAgent[] {
  return agents.filter(
    (agent) =>
      agent.ls.type !== 'interface' && agent.ls.costUsd !== undefined && (all || !agent.platform),
  );
}

/** What a delete's window holds of the agent it asks about: its id, and
 * the life it stood under when the window first showed it. */
export interface DeleteAsked {
  id: string;
  life: string;
}

/**
 * What a delete's window holds after one more look at the agent. THE
 * WINDOW ASKS ABOUT THE AGENT IT FIRST SHOWED: what it holds it keeps,
 * whatever the plane says under that id since, so the removal its
 * reader confirms names the life they were asked about, a forced one
 * as the first, and an agent deployed under the id while the window
 * stood open is another agent, which the plane then leaves as it is. A
 * window that holds nothing yet takes the agent as it stands, once its
 * entry says the life it stands under; until then it holds nothing,
 * and nothing is removed on its word.
 *
 * @param held - What the window holds, nothing before it showed an agent whose life is known.
 * @param agent - The agent as the page reads it now.
 * @returns What the window holds from here on.
 * @example deleteAsked(undefined, agent); // { id: 'desk/router', life: 'l-1' }
 */
export function deleteAsked(
  held: DeleteAsked | undefined,
  agent: Pick<PlaneAgent, 'id' | 'entry'>,
): DeleteAsked | undefined {
  if (held !== undefined) return held;
  const life = agent.entry?.life;
  return life === undefined ? undefined : { id: agent.id, life };
}

/**
 * The agents a text of the page may name, each by the id the page
 * writes for it: the page's own agents, and beside them the ones a text
 * leads to in another namespace. A page of one namespace names the
 * platform's agents its own agents call; the platform's page names the
 * agents of every namespace, which call its own. A way to one of them
 * opens the agent's page in its own namespace.
 *
 * @param planeAgents - The page's own agents, as the screens draw them.
 * @returns The ids a text may name.
 */
export function useNamedAgents(planeAgents: Pick<PlaneAgents, 'byId'>): ReadonlySet<string> {
  // EVERY AGENT OF EVERY NAMESPACE IS ASKED FOR ONLY WHERE A TEXT MAY NAME ONE OF ANOTHER NAMESPACE. A
  // page of one namespace names its own agents and the platform's, and holds both already: the whole
  // plane's agents are megabytes on a plane of many namespaces, and no id of them would be a name here.
  const page = { namespace: NAMESPACE, all: ALL_NAMESPACES };
  const every = useEveryAgent(namesElsewhere(page));
  return useMemo(() => {
    const named = new Set(planeAgents.byId.keys());
    for (const id of namedOnPage(every.data?.agents ?? [], page)) named.add(id);
    return named;
    // The page is of the window: it stands in one namespace for as long as it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planeAgents.byId, every.data]);
}

/** Whether the page holds an agent of the reader's own: one that is no platform agent and no half of a test's pair. */
export function holdsOwnAgent(planeAgents: Pick<PlaneAgents, 'agents'>): boolean {
  return planeAgents.agents.some((agent) => !agent.platform && !agent.pair);
}

/**
 * The agent the Agents screen opens where an address names none: the
 * one the reader had open last, while the plane still holds it, or else
 * the first of their own as the list stands by activity, the one called
 * most lately. None on a plane that holds no agent of the reader's.
 *
 * @param last - The id the browser kept of the agent open last; null where it kept none.
 */
export function agentToOpen(
  planeAgents: Pick<PlaneAgents, 'agents' | 'byId'>,
  last: string | null | undefined,
): string | undefined {
  if (last !== null && last !== undefined && planeAgents.byId.has(last)) return last;
  const own = planeAgents.agents.filter((agent) => !agent.platform && !agent.pair);
  const [first] = own.sort((a, b) => {
    if (a.lastCallAt !== undefined && b.lastCallAt !== undefined) {
      return b.lastCallAt.localeCompare(a.lastCallAt) || a.id.localeCompare(b.id);
    }
    if (a.lastCallAt !== undefined) return -1;
    if (b.lastCallAt !== undefined) return 1;
    return a.id.localeCompare(b.id);
  });
  return first?.id;
}

/** The agents that use an agent: the plane's "uses" turned round. */
export function usersOf(agentId: string, planeAgents: PlaneAgents): string[] {
  return planeAgents.agents
    .filter((agent) => agent.entry?.uses.includes(agentId) === true && !agent.pair)
    .map((agent) => agent.id);
}

/**
 * Where a module's call runs when it names no agent: by itself, in the
 * module's standalone agent, which the plane starts at that call when
 * the module is not started. It stands for the choice among the
 * agents' ids: an agent's id is a path and never reads so.
 */
export const BY_ITSELF = ':itself';

/**
 * The places a call of a module runs, as the plane judges one: by
 * itself, first, and then the agents the module runs inside, the
 * plane's agents whose newest version composes it and that take a
 * call. A compile's pair is the compile's own and is none of them,
 * told by its form and never by its name. The module's standalone agent
 * is none of them either: it is where the module runs by itself, which
 * the first of the places already says. A module that is itself a
 * compile's test form is never started by itself, the plane refusing
 * it, so by itself is no place of its: it runs inside its pair alone.
 *
 * @param moduleId - The module.
 * @param planeAgents - The plane's agents as the screens draw it.
 * @param versions - Every version the plane lists, of every agent.
 * @returns By itself, where the module may run so, then the agents' ids, sorted.
 */
export function runsInside(
  moduleId: string,
  planeAgents: Pick<PlaneAgents, 'agents' | 'byId'>,
  versions: readonly Pick<VersionSummary, 'agentId' | 'version' | 'composition'>[],
): string[] {
  const newest = new Map<string, Pick<VersionSummary, 'agentId' | 'version' | 'composition'>>();
  for (const version of versions) {
    const held = newest.get(version.agentId);
    if (held === undefined || version.version > held.version) {
      newest.set(version.agentId, version);
    }
  }
  // An agent that left the plane keeps a version for the moments it
  // takes to drain, and takes no call.
  const composing = [...newest.values()]
    .filter((version) => version.composition?.[moduleId] !== undefined)
    .map((version) => version.agentId)
    .filter((id) => {
      const agent = planeAgents.byId.get(id);
      return agent !== undefined && agent.ls.type !== 'worker' && !agent.pair;
    })
    .sort((a, b) => a.localeCompare(b));
  const alone = standaloneOf(moduleId, planeAgents);
  const inside = composing.filter((id) => id !== alone);
  return planeAgents.byId.get(moduleId)?.pair === true ? inside : [BY_ITSELF, ...inside];
}

/**
 * The module a call of an agent runs, whose function is called where the
 * module runs: the agent itself when it is a module; for an interface,
 * the implementor the plane binds to it, its setting `default`, when
 * that implementor is a module on the plane. None for any other agent:
 * its call is its own.
 *
 * @param agent - The agent the box calls.
 * @param bound - For an interface, the implementor its `default` names; none where none is set or it was not read yet.
 * @param planeAgents - The plane's agents as the screens draw it.
 * @returns The module's id, or nothing.
 */
export function moduleCalled(
  agent: Pick<PlaneAgent, 'id' | 'ls'>,
  bound: string | undefined,
  planeAgents: Pick<PlaneAgents, 'byId'>,
): string | undefined {
  if (agent.ls.type === 'module') return agent.id;
  if (agent.ls.type !== 'interface' || bound === undefined) return undefined;
  return planeAgents.byId.get(bound)?.ls.type === 'module' ? bound : undefined;
}

/**
 * The agent a call of a module ran inside, which the cli's `--in` names
 * to make the same call again. A module has no copy of its own: the
 * request of its call was held by the agent it ran inside, and a call's
 * id begins with that agent's whole id, which the page reads back to
 * the id it writes for the agent. None for a call of an agent
 * that is no module, and none where the id begins with no agent of the
 * plane. None for a call the module ran by itself, in its standalone
 * agent: the same call is made again by naming no agent, which runs it
 * by itself.
 *
 * @param call - The call: its id and the agent it is a call of.
 * @param planeAgents - The plane's agents as the screens draw it.
 * @param page - The namespace the page stands in, and whether it shows every one.
 * @returns The agent's id, or nothing.
 */
export function ranInside(
  call: { callId: string; agentId: string },
  planeAgents: Pick<PlaneAgents, 'agents' | 'byId'>,
  page: { namespace: string; all: boolean } = { namespace: NAMESPACE, all: ALL_NAMESPACES },
): string | undefined {
  if (planeAgents.byId.get(call.agentId)?.ls.type !== 'module') return undefined;
  const whole = call.callId.slice(0, Math.max(0, call.callId.indexOf(':')));
  const head = whole === '' ? undefined : nameOnPage(whole, page);
  if (head === undefined || head === call.agentId) return undefined;
  if (standaloneOf(call.agentId, planeAgents) === head) return undefined;
  return planeAgents.byId.has(head) ? head : undefined;
}

/**
 * The agent the cli's `--in` names for a call an agent answered under a
 * module's name, read on that agent's own page: the agent itself, where
 * it links the module as any agent does; and none where it is the
 * module's standalone agent, told by its entry, since the call ran the
 * module by itself and is made again by naming no agent, whether the
 * standalone agent still stands by then or not.
 *
 * @param agentId - The agent whose page shows the call.
 * @param moduleId - The module whose function the agent answered.
 * @param planeAgents - The plane's agents as the screens draw it.
 * @returns The agent's id, or nothing for a call by itself.
 */
export function insideOfLinked(
  agentId: string,
  moduleId: string,
  planeAgents: Pick<PlaneAgents, 'byId'>,
): string | undefined {
  return planeAgents.byId.get(agentId)?.standaloneOf === moduleId ? undefined : agentId;
}

/** A module's standalone agent, while the module is started by itself. */
export function standaloneOf(
  moduleId: string,
  planeAgents: Pick<PlaneAgents, 'agents'>,
): string | undefined {
  return planeAgents.agents.find((agent) => agent.standaloneOf === moduleId)?.id;
}
