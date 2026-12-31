// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { NotebookSource } from '@cernanto/package-format/browser';
import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { embedded } from '../../api/connection.js';
import { cx } from '../../components/ui.js';
import { ViewSwitch } from '../../components/view-switch.js';
import { withNotebookSource } from '../../model/notebook-source.js';
import type { PlaneAgents } from '../../model/plane-agents.js';
import { withEntry } from '../../model/source.js';
import type { FileView } from '../../model/view.js';
import { NAMESPACE } from '../../state/namespace.js';
import { SourceFields } from '../agent/source/editor.js';
import type { CommandCellActs } from './sheet-cell.js';

/** The notebook owns the edit. Never create or update an agent draft here. */
export function NotebookSourceEditor({
  line,
  source,
  kind,
  planeAgents,
  acts,
}: {
  line: string;
  source: NotebookSource;
  kind: 'compile' | 'deploy';
  planeAgents: PlaneAgents;
  acts: CommandCellActs;
}): ReactNode {
  const { agentId, text } = source;
  const [view, setView] = useState<FileView>('rendered');
  const [at, setAt] = useState<number>();
  const edit = (next: string): void => {
    if (next !== text) acts.commit(withNotebookSource(line, next));
  };
  // A grant can return from the registry after another field changed.
  const current = useRef<{ text: string; edit: typeof edit } | undefined>(undefined);
  useLayoutEffect(() => {
    current.current = { text, edit };
    return () => {
      current.current = undefined;
    };
  });
  return (
    <div
      className="mt-1 rounded-md border bg-surface"
      onFocus={() => {
        acts.select();
      }}
      onMouseDown={(event) => {
        event.stopPropagation();
        acts.select();
      }}
    >
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <span className="mono min-w-0 flex-1 basis-full text-xs break-all text-ink-secondary sm:basis-0">
          {agentId}.cern.md
        </span>
        <ViewSwitch label={`Source view for ${agentId}`} view={view} onChoose={setView} />
      </div>
      {kind === 'deploy' && planeAgents.byId.has(agentId) && (
        <p className="px-4 pt-3 text-[13px] text-ink-secondary">
          This deployment replaces the current version of {agentId} in {NAMESPACE}, including
          changes made outside this notebook.
        </p>
      )}
      <div className={cx('flex min-w-0 flex-col', view === 'raw' && 'h-72')}>
        <SourceFields
          compact={embedded}
          agentId={agentId}
          text={text}
          planeAgents={planeAgents}
          raw={view === 'raw'}
          line={at}
          showLine={(number) => {
            setAt(number);
            setView('raw');
          }}
          onChange={edit}
          addEntry={(scope, name, entry) => {
            const now = current.current;
            if (now) now.edit(withEntry(now.text, scope, name, entry));
          }}
        />
      </div>
    </div>
  );
}
