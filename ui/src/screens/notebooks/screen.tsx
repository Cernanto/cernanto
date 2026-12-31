// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { Navigate, Outlet, useParams, useSearch } from '@tanstack/react-router';
import { useEffect } from 'react';
import type { ReactNode } from 'react';

import { Quiet } from '../../components/ui.js';
import { notebookSearch } from '../../app/search.js';
import {
  notebookAt,
  notebookOfPlace,
  notebookPlace,
  notebookToOpen,
} from '../../model/notebook.js';
import { useNotebookDrafts, useNotebookListHidden, useNotebooks } from '../../state/notebooks.js';
import { usePref } from '../../state/prefs.js';
import { NotebookList } from './list.js';
import { NotebookView } from './notebook.js';

// THE NOTEBOOKS SCREEN, laid out as an editor is: the list at the left,
// the notebook beside it. Nothing is chosen to see anything: the screen
// opens on the notebook its reader left in this namespace, and on the
// first of the list at a first visit. Opening a notebook runs nothing.

/** The notebook the address names, where it names one. */
function useChosen(): ReturnType<typeof notebookOfPlace> {
  const params = useParams({ strict: false });
  return notebookOfPlace(typeof params._splat === 'string' ? params._splat : undefined);
}

/** The Notebooks screen: the list, and beside it the notebook that is open. */
export function NotebooksLayout(): ReactNode {
  const chosen = useChosen();
  const [collapsed, collapse] = useNotebookListHidden();
  return (
    <div className="flex h-full min-w-0 flex-1">
      <aside
        aria-label="The notebooks"
        hidden={collapsed && !!chosen}
        className="w-[300px] max-w-full shrink-0 border-r"
      >
        <NotebookList
          chosen={chosen}
          onHide={() => {
            collapse(true);
          }}
        />
      </aside>
      <section className="flex min-w-0 flex-1">
        <Outlet />
      </section>
    </div>
  );
}

/** Where the address names no notebook: the one its reader left in this namespace, or the first of the list. */
export function NoNotebook(): ReactNode {
  const listed = useNotebooks();
  const [last] = usePref<string | null>('notebook.last', null);
  if (listed.isPending) return <Quiet className="flex-1">Reading the notebooks…</Quiet>;
  const open = notebookToOpen(listed.data ?? [], last);
  if (open === undefined) {
    return (
      <Quiet className="flex-1">
        A notebook combines Markdown and commands you can run one cell at a time. Use the plus
        button above the list to create one or import Markdown from a file or URL.
      </Quiet>
    );
  }
  return <Navigate to={notebookPlace(open.origin, open.name)} replace />;
}

/** The notebook the address names. */
export function OpenNotebook(): ReactNode {
  const chosen = useChosen();
  const at = useSearch({ strict: false, select: (search) => notebookSearch(search).at });
  const listed = useNotebooks();
  const drafts = useNotebookDrafts();
  const [, setLast] = usePref<string | null>('notebook.last', null);
  const place = chosen === undefined ? undefined : `${chosen.origin}/${chosen.name}`;
  useEffect(() => {
    if (place !== undefined) setLast(place);
  }, [place, setLast]);
  if (chosen === undefined || place === undefined) {
    return <Quiet className="flex-1">This URL doesn't specify a notebook.</Quiet>;
  }
  // Whether a copy stands in an original's place is the list's to say, which is asked for with the notebook itself.
  const edited = (drafts[place] ?? null) !== null;
  if (chosen.origin === 'release' && !edited && listed.isPending) {
    return <Quiet className="flex-1">Reading the notebooks…</Quiet>;
  }
  const open = notebookAt(chosen, listed.data ?? [], edited);
  if (open.origin !== chosen.origin || open.name !== chosen.name) {
    return (
      <Navigate
        to={notebookPlace(open.origin, open.name)}
        search={at === undefined ? {} : { at }}
        replace
      />
    );
  }
  // A notebook is opened anew when another is chosen: nothing of the one before stays on the page.
  return <NotebookView key={place} origin={chosen.origin} name={chosen.name} at={at} />;
}
