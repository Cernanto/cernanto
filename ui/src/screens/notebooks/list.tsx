// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  notebookNameTrouble,
  notebookTitle,
  notebookDescription,
} from '@cernanto/package-format/browser';
import { Link, useNavigate } from '@tanstack/react-router';
import { House } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { wordsOf } from '../../api/plane.js';
import { AddFileMenu } from '../../components/import-files.js';
import { NotebookImport } from './import.js';
import { Button, cx, Field, Quiet, Sheet, Tag } from '../../components/ui.js';
import { indexFirst, NOTEBOOK_INDEX, notebookPlace } from '../../model/notebook.js';
import type { ListedNotebook, Origin } from '../../model/notebook.js';
import { keepNotebookDraft, useNotebookDrafts, useNotebooks } from '../../state/notebooks.js';
import type { NotebookDraft } from '../../state/notebooks.js';
import { NAMESPACE } from '../../state/namespace.js';

// THE LIST OF THE NOTEBOOKS OF THE NAMESPACE THE PAGE STANDS IN: its own,
// and in `default` the ones that came with Cernanto before them, one
// notebook under each name. A notebook is its title, and its description
// on a line of its own under it. What was loaded or begun in this browser
// and is not saved yet stands among them, and says so: in the namespace
// it was begun in, and in no other.

/** The text a new notebook begins as. */
function startText(title: string): string {
  return `# ${title}\n\nWhat this notebook shows.\n\n\`\`\`\n$ cernanto \n\`\`\`\n`;
}

/** One entry of the list, as the plane holds it or as this browser's draft begins it. */
interface Entry {
  origin: Origin;
  name: string;
  title: string;
  description?: string | undefined;
  /** This browser keeps a draft of it that is not saved: the notebook itself, or an edit of it. */
  drafted: boolean;
  /** The plane holds none of it yet. */
  unsaved: boolean;
}

/** The list of the notebooks. */
export function NotebookList({
  chosen,
}: {
  chosen: { origin: Origin; name: string } | undefined;
}): ReactNode {
  const navigate = useNavigate();
  const listed = useNotebooks();
  const drafts = useNotebookDrafts();
  const [importing, setImporting] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');

  const entries = useMemo<Entry[]>(() => {
    const held: ListedNotebook[] = listed.data ?? [];
    const drafted = new Map<string, NotebookDraft>();
    // The family is answered by what follows its word: `origin/name`.
    for (const [key, draft] of Object.entries(drafts)) {
      if (draft !== null) drafted.set(key, draft);
    }
    const out: Entry[] = held.map((one) => ({
      origin: one.origin,
      name: one.name,
      title: one.title,
      description: one.description,
      drafted: drafted.has(`${one.origin}/${one.name}`),
      unsaved: false,
    }));
    for (const [key, draft] of drafted) {
      if (held.some((one) => `${one.origin}/${one.name}` === key)) continue;
      out.push({
        origin: draft.origin,
        name: draft.name,
        title: notebookTitle(draft.text) ?? draft.name,
        description: notebookDescription(draft.text),
        drafted: true,
        unsaved: true,
      });
    }
    return indexFirst(out);
  }, [listed.data, drafts]);

  const begin = (draft: NotebookDraft): void => {
    keepNotebookDraft(draft);
    void navigate({ to: notebookPlace(draft.origin, draft.name) });
  };

  const refusedName = naming ? notebookNameTrouble(name) : undefined;
  const taken = entries.some((one) => one.origin === 'namespace' && one.name === name);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">Notebooks</h2>
        <AddFileMenu
          target="notebook"
          onNew={() => {
            setName('');
            setNaming(true);
          }}
          onImport={() => {
            setImporting(true);
          }}
        />
        {importing && (
          <NotebookImport
            onClose={() => {
              setImporting(false);
            }}
          />
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {listed.isPending && <Quiet>Reading the notebooks…</Quiet>}
        {listed.isError && <Quiet>{wordsOf(listed.error)}</Quiet>}
        {!listed.isPending && entries.length === 0 && (
          <Quiet>
            Use the plus above to write a notebook or import Markdown from a file or URL.
          </Quiet>
        )}
        <ul>
          {entries.map((entry, position) => {
            const here = chosen?.origin === entry.origin && chosen.name === entry.name;
            const index = position === 0 && entry.name === NOTEBOOK_INDEX;
            return (
              <li key={`${entry.origin}/${entry.name}`}>
                <Link
                  to={notebookPlace(entry.origin, entry.name)}
                  aria-current={here ? 'page' : undefined}
                  className={cx(
                    'block border-b px-4 py-3 transition-colors duration-150',
                    here ? 'bg-chosen' : 'hover:bg-hover',
                  )}
                >
                  <div className="flex items-center gap-2">
                    {index && (
                      <House aria-hidden="true" size={16} className="shrink-0 text-accent" />
                    )}
                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">
                      {entry.title}
                    </span>
                    {index && (
                      <span className="shrink-0 rounded-sm bg-black px-1.5 text-[10px] leading-[18px] font-semibold tracking-wider text-white uppercase ring-1 ring-white/15">
                        Index
                      </span>
                    )}
                    {entry.drafted && (
                      <Tag
                        title={
                          entry.unsaved
                            ? 'Kept in this browser, not saved'
                            : 'An edit kept in this browser, not saved'
                        }
                      >
                        Draft
                      </Tag>
                    )}
                  </div>
                  {entry.description !== undefined && (
                    <p className="mt-1 line-clamp-3 text-[13px] leading-snug text-ink-secondary">
                      {entry.description}
                    </p>
                  )}
                  <p className="mono mt-1 truncate text-[11px] text-ink-muted">{entry.name}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <Sheet
        open={naming}
        onOpenChange={(open) => {
          if (!open) setNaming(false);
        }}
        title="A new notebook"
        description={`It is kept in this browser, for the namespace ${NAMESPACE}, until you save it. Saved, the namespace holds it for everyone.`}
        width={440}
      >
        <div className="flex flex-col gap-3">
          <Field
            aria-label="The notebook's name"
            placeholder="refunds, or team/refunds"
            value={name}
            spellCheck={false}
            className="mono"
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
          {name !== '' && refusedName !== undefined && (
            <p className="text-xs text-ink-secondary">{refusedName}</p>
          )}
          {taken && (
            <p className="text-xs text-ink-secondary">
              The namespace holds a notebook of that name.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              look="quiet"
              onClick={() => {
                setNaming(false);
              }}
            >
              Cancel
            </Button>
            <Button
              look="main"
              disabled={name === '' || refusedName !== undefined || taken}
              onClick={() => {
                setNaming(false);
                const title = name.slice(name.lastIndexOf('/') + 1).replace(/-/g, ' ');
                begin({
                  origin: 'namespace',
                  name,
                  base: '',
                  text: startText(title.charAt(0).toUpperCase() + title.slice(1)),
                  at: new Date().toISOString(),
                });
              }}
            >
              Begin
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
