// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  importedNotebookName,
  notebookNameTrouble,
  upgradeNotebookInputs,
} from '@cernanto/package-format/browser';
import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { ImportFiles } from '../../components/import-files.js';
import { indexFirst, notebookPlace } from '../../model/notebook.js';
import type { PreparedImport } from '../../state/imports.js';
import { keepNotebookDraft, useNotebookDrafts, useNotebooks } from '../../state/notebooks.js';
import type { NotebookDraft } from '../../state/notebooks.js';

/** Validate the whole selection before publishing any drafts, including a linked notebook. */
export function NotebookImport({
  initialUrl,
  onClose,
}: {
  initialUrl?: string;
  onClose: () => void;
}): ReactNode {
  const navigate = useNavigate();
  const listed = useNotebooks();
  const drafts = useNotebookDrafts();
  const create = (items: PreparedImport[], chosenName?: string): void => {
    if (!listed.data) throw new Error('The notebook list is unavailable. Try again.');
    const names = new Set(
      listed.data.filter((book) => book.origin === 'namespace').map((book) => book.name),
    );
    const books = items.map((item): NotebookDraft => {
      if (item.kind !== 'notebook') throw new Error('Choose a Markdown notebook.');
      const name = chosenName ?? importedNotebookName(item.file);
      const invalid = notebookNameTrouble(name);
      if (invalid) throw new Error(invalid);
      if (names.has(name) || drafts['namespace/' + name])
        throw new Error(
          `A notebook or draft named "${name}" already exists. Choose a different name.`,
        );
      names.add(name);
      return {
        origin: 'namespace',
        name,
        base: '',
        text: upgradeNotebookInputs(item.text),
        imported: true,
        ...(item.directory === undefined ? {} : { directory: item.directory }),
        at: new Date().toISOString(),
      };
    });
    const [first] = indexFirst(books);
    for (const book of books) keepNotebookDraft(book);
    onClose();
    if (first) void navigate({ to: notebookPlace(first.origin, first.name) });
  };
  return (
    <ImportFiles target="notebook" initialUrl={initialUrl} onClose={onClose} onRead={create} />
  );
}
