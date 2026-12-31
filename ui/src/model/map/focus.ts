// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { AgentMapResult, MapAgent as Node } from '../../gateway/types.gen.js';
import { kindOfEntry, pictureOf } from './picture.js';
import type { Granted, PictureInput } from './picture.js';
import { narrowedTo } from './prefix.js';
import type { Narrowed } from './prefix.js';

/** A map answer supplies membership, resources and edges. Opening a neighbor
 * adds one more answer to the same drawing, without following any other edges. */
export function mapData(graphs: readonly AgentMapResult[]) {
  const nodes = new Map<string, Node>();
  const grants = new Map<string, Granted>();
  const grant = (id: string): Granted => {
    const existing = grants.get(id);
    if (existing) return existing;
    const value: Granted = {
      read: false,
      type: undefined,
      uses: [],
      implements: [],
      testsUses: [],
      testsMocks: [],
      testsSection: undefined,
    };
    grants.set(id, value);
    return value;
  };
  for (const graph of graphs) {
    for (const node of graph.agents) {
      if (!nodes.has(node.agentId) || graph.agent === node.agentId) nodes.set(node.agentId, node);
      const row = grant(node.agentId);
      row.type = node.type;
      // The server lists resources on nodes, and agent-to-agent grants as
      // edges. Test metadata belongs to the source's owner alone.
      for (const value of node.uses)
        if (kindOfEntry(value) !== 'agent' && !row.uses.includes(value)) row.uses.push(value);
      for (const value of node.implements)
        if (kindOfEntry(value) !== 'agent' && !row.implements.includes(value))
          row.implements.push(value);
      if (node.tests) {
        row.testsSection = true;
        row.testsMocks = node.tests.mocks;
        for (const value of node.tests.uses)
          if (kindOfEntry(value) !== 'agent' && !row.testsUses.includes(value))
            row.testsUses.push(value);
      }
    }
    for (const edge of graph.edges) {
      const row = grant(edge.from);
      const targets =
        edge.kind === 'tests'
          ? row.testsUses
          : edge.kind === 'implements'
            ? row.implements
            : row.uses;
      if (!targets.includes(edge.to)) targets.push(edge.to);
    }
  }
  return { nodes, grants };
}

/** Use the listing for status and live counts. Only the returned nodes
 * become blocks. Other endpoints are icons or counts at the boundary. */
export function focusedMap(
  agents: PictureInput['agents'],
  graphs: readonly AgentMapResult[],
): Narrowed & {
  maps: ReadonlyMap<string, Node>;
} {
  const { nodes, grants } = mapData(graphs);
  const listed = agents.map((agent) =>
    agent.platform && nodes.has(agent.id) ? { ...agent, platform: false } : agent,
  );
  const whole = pictureOf({
    agents: listed,
    grants,
    sources: new Map(),
    drafts: {},
    platformPage: graphs[0]?.namespace === 'cernanto',
  });
  return { ...narrowedTo(whole, nodes), maps: nodes };
}
