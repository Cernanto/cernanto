// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { ReactNode } from 'react';

import { Button, Quiet } from '../../../components/ui.js';
import type { VersionSummary } from '../../../gateway/types.gen.js';

/** What a tab shows where the version its address names is gone:
 * that it is, and the way to what the agent runs now. */
export function VersionGone({
  version,
  onCurrent,
}: {
  version: number;
  /** Takes the version out of the address. */
  onCurrent: () => void;
}): ReactNode {
  return (
    <Quiet>
      Version {version} of this agent is no longer on the plane.
      <span className="mt-1 block text-xs">
        A version leaves when its agent is deployed again, and what it ran leaves with it.
      </span>
      <Button small className="mt-4" onClick={onCurrent}>
        Show what the agent runs now
      </Button>
    </Quiet>
  );
}

/** The version whose package a tab reads: the active one, unless the
 * reader chose another of the agent's history. */
export function VersionChoice({
  versions,
  chosen,
  label,
  onChoose,
}: {
  versions: VersionSummary[];
  chosen: number | undefined;
  /** What the choice is of, for a screen reader. */
  label: string;
  /** Called with the version chosen, or nothing for the active one. */
  onChoose: (version: number | undefined) => void;
}): ReactNode {
  if (versions.length === 0) return null;
  return (
    <select
      aria-label={label}
      value={chosen ?? ''}
      onChange={(event) => {
        const version = Number(event.target.value);
        const active = versions.find((entry) => entry.status === 'active')?.version;
        onChoose(version === active ? undefined : version);
      }}
      className="h-7 rounded-md border border-line-strong bg-transparent px-2 text-xs text-ink-secondary"
    >
      {versions.map((entry) => (
        <option key={entry.version} value={entry.version}>
          version {entry.version}, {entry.status}
        </option>
      ))}
    </select>
  );
}
