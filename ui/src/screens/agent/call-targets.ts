// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useMemo } from 'react';

import { useAgents } from '../../api/queries.js';
import { moduleCalled, runsInside } from '../../model/plane-agents.js';
import type { PlaneAgents } from '../../model/plane-agents.js';
import { useSettings } from './settings/config.js';

/** Both call surfaces offer the same --in targets, including interfaces
 * whose default implementor is a module. */
export function useCallTargets(
  id: string,
  plane: PlaneAgents,
): {
  runs: string | undefined;
  runsIn: string[];
  bound: string | undefined;
  settingsRead: boolean;
  read: boolean;
} {
  const agent = plane.byId.get(id);
  const shipped = useAgents();
  const settings = useSettings(id, agent?.ls.type === 'interface');
  const value = settings.data?.['default'];
  const bound = typeof value === 'string' ? value : undefined;
  const runs = agent && moduleCalled(agent, bound, plane);
  const runsIn = useMemo(
    () => (runs ? runsInside(runs, plane, shipped.data?.versions ?? []) : []),
    [runs, plane, shipped.data],
  );
  return {
    runs,
    runsIn,
    bound,
    settingsRead: settings.data !== undefined,
    read: shipped.data !== undefined,
  };
}
