// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { PLATFORM_NAMESPACE } from '@cernanto/package-format/browser';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { mapData } from '../../model/map/focus.js';
import { covers, prefixesOf, prefixRows } from '../../model/map/prefix.js';
import { mapQuery, useAgents } from '../../api/queries.js';
import { circleOf, circleWords } from '../../model/map/loops.js';
import { shortNames } from '../../model/map/names.js';
import { pictureOf } from '../../model/map/picture.js';
import type { Picture } from '../../model/map/picture.js';
import { usePlaneAgents } from '../../model/plane-agents.js';
import type { PlaneAgents } from '../../model/plane-agents.js';
import { useDrafts } from '../../state/drafts.js';
import { NAMESPACE } from '../../state/namespace.js';
import { ownAgents, packagesOf, useSources } from './reading.js';

// THE PICTURE OF THE PAGE'S NAMESPACE, as every part that asks of it
// reads it: the Map itself, and the field that grants, which asks
// whether an entry would close a circle among the sources. It is read
// from the map endpoint, the listing of running agents and local drafts.
// A grant field outside the Map reads the listing and source files from the cache.

/** The namespace as it is drawn, and what it was drawn from. */
export interface NamespacePicture {
  picture: Picture;
  selection: ReadonlyMap<string, unknown> | undefined;
  mapError: unknown;
  /** The namespace as the plane runs it, no draft read into it: what
   * a draft that does not go leaves standing. */
  ran: Picture;
  planeAgents: PlaneAgents;
  /** The source each agent runs, where it was read. */
  sources: Map<string, string>;
  /** Whether the map and the sources needed for draft comparisons have settled. */
  sourcesRead: boolean;
  /** The package each agent runs. */
  packages: Map<string, string>;
  /** The name each agent goes by on the Map. */
  names: Map<string, string>;
}

/**
 * The picture of the page's namespace.
 *
 * @param read - Fetch a graph and sources for edited agents on the Map. Other screens use the cache.
 */
export function useNamespacePicture(
  read: boolean,
  prefix?: string,
  selected?: string,
): NamespacePicture {
  // A deployment from the CLI or another client can change the agent
  // list while this tab is open. Read membership and the graph together.
  const planeAgents = usePlaneAgents(read);
  const shipped = useAgents();
  // A draft that was discarded is no agent of the picture, whether or
  // not it can still be put back.
  const { drafts } = useDrafts();
  const own = useMemo(() => ownAgents(planeAgents), [planeAgents]);
  const packages = useMemo(
    () => packagesOf(own, shipped.data?.versions ?? []),
    [own, shipped.data],
  );
  // Drafts can introduce IDs and edges the plane cannot select. Overlay those
  // locally on a full graph. An explicitly selected outsider also stays visible.
  const edited = useMemo(() => own.filter(({ id }) => drafts[id] !== undefined), [own, drafts]);
  const prefixes = useMemo(
    () => prefixesOf(prefix, prefixRows(own.map(({ id }) => id))),
    [prefix, own],
  );
  const overlay =
    Object.keys(drafts).length > 0 || (selected !== undefined && !covers(prefixes, selected));
  const scoped = !overlay && prefixes.length > 0;
  const graph = useQuery({
    ...mapQuery({ prefixes: scoped ? prefixes : [] }),
    enabled: read,
    refetchOnMount: 'always',
  });
  const data = useMemo(() => (graph.data ? mapData([graph.data]) : undefined), [graph.data]);
  const { sources, read: editsRead } = useSources(read ? edited : own, packages, read);
  const sourcesRead = !read || (!graph.isPending && editsRead);
  const grants = read ? data?.grants : undefined;
  const picture = useMemo(
    () =>
      pictureOf({
        agents: planeAgents.agents,
        grants,
        sources,
        drafts,
        platformPage: NAMESPACE === PLATFORM_NAMESPACE,
      }),
    [planeAgents.agents, grants, sources, drafts],
  );
  const ran = useMemo(
    () =>
      pictureOf({
        agents: planeAgents.agents,
        grants,
        sources,
        drafts: NO_DRAFTS,
        platformPage: NAMESPACE === PLATFORM_NAMESPACE,
      }),
    [planeAgents.agents, grants, sources],
  );
  const names = useMemo(
    () =>
      shortNames([
        ...picture.agents.map((agent) => agent.id),
        ...picture.absent.map((absent) => absent.id),
      ]),
    [picture],
  );
  return {
    picture,
    ran,
    planeAgents,
    sources,
    sourcesRead,
    packages,
    names,
    selection: read && !overlay ? data?.nodes : undefined,
    mapError: graph.error,
  };
}

const NO_DRAFTS = {};

/**
 * Why granting an agent to another would close a circle among the
 * sources, which the compile refuses: asked of what a compile reads an
 * agent as depending on, the agents it uses, the interfaces it
 * implements and the agents its tests use, never of the picture.
 *
 * @param self - The agent whose source is edited.
 * @returns For an agent's id, the circle in words, or nothing where the entry closes none.
 */
export function useCircleRefusal(self: string): (agentId: string) => string | undefined {
  const { picture, names } = useNamespacePicture(false);
  return useCallback(
    (agentId: string) => {
      if (!picture.byId.has(agentId) || !picture.byId.has(self)) return undefined;
      const circle = circleOf(self, agentId, (id) => picture.byId.get(id)?.needs ?? []);
      return circle === undefined || circle.length < 3
        ? undefined
        : circleWords(circle, (id) => names.get(id) ?? id);
    },
    [picture, names, self],
  );
}
