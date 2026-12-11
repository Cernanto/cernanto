// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { PLATFORM_NAMESPACE } from '@cernanto/package-format/browser';
import { useCallback, useMemo } from 'react';

import { useAgents } from '../../api/queries.js';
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
// from the listing and the entries every screen holds, from this
// browser's drafts, and from the sources as far as they were read.

/** The namespace as it is drawn, and what it was drawn from. */
export interface NamespacePicture {
  picture: Picture;
  /** The namespace as the plane runs it, no draft read into it: what
   * a draft that does not go leaves standing. */
  ran: Picture;
  planeAgents: PlaneAgents;
  /** The source each agent runs, where it was read. */
  sources: Map<string, string>;
  /** Whether every source was read, or could not be. */
  sourcesRead: boolean;
  /** The package each agent runs. */
  packages: Map<string, string>;
  /** The name each agent goes by on the Map. */
  names: Map<string, string>;
}

/**
 * The picture of the page's namespace.
 *
 * @param read - Whether the sources are read for it: the Map reads them, in the background; a part that only asks reads what is at hand.
 */
export function useNamespacePicture(read: boolean): NamespacePicture {
  const planeAgents = usePlaneAgents();
  const shipped = useAgents();
  // A draft that was discarded is no agent of the picture, whether or
  // not it can still be put back.
  const { drafts } = useDrafts();
  const own = useMemo(() => ownAgents(planeAgents), [planeAgents]);
  const packages = useMemo(
    () => packagesOf(own, shipped.data?.versions ?? []),
    [own, shipped.data],
  );
  const { sources, read: sourcesRead } = useSources(own, packages, read);
  const picture = useMemo(
    () =>
      pictureOf({
        agents: planeAgents.agents,
        sources,
        drafts,
        platformPage: NAMESPACE === PLATFORM_NAMESPACE,
      }),
    [planeAgents.agents, sources, drafts],
  );
  const ran = useMemo(
    () =>
      pictureOf({
        agents: planeAgents.agents,
        sources,
        drafts: NO_DRAFTS,
        platformPage: NAMESPACE === PLATFORM_NAMESPACE,
      }),
    [planeAgents.agents, sources],
  );
  const names = useMemo(
    () =>
      shortNames([
        ...picture.agents.map((agent) => agent.id),
        ...picture.absent.map((absent) => absent.id),
      ]),
    [picture],
  );
  return { picture, ran, planeAgents, sources, sourcesRead, packages, names };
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
