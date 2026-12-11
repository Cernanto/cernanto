// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { readPackageFile } from '../api/queries.js';
import { namedFiles, sourcePlace } from '../model/files.js';
import type { PackageRecord, WaitingFile } from '../model/files.js';
import { filesOfDraft } from '../model/map/workspace.js';
import type { DraftFiles, FileReaders, SourceRead } from '../model/map/workspace.js';
import { MANIFEST } from '../model/package.js';
import { readBytes } from './files.js';
import { sha256Hex } from './sha256.js';

// WHAT A DRAFT'S SOURCE NAMES OF FILES IS READ ONE WAY, WHOEVER ASKS:
// the line of a draft under its source and the Map's button that
// deploys several drafts. Both ask the one reading, kept under one key,
// so the two never say different things of the same draft.

/** How a draft's files are read here: a package's record from the
 * plane, a chosen file's bytes from where the browser keeps them. */
const READERS: FileReaders = {
  record: async (digest) =>
    (JSON.parse(await readPackageFile(digest, MANIFEST)) as { record?: PackageRecord }).record,
  hashOfChosen: async (key) => {
    const bytes = await readBytes(key);
    return bytes === undefined ? undefined : sha256Hex(new Uint8Array(await bytes.arrayBuffer()));
  },
};

/**
 * How the files one draft names are asked for. They are read again
 * when its lines that name one, its files or its package change, and
 * EACH DRAFT IS READ BY ITSELF: a package whose record cannot be read
 * fails the reading of its own draft, and of no other.
 *
 * @param draft - The draft: its id, its source and the files chosen for it in this browser.
 * @param base - The package its agent runs; none for an agent never deployed.
 */
export function draftFilesQuery(
  draft: { id: string; text: string; files?: readonly WaitingFile[] | undefined },
  base: string | undefined,
): {
  queryKey: readonly unknown[];
  queryFn: () => Promise<DraftFiles>;
  staleTime: number;
  retry: false;
} {
  const named = namedFiles(draft.text, draft.id);
  const lines = named.map((one) => `${one.scope}:${one.entry}`).join(',');
  const waiting = (draft.files ?? []).map((file) => file.key).join(',');
  // The source's own text is weighed against its files only where a
  // line names the place the source itself stands at.
  const own = named.some((one) => one.place === sourcePlace(draft.id))
    ? sourceRead(draft.text)
    : undefined;
  return {
    queryKey: ['draft-files', `${draft.id}|${base ?? ''}|${lines}|${waiting}|${own?.sha256 ?? ''}`],
    queryFn: () => filesOfDraft(draft, base, READERS, own),
    staleTime: Infinity,
    retry: false,
  };
}

/** What a source hashes to, and its weight, as a deploy sends it. */
export function sourceRead(text: string): SourceRead {
  const bytes = new TextEncoder().encode(text);
  return { sha256: sha256Hex(bytes), size: bytes.length };
}
