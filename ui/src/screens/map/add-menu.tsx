// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { Check, FileText, SquarePen } from 'lucide-react';
import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';

import { VibeMark } from '../../components/vibe-mark.js';
import type { Picked } from '../../model/files.js';
import { partOfHolder } from '../../model/map/picture.js';
import { openVibeOn } from '../../state/vibe.js';
import { GrantField } from '../agent/source/grants.js';
import { useMapView } from './context.js';

// The field that adds, under a + that was pressed and where a pulled
// line was let go over the ground. It is the Source tab's own field,
// with its search and its kinds. Under an agent's + the two ways to a
// new agent stand before it, written here or said to the coding
// assistant, and the document the agent implements; under the + of an
// agent's tests it adds what the tests use.

/** What the field that adds does with what is picked in it. */
export interface Adding {
  /** Makes a new agent, and where an owner is named, the owner's use of it, in one act. */
  newAgent: (owner: string | undefined) => void;
  /** Adds an entry to what holds the +: an agent's use, for an
   * interface an agent that implements it, a use of an agent's tests. */
  addEntry: (holder: string, entry: string) => void;
  /** Takes files chosen on the computer for what holds the +. */
  addFiles: (holder: string, picked: Picked) => void;
  /** Names the document an agent implements: its address, or a file chosen on the computer. */
  implement: (owner: string, document: string | Picked) => void;
  /** Why an agent cannot be added to what holds the +, in words; nothing where it can. */
  refuses: (holder: string, agentId: string) => string | undefined;
  close: () => void;
}

export const AddingContext = createContext<Adding | undefined>(undefined);

const LINE =
  'flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-ink hover:bg-hover';

/** The field that adds to what holds a +: an agent, or an agent's tests. */
export function AddMenu({ owner: holder }: { owner: string }): ReactNode {
  const view = useMapView();
  const adding = useContext(AddingContext);
  const { agentId: owner, part } = partOfHolder(holder);
  const agent = view.whole.byId.get(owner);
  // Under an agent's +: what it uses, or the document it implements.
  const [document, setDocument] = useState(false);
  if (adding === undefined || agent === undefined) return null;
  const face = agent.type === 'interface';
  const refuses = (agentId: string): string | undefined => {
    const why = adding.refuses(holder, agentId);
    return why === 'granted' ? undefined : why;
  };
  const frame = (children: ReactNode): ReactNode => (
    <div
      // The keys typed here are the field's own, never the picture's, and
      // a press in it is no press on what it stands under: the
      // field is drawn outside its block, and a press still rises to it.
      className="nodrag nopan nowheel sheet w-[340px] p-1 text-left font-sans"
      onKeyDown={(event) => {
        if (event.key === 'Escape') adding.close();
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
      }}
      onDoubleClick={(event) => {
        event.stopPropagation();
      }}
    >
      {children}
    </div>
  );

  if (part === 'tests') {
    return frame(
      <div className="px-1 pt-1 pb-1.5">
        <GrantField
          kinds={['agent', 'registry', 'mcp', 'openapi', 'npm', 'file']}
          entries={[
            ...view.whole.lines
              .filter((line) => line.kind === 'tests' && line.from === owner)
              .map((line) => line.entry?.text ?? line.to),
            ...agent.testsThings.map((thing) => thing.entry),
          ]}
          planeAgents={view.planeAgents}
          self={owner}
          label={`Add a dependency for ${owner}'s tests`}
          refuses={refuses}
          autoFocus
          onAdd={(entry) => {
            adding.addEntry(holder, entry);
          }}
          onFiles={(picked) => {
            adding.addFiles(holder, picked);
          }}
        />
      </div>,
    );
  }

  return frame(
    <>
      {!face && (
        <>
          <button
            type="button"
            className={LINE}
            onClick={() => {
              adding.newAgent(owner);
            }}
          >
            <span className="flex w-7 shrink-0 items-center justify-center">
              <SquarePen size={20} strokeWidth={1.75} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span>New agent</span>
              <span className="text-xs text-ink-muted">Write its source here</span>
            </span>
          </button>
          <button
            type="button"
            className={LINE}
            onClick={() => {
              adding.close();
              // The request is about the agent the step is added to.
              openVibeOn({ agent: owner });
            }}
          >
            <span className="flex w-7 shrink-0 items-center justify-center">
              <VibeMark size={20} strokeWidth={1.75} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span>With the coding assistant</span>
              <span className="text-xs text-ink-muted">
                Describe the agent to have it written and deployed
              </span>
            </span>
          </button>
          <button
            type="button"
            aria-pressed={document}
            className={LINE}
            onClick={() => {
              setDocument(!document);
            }}
          >
            <span className="flex w-7 shrink-0 items-center justify-center">
              <FileText size={20} strokeWidth={1.75} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span>Implement an OpenAPI document</span>
              <span className="text-xs text-ink-muted">
                {agent.documents.length > 0
                  ? 'Replace the current OpenAPI document'
                  : "The agent handles the document's operations"}
              </span>
            </span>
            {document && <Check size={14} className="shrink-0 text-ink-secondary" />}
          </button>
          <div className="my-1 h-px bg-line" />
        </>
      )}
      <div className="px-1 pt-1 pb-1.5">
        {face ? (
          // An interface's own: the agent picked here implements it.
          <GrantField
            kinds={['agent']}
            entries={view.whole.lines
              .filter((line) => line.kind === 'serves' && line.from === owner)
              .map((line) => line.to)}
            planeAgents={view.planeAgents}
            self={owner}
            only={(_id, kind) => kind !== 'interface'}
            takes="an agent that can implement this interface"
            label={`Add an agent that implements ${owner}`}
            refuses={refuses}
            autoFocus
            onAdd={(entry) => {
              adding.addEntry(holder, entry);
            }}
          />
        ) : document ? (
          <GrantField
            key="document"
            kinds={['openapi']}
            entries={agent.documents.map((thing) => thing.entry)}
            planeAgents={view.planeAgents}
            self={owner}
            label={`Add the document ${owner} implements`}
            takesDocument
            autoFocus
            onAdd={(entry) => {
              adding.implement(owner, entry);
            }}
            onFiles={(picked) => {
              adding.implement(owner, picked);
            }}
          />
        ) : (
          <GrantField
            key="uses"
            kinds={['agent', 'registry', 'mcp', 'openapi', 'npm', 'file']}
            entries={[
              ...view.whole.lines
                .filter((line) => line.kind === 'uses' && line.from === owner)
                .map((line) => line.entry?.text ?? line.to),
              ...agent.things.map((thing) => thing.entry),
            ]}
            planeAgents={view.planeAgents}
            self={owner}
            label={`Add a dependency for ${owner}`}
            refuses={refuses}
            autoFocus
            onAdd={(entry) => {
              adding.addEntry(holder, entry);
            }}
            onFiles={(picked) => {
              adding.addFiles(holder, picked);
            }}
          />
        )}
      </div>
    </>,
  );
}
