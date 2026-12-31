// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useEffect } from 'react';
import type { ReactNode } from 'react';

import type { Helps } from '../../components/call-form/command-field.js';
import { CallForm } from '../../components/call-form/form.js';
import { editCall } from '../../model/call-form.js';
import type { Call } from '../../model/call-form.js';
import { BY_ITSELF } from '../../model/plane-agents.js';
import type { PlaneAgents } from '../../model/plane-agents.js';
import { useCallTargets } from '../agent/call-targets.js';
import type { CommandCellActs } from './sheet-cell.js';

export interface NotebookHelps extends Helps {
  planeAgents: PlaneAgents;
}

/** A notebook stores its function, target and file references in Markdown. */
export function NotebookCall({
  line,
  call,
  header,
  helps,
  acts,
  files,
  compact,
}: {
  line: string;
  call: Call;
  header: ReactNode;
  helps: NotebookHelps;
  acts: CommandCellActs;
  files: readonly string[];
  compact: boolean;
}): ReactNode {
  const functions = helps.functionsOf(call.agent);
  const askFor = helps.askFor;
  useEffect(() => {
    if (functions === undefined) askFor(call.agent);
  }, [functions, call.agent, askFor]);
  const { runs, runsIn: places, read } = useCallTargets(call.agent, helps.planeAgents);
  const target = call.in ?? BY_ITSELF;
  const cards = functions?.flatMap((f) => (f.card ? [f.card] : [])) ?? [];
  const card = cards.find((f) => f.name === call.fn);
  return (
    <div
      onMouseDown={(event) => {
        // Selecting a cell can rewrap its command before the click lands.
        if ((event.target as HTMLElement).closest('button, iframe')) event.stopPropagation();
      }}
      onFocus={(event) => {
        if ((event.target as HTMLElement).matches('input,textarea,select')) acts.select();
      }}
    >
      <CallForm
        key={call.agent + ' ' + call.fn}
        line={line}
        pending={functions === undefined}
        commandHeader={header}
        compact={compact}
        card={card}
        cards={cards}
        edit={acts.commit}
        upload={acts.upload}
        beginAttachment={acts.beginAttachment}
        disabled={acts.attaching}
        paths={acts.ready ? files : undefined}
        inside={
          runs
            ? {
                agents: places,
                chosen: places.includes(target) ? target : undefined,
                left: places.includes(target) ? undefined : call.in,
                read,
                onChoose: (id) => {
                  acts.commit(editCall(line, { inside: id === BY_ITSELF ? undefined : id }));
                },
              }
            : undefined
        }
      />
    </div>
  );
}
