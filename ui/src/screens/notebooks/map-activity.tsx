// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useAgents } from '../../api/queries.js';
import type { VersionSummary } from '../../gateway/types.gen.js';
import type { PlaneAgents } from '../../model/plane-agents.js';
import { packagesOf, useMapActivity } from '../map/reading.js';

type Maps = ReturnType<typeof useMapActivity> & {
  planeAgents: PlaneAgents;
  packages: ReadonlyMap<string, string>;
};
const MapActivity = createContext<Maps | undefined>(undefined);
const EMPTY: VersionSummary[] = [];

/** One stream for the rendered sheet, regardless of how many maps it contains.
 * Ordinary notebooks and the Raw editor do not subscribe. */
export function NotebookMaps({
  enabled,
  planeAgents,
  children,
}: {
  enabled: boolean;
  planeAgents: PlaneAgents;
  children: ReactNode;
}): ReactNode {
  const versions = useAgents().data?.versions ?? EMPTY;
  const packages = useMemo(
    () => packagesOf(planeAgents.agents, versions),
    [planeAgents.agents, versions],
  );
  const activity = useMapActivity(planeAgents, packages, enabled, enabled);
  return (
    <MapActivity.Provider value={{ ...activity, packages, planeAgents }}>
      {children}
    </MapActivity.Provider>
  );
}

export function useNotebookMaps(): Maps {
  const maps = useContext(MapActivity);
  if (!maps) throw new Error('A map cell needs its notebook.');
  return maps;
}
