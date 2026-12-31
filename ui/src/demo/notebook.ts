// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  notebookDescription,
  notebookRevisionSubject,
  notebookTitle,
} from '@cernanto/package-format/browser';
import type { Notebook } from '../gateway/types.gen.js';

/** Generate the same metadata for bundled lessons, project imports and browser saves. */
export function notebookDocument(
  origin: Notebook['origin'],
  name: string,
  text: string,
  hash: (text: string) => string,
): Notebook {
  const description = notebookDescription(text);
  return {
    origin,
    name,
    title: notebookTitle(text) ?? name,
    ...(description === undefined ? {} : { description }),
    revision: hash(notebookRevisionSubject({ origin, name, text: hash(text) })),
    text,
  };
}
