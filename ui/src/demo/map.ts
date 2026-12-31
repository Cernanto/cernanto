// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  AGENT_PATH_PATTERN,
  agentMap,
  isPlatformAgent,
  parseSourceLabels,
  PLATFORM_NAMESPACE,
} from '@cernanto/package-format/browser';
import type { AgentMapResult, MapAgent, MapEdge } from '../gateway/types.gen.js';
import { idOfEntry, kindOfEntry, covers } from '../shared/agents.js';
import { entry } from './deploy.js';
import { decode, packageById, packageFile, Refusal, spaceOf } from './model.js';
import type { Catalog, Workspace } from './model.js';

/** Validate the offline gateway's ls and map selectors. */
export function demoSelection(query: URLSearchParams) {
  const agent = query.get('agent') ?? undefined;
  const prefixes = [...new Set(query.getAll('prefix'))];
  if (query.has('allNamespaces') || (agent !== undefined && prefixes.length))
    throw new Refusal('Choose one namespace and either one agent or a list of prefixes.');
  if (
    [...prefixes, ...(agent === undefined ? [] : [agent])].some(
      (id) => !AGENT_PATH_PATTERN.test(id),
    )
  )
    throw new Refusal('Give a valid agent ID or prefix.');
  return { agent, prefixes };
}

/** The offline site has no plane. Answer the same map requests from the
 * packages deployed in this browser, including the reader's edits. */
export async function demoMap(
  w: Workspace,
  cat: Catalog,
  namespace: string,
  query: URLSearchParams,
): Promise<AgentMapResult> {
  const { agent, prefixes } = demoSelection(query);
  const deployed = (name: string) =>
    Object.entries(spaceOf(w, name).agents).map(([id, d]) => ({
      ...entry(w, cat, name, id, d),
      origin: d.origin,
    }));
  const own = deployed(namespace);
  const pool = namespace === PLATFORM_NAMESPACE ? own : [...own, ...deployed(PLATFORM_NAMESPACE)];
  const direct = new Map(pool.map((row) => [row.agentId, agentMap(row, pool)]));
  const center = agent === undefined ? undefined : direct.get(agent);
  if (agent !== undefined && !center) throw new Refusal('No agent called ' + agent + '.', 404);
  for (const prefix of prefixes)
    if (!pool.some((row) => covers([prefix], row.agentId)))
      throw new Refusal('No agents under ' + prefix + '.', 404);
  const nearby = center
    ? new Set([
        center.agentId,
        ...center.usedBy,
        ...center.uses,
        ...center.links,
        ...center.implements,
        ...center.implementedBy,
      ])
    : undefined;
  const selected = pool
    .filter(({ agentId: id, namespace: ns }) => {
      if (nearby && center)
        return nearby.has(id) && (ns === namespace || isPlatformAgent(center.agentId));
      return prefixes.length ? covers(prefixes, id) : ns === namespace;
    })
    .sort((a, b) => a.agentId.localeCompare(b.agentId));
  const inside = new Set(selected.map((row) => row.agentId));
  const agents = await Promise.all(
    selected.map(async (row): Promise<MapAgent> => {
      const { agentId, digest, description } = row;
      const read = agent === undefined || agentId === agent;
      const source = read
        ? decode(
            await packageFile(packageById(cat, row.origin), 'agent.cern.md', w.variants[digest]),
          )
        : undefined;
      const node = agentMap(row, pool, [], source);
      const tests = source === undefined ? undefined : parseSourceLabels(source).tests;
      const shown = (ids: string[]) => ids.filter((id) => read || id === agent).sort();
      return {
        namespace: row.namespace,
        agentId,
        digest,
        type: node.type,
        ...(description ? { description } : {}),
        uses: shown(node.uses),
        links: shown(node.links),
        implements: shown(node.implements),
        usedBy: shown(node.usedBy),
        implementedBy: shown(node.implementedBy),
        composedInto: shown(node.composedInto),
        ...(tests ? { tests: { uses: tests.uses, mocks: tests.mocks } } : {}),
      };
    }),
  );
  const edges: MapEdge[] = [];
  function connect(from: string, to: string, kind: MapEdge['kind']) {
    if (kindOfEntry(to) !== 'agent') return;
    if (agent !== undefined ? from !== agent && to !== agent : !inside.has(from) && !inside.has(to))
      return;
    const outside = !inside.has(from) ? 'from' : !inside.has(to) ? 'to' : undefined;
    edges.push({ from, to, kind, ...(outside ? { outside } : {}) });
  }
  for (const [from, node] of direct)
    for (const kind of ['uses', 'links', 'implements'] as const) {
      for (const to of node[kind]) connect(from, to, kind);
    }
  if (agent === undefined)
    for (const node of agents) {
      for (const grant of node.tests?.uses ?? [])
        if (kindOfEntry(grant) === 'agent' && idOfEntry(grant) !== node.agentId)
          connect(node.agentId, idOfEntry(grant), 'tests');
    }
  edges.sort(
    (a, b) =>
      a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.kind.localeCompare(b.kind),
  );
  return { namespace, ...(agent === undefined ? {} : { agent }), prefixes, agents, edges };
}
