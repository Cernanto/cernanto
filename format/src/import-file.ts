// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { fileURL } from './call-arguments.js';

export type ImportKind = 'notebook' | 'source' | 'package';
export type ImportTarget = 'notebook' | 'agent';

/** Classify the actual filename, checking the compound agent suffix before Markdown. */
export function importKind(file: string): ImportKind | undefined {
  if (/[\\/\p{Cc}]/u.test(file)) return undefined;
  if (/^.+\.cern\.md$/i.test(file)) return 'source';
  if (/^.+\.cern$/i.test(file)) return 'package';
  if (/^.+\.(?:md|markdown)$/i.test(file)) return 'notebook';
  return undefined;
}

/** Parse the public link without contacting its server. The platform checks the destination. */
export function importAddress(
  input: string,
  target: ImportTarget,
): { url: string; file: string; kind: ImportKind } {
  const url = fileURL(input.trim());
  if (!url || /[\r\n]/.test(input)) throw new Error('Enter an HTTP or HTTPS file URL.');
  let file: string;
  try {
    file = decodeURIComponent(url.pathname.split('/').pop() ?? '');
  } catch {
    throw new Error('Invalid filename in URL.');
  }
  const kind = importKind(file);
  if (!kind || (kind === 'notebook') !== (target === 'notebook')) {
    throw new Error(
      target === 'agent'
        ? 'Choose a .cern.md source or a .cern package.'
        : 'Choose a .md or .markdown notebook.',
    );
  }
  if (kind === 'package' && url.protocol !== 'https:')
    throw new Error('Use HTTPS for a compiled .cern package.');
  url.hash = '';
  return { url: url.href, file, kind };
}

/** A portable notebook name derived from a single imported filename. */
export function importedNotebookName(file: string): string {
  return (
    file
      .toLowerCase()
      .replace(/\.(?:md|markdown)$/i, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'notebook'
  );
}
