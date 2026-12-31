// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { publishRun, resumeRun, storagePrefix } from '../api/connection.js';
import {
  commandOfLine,
  parseNotebook,
  fileURL,
  notebookFolder,
  notebookTitle,
  workspaceFileTrouble,
  upgradeNotebookInputs,
} from '@cernanto/package-format/browser';
import type { WorkspaceFile } from '../gateway/types.gen.js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { createContext, useCallback } from 'react';

import { afterFirstReads, PlaneError, plane, planeFirst, unwrap } from '../api/plane.js';
import { queryClient, notebookKeys } from '../api/queries.js';
import * as gateway from '../gateway/sdk.gen.js';
import { afterReload, isOpen, listShown, notebookToOpen } from '../model/notebook.js';
import type { ListedNotebook, Origin, ReadNotebook, Run } from '../model/notebook.js';
import { base64Of, dropBytes, filesNamedBy, readBytes } from './files.js';
import {
  getPref,
  prefKept,
  prefKeys,
  prefsOfEveryNamespace,
  setPref,
  usePref,
  usePrefKept,
  usePrefs,
} from './prefs.js';
import { sha256Hex } from './sha256.js';
import { useMedia } from './media.js';

// A 300px list leaves no room for a notebook on a phone. Opening it
// there must not change the user's desktop layout.
export function useNotebookListHidden() {
  const compact = useMedia('(max-width: 767px)');
  return usePref(compact ? 'notebook.listHidden.mobile' : 'notebook.listHidden', compact);
}

// THE NOTEBOOKS AS THE PAGE KEEPS THEM. The plane keeps the notebooks
// themselves, and answers them to every browser: this module asks it.
// The browser keeps what is one person's own: the edit that is not
// saved yet, which is a draft as a source's is, and what a window did
// with a notebook, its run. A run is kept under an id of its own and is
// one window's: the window holds it by the browser's own lock, so a
// copied tab begins a run of its own and two windows never write one
// over the other.

export { notebookKeys } from '../api/queries.js';

/** The client a read leaves by: the page's own, or the one of a screen's first reads. */
type Asked = typeof plane;

/** How the notebooks of the page's namespace are asked: one asking under one key, whoever reads it. */
function listQuery(client: Asked): {
  queryKey: readonly ['notebooks'];
  queryFn: () => Promise<ListedNotebook[]>;
  staleTime: number;
} {
  return {
    queryKey: notebookKeys.list,
    queryFn: async () => unwrap(await gateway.notebooks({ client }), 'the notebooks'),
    staleTime: 15_000,
  };
}

/** How one notebook is asked whole, the same way. */
function oneQuery(
  client: Asked,
  origin: Origin,
  name: string,
): {
  queryKey: readonly ['notebook', Origin, string];
  queryFn: () => Promise<ReadNotebook | null>;
  staleTime: number;
} {
  return {
    queryKey: notebookKeys.one(origin, name),
    queryFn: () => readNotebook(origin, name, client),
    staleTime: 15_000,
  };
}

/**
 * The notebooks of the page's namespace, as their list shows them: one
 * under each name, its own and in `default` the ones that came with
 * Cernanto before them.
 * @param enabled - Whether they are asked for now; a screen that needs them only at a press says false until then.
 */
export function useNotebooks(enabled = true): UseQueryResult<ListedNotebook[]> {
  return useQuery({ ...listQuery(plane), enabled, select: listShown });
}

/**
 * Asks for what the Notebooks screen shows first, as the address is
 * read and before anything is drawn: the namespace's notebooks, and the
 * notebook that opens, which is the one the address names or, where it
 * names none, the one the list leads to. THE SCREEN'S OWN READS LEAVE
 * FIRST, AND ALONE: the seam holds the page's other requests until these
 * two have answered, so they are answered in the milliseconds they take
 * and never beside the reads of the whole plane that every page makes
 * for its bar. The screen then reads the same askings, under the same
 * keys, and finds them answered.
 * @param named - The notebook the address names, where it names one.
 * @param last - What the browser kept of the notebook open last in this namespace, for an address that names none.
 */
export function askNotebooksEarly(
  named: { origin: Origin; name: string } | undefined,
  last?: string | null,
): void {
  const list = queryClient.query(listQuery(planeFirst));
  const one =
    named === undefined
      ? list.then((listed) => {
          const open = notebookToOpen(listed, last);
          return open === undefined
            ? null
            : queryClient.query(oneQuery(planeFirst, open.origin, open.name));
        })
      : queryClient.query(oneQuery(planeFirst, named.origin, named.name));
  // A read that fails here is told by the screen, which asks under the same key.
  afterFirstReads(Promise.all([list, one]));
}

/** Reads one notebook whole; null where the plane holds none under that name. */
export async function readNotebook(
  origin: Origin,
  name: string,
  client: Asked = plane,
): Promise<ReadNotebook | null> {
  const result = await gateway.notebook({ client, query: { origin, name } });
  if (result.response?.status === 404) return null;
  const book = unwrap(result, `the notebook ${name}`);
  return { ...book, text: upgradeNotebookInputs(book.text) };
}

/** One notebook whole, as the plane holds it now. */
export function useNotebook(
  origin: Origin | undefined,
  name: string | undefined,
): UseQueryResult<ReadNotebook | null> {
  return useQuery({
    ...oneQuery(plane, origin ?? 'release', name ?? ''),
    enabled: origin !== undefined && name !== undefined,
  });
}

/** The workspace inventory is independent of all notebook revisions. */
export function useWorkspaceFiles(enabled = true): UseQueryResult<WorkspaceFile[]> {
  return useQuery({
    queryKey: notebookKeys.files,
    enabled,
    queryFn: async () => unwrap(await gateway.workspaceFiles({ client: plane }), 'workspace files'),
    staleTime: 15_000,
  });
}

/** Preview and execution both resolve a file on demand. Never fetch a URL on import. */
export async function readInputFile(path: string, signal?: AbortSignal): Promise<Uint8Array> {
  signal?.throwIfAborted();
  const url = fileURL(path);
  if (!url) {
    const trouble = workspaceFileTrouble(path);
    if (trouble) throw new Error(trouble);
  }
  const blob = url
    ? unwrap(
        await gateway.remoteFile({
          client: plane,
          body: { url: url.href },
          parseAs: 'blob',
          ...(signal ? { signal } : {}),
        }),
        'the remote file',
      )
    : unwrap(
        await gateway.workspaceFile({
          client: plane,
          query: { path },
          parseAs: 'blob',
          ...(signal ? { signal } : {}),
        }),
        path,
      );
  return new Uint8Array(await blob.arrayBuffer());
}

/** Create a file without silently replacing the contents used by other calls. */
async function writeWorkspaceFile(path: string, file: Blob): Promise<string> {
  const trouble = workspaceFileTrouble(path);
  if (trouble) throw new Error(trouble);
  if (file.size > 64 * 1024 * 1024) throw new Error('Choose a file of at most 64 MiB.');
  const saved = unwrap(
    await gateway.workspaceFileWrite({
      client: plane,
      body: { path, bytes: await base64Of(file) },
    }),
    'file upload',
  );
  queryClient.setQueryData<WorkspaceFile[]>(notebookKeys.files, (before) => [
    ...(before ?? []).filter((f) => f.path !== path),
    saved,
  ]);
  void queryClient.invalidateQueries({ queryKey: notebookKeys.files });
  void queryClient.invalidateQueries({ queryKey: notebookKeys.previews });
  void queryClient.invalidateQueries({ queryKey: ['git'] });
  return saved.path;
}

/** Place uploads next to their Markdown and keep existing paths intact. */
export async function uploadInputFile(name: string, file: File): Promise<string> {
  if (file.size > 64 * 1024 * 1024) throw new Error('Choose a file of at most 64 MiB.');
  const folder = notebookFolder(name);
  const dot = file.name.lastIndexOf('.');
  const stem = dot > 0 ? file.name.slice(0, dot) : file.name;
  const suffix = dot > 0 ? file.name.slice(dot) : '';
  const key = notebookKeys.files;
  let known = queryClient.getQueryData<WorkspaceFile[]>(key) ?? [];
  let path = folder + file.name;
  if (suffix === '.md' && workspaceFileTrouble(path)) path = folder + stem + '.input.md';
  if (/\.cern(?:\.md)?$/i.test(file.name)) throw new Error('Choose a data file.');
  const existing = known.find((f) => f.path === path);
  const hash =
    existing && existing.size === file.size
      ? sha256Hex(new Uint8Array(await file.arrayBuffer()))
      : undefined;
  // The list is only a naming hint. Verify a match at the server, even
  // if it was listed a moment ago. Do not shadow a release file.
  if (existing?.origin === 'release' && existing.sha256 === hash) {
    if (sha256Hex(await readInputFile(path)) === hash) return path;
  } else if (!existing || existing.sha256 === hash) {
    try {
      return await writeWorkspaceFile(path, file);
    } catch (error) {
      if (!(error instanceof PlaneError) || ![400, 409].includes(error.status)) throw error;
      const fresh = unwrap(await gateway.workspaceFiles({ client: plane }), 'workspace files');
      queryClient.setQueryData(key, fresh);
      void queryClient.invalidateQueries({ queryKey: notebookKeys.previews });
      const conflict = fresh.find((item) => item.path === path);
      if (!conflict || conflict.sha256 === hash) throw error;
      known = fresh;
    }
  }
  let index = 2;
  do {
    path = folder + stem + '.' + String(index++) + suffix;
  } while (known.some((f) => f.path === path));
  return writeWorkspaceFile(path, file);
}

/** Only pre-upgrade browser drafts can contain unsaved binary inputs. */
export interface LegacyFile {
  path: string;
  sha256: string;
  key?: string;
}

/** File references in an older draft are pinned until explicit migration. */
export const DraftInputs = createContext<readonly LegacyFile[] | undefined>(undefined);

async function localDraftFile(file: LegacyFile): Promise<Blob> {
  const blob = file.key && (await readBytes(file.key));
  if (!blob || sha256Hex(new Uint8Array(await blob.arrayBuffer())) !== file.sha256)
    throw new Error(`Choose "${file.path}" again. Its draft is missing or its bytes changed.`);
  return blob;
}

export async function readDraftInput(file: LegacyFile, signal?: AbortSignal): Promise<Uint8Array> {
  signal?.throwIfAborted();
  if (file.key) {
    const bytes = new Uint8Array(await (await localDraftFile(file)).arrayBuffer());
    signal?.throwIfAborted();
    return bytes;
  }
  const bytes = await readInputFile(file.path, signal);
  if (sha256Hex(bytes) !== file.sha256)
    throw new Error(
      `"${file.path}" changed since this draft was created. Review it before running.`,
    );
  return bytes;
}

/** A notebook's edit that is not saved yet. */
export interface NotebookDraft {
  origin: Origin;
  name: string;
  /** The revision it was started from: what a save over the plane's notebook names. */
  base: string;
  /** Stable for all edits descended from this draft. */
  id?: string;
  text: string;
  files?: LegacyFile[];
  /** An imported draft must never silently contact external file servers. */
  imported?: boolean;
  /** Resolve relative notebook links in this browser without changing the Markdown. */
  directory?: string;
  at: string;
}

// A DRAFT IS OF THE NAMESPACE IT WAS BEGUN IN, as the notebook it
// becomes at its first save is: the browser keeps the family under the
// namespace the page stands in, so a notebook that is not saved yet
// shows in that namespace's list and in no other.

/** The word every draft's key begins with; `origin/name` follows. */
const DRAFT = 'notebook.draft.';

/** The key a draft is kept under: the one place that makes it. */
function draftKey(origin: Origin, name: string): string {
  return `${DRAFT}${origin}/${name}`;
}

/** The drafts the browser keeps for the page's namespace, each under its `origin/name`. */
export function useNotebookDrafts(): Record<string, NotebookDraft | null> {
  return usePrefs<NotebookDraft | null>(DRAFT);
}

/** A storage event can still be queued when a user presses Save or Run. */
export function stillEditing(origin: Origin, name: string, shown: NotebookDraft | null): boolean {
  const latest = getPref<NotebookDraft | null>(draftKey(origin, name), null);
  return latest && shown ? sameDraft(latest, shown) : latest === shown;
}

/** Keeps a draft that the page began or loaded, under the key its origin and its name make. */
export function keepNotebookDraft(draft: NotebookDraft): void {
  setPref(draftKey(draft.origin, draft.name), { ...draft, id: draft.id ?? drawId() });
}

export function useNotebookDraftKept(origin: Origin, name: string): boolean {
  return usePrefKept(draftKey(origin, name));
}

/** The draft of a notebook, where the browser keeps one. */
export function useNotebookDraft(
  origin: Origin,
  name: string,
): [NotebookDraft | null, (draft: NotebookDraft | null) => void] {
  const key = draftKey(origin, name);
  const [draft, setDraft] = usePref<NotebookDraft | null>(key, null);
  const set = useCallback(
    (next: NotebookDraft | null): void => {
      if (next === null) {
        clearDraft(key, getPref<NotebookDraft | null>(key, null));
        return;
      }
      setDraft(next);
    },
    [key, setDraft],
  );
  return [draft?.files ? { ...draft, text: upgradeNotebookInputs(draft.text) } : draft, set];
}

/** The notebooks that have a draft in this browser, as `origin/name`. */
export function draftedNotebooks(): string[] {
  return prefKeys(DRAFT)
    .filter((key) => getPref<NotebookDraft | null>(key, null) !== null)
    .map((key) => key.slice(DRAFT.length));
}

// Keep legacy drafts in every namespace recoverable until their first save.
filesNamedBy(() => {
  const keys = new Set<string>();
  for (const draft of prefsOfEveryNamespace<NotebookDraft | null>(DRAFT)) {
    for (const file of draft?.files ?? []) {
      if (file.key !== undefined) keys.add(file.key);
    }
  }
  return keys;
});

/** Verify files still referenced by a legacy command. An obsolete
 * server path must not prevent saving after its command was removed. */
export async function migrateDraftFiles(draft: NotebookDraft | null): Promise<void> {
  if (!draft?.files?.length) return;
  const used = new Set<string>();
  for (const cell of parseNotebook(draft.text).commands) {
    const command = commandOfLine(cell.command);
    if (command.kind !== 'call') continue;
    if (command.from) used.add(command.from);
    for (const file of command.files) used.add(file.path);
  }
  for (const file of draft.files) {
    if (file.key) await writeWorkspaceFile(file.path, await localDraftFile(file));
    else if (used.has(file.path)) await readDraftInput(file);
  }
}

/** What a save left: the notebook's name and its new revision. */
export interface Saved {
  name: string;
  revision: string;
}

/** Save only the Markdown under its revision guard. */
export async function saveNotebook(
  name: string,
  text: string,
  expected: string | undefined,
): Promise<Saved> {
  return unwrap(
    await gateway.notebookWrite({
      client: plane,
      body: { name, text, ...(expected === undefined ? {} : { expected }) },
    }),
    'the save of this notebook',
  );
}

/**
 * Commit exactly the submitted edit. The draft may have changed in this
 * window or a second tab while the request was in flight.
 */
export async function publishDraft(draft: NotebookDraft, as: string): Promise<boolean> {
  const own = draft.name === as && draft.origin === 'namespace';
  const key = draftKey(draft.origin, draft.name);
  const target = draftKey('namespace', as);
  if (!stillEditing(draft.origin, draft.name, draft)) {
    throw new Error('This draft changed in another tab. Review it before saving.');
  }
  if (!own && getPref<NotebookDraft | null>(target, null)) {
    throw new Error('Another draft uses that name. Choose a different name.');
  }
  await migrateDraftFiles(draft);
  if (draft.files?.length && !stillEditing(draft.origin, draft.name, draft))
    throw new Error(
      'The draft changed while checking files. Review the current draft before saving.',
    );
  const saved = await saveNotebook(as, draft.text, own && draft.base ? draft.base : undefined);
  const queryKey = notebookKeys.one('namespace', as);
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<ReadNotebook>(queryKey, {
    name: as,
    origin: 'namespace',
    revision: saved.revision,
    text: draft.text,
    title: notebookTitle(draft.text) ?? as,
  });
  if (draft.directory) {
    setPref(`notebook.directory.namespace/${as}`, {
      directory: draft.directory,
      revision: saved.revision,
    });
  }
  const latest = getPref<NotebookDraft | null>(key, null);
  if (!latest || latest.id !== draft.id || latest.base !== draft.base) return false;
  if (!sameDraft(latest, draft)) {
    if (own && draft.id) setPref(key, { ...latest, base: saved.revision });
    return false;
  }
  clearDraft(key, latest);
  return true;
}

function sameDraft(latest: NotebookDraft, shown: NotebookDraft): boolean {
  return (
    latest.id === shown.id &&
    latest.base === shown.base &&
    latest.at === shown.at &&
    JSON.stringify(latest.files) === JSON.stringify(shown.files) &&
    (latest.files ? upgradeNotebookInputs(latest.text) : latest.text) === shown.text
  );
}

function clearDraft(key: string, draft: NotebookDraft | null): void {
  const keys = (draft?.files ?? []).flatMap((file) => (file.key === undefined ? [] : [file.key]));
  setPref(key, undefined);
  if (keys.length > 0) void dropBytes(keys);
}

/**
 * Removes a notebook of the namespace's own, at the revision its
 * remover read. The list that the page holds lets go of it at once: the
 * screen opens next by that list, and never on the one that is gone.
 */
export async function removeNotebook(
  name: string,
  expected: string,
  draft: NotebookDraft | null,
): Promise<Saved> {
  if (
    draft &&
    (!draft.base || draft.base !== expected || draft.name !== name || draft.origin !== 'namespace')
  ) {
    throw new Error('Review the saved revision before removing this notebook.');
  }
  const removed = unwrap(
    await gateway.notebookRemove({
      client: plane,
      body: { name, expected },
    }),
    'the removal of this notebook',
  );
  const key = draftKey('namespace', name);
  const latest = getPref<NotebookDraft | null>(key, null);
  if (draft && latest && sameDraft(latest, draft)) clearDraft(key, latest);
  queryClient.setQueryData<ListedNotebook[]>(notebookKeys.list, (listed) =>
    listed?.filter((one) => one.origin !== 'namespace' || one.name !== name),
  );
  return removed;
}

/** Asks the plane for its notebooks again, and for one of them where one is named. */
export function useAskNotebooks(): (origin?: Origin, name?: string) => void {
  const client = useQueryClient();
  return useCallback(
    (origin, name) => {
      void client.invalidateQueries({ queryKey: ['git'] });
      void client.invalidateQueries({ queryKey: notebookKeys.list });
      if (origin !== undefined && name !== undefined) {
        void client.invalidateQueries({ queryKey: notebookKeys.one(origin, name) });
      }
    },
    [client],
  );
}

const RUN = 'notebook.run.';

/** How many runs the browser keeps: the oldest go once there are more. */
const RUNS_KEPT = 24;

/** A run as the browser keeps it, with the moment it was begun. */
interface KeptRun extends Run {
  begunAt: string;
}

/** Draws an id for a run or an attempt: letters and digits no other draw repeats. */
export function drawId(): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => (byte % 36).toString(36)).join('');
}

/** The key this window keeps its own run of a notebook under, where a
 * reload finds it and another window does not. */
function windowKey(origin: Origin, name: string, namespace: string): string {
  return `${storagePrefix}notebook.run.${namespace}.${origin}/${name}`;
}

function lockName(id: string): string {
  return `${storagePrefix}notebook.run.${id}`;
}

function runLocks(): LockManager | undefined {
  try {
    return typeof navigator === 'undefined' ? undefined : navigator.locks;
  } catch {
    return undefined;
  }
}

/** The locks this window holds, each let go by its own call. */
const held = new Map<string, { release: () => void; owners: number }>();

type Ownership = 'held' | 'busy' | 'unavailable' | 'denied';
/** The locks this window asked for and has no answer on yet. */
const asked = new Map<string, Promise<Ownership>>();

/** A denied request is not evidence that another tab owns the run. */
async function holdLock(id: string): Promise<Ownership> {
  const taken = await acquireLock(id);
  if (taken !== 'held') return taken;
  const lock = held.get(id);
  if (!lock) return 'denied';
  lock.owners++;
  return 'held';
}

function acquireLock(id: string): Promise<Ownership> {
  if (held.has(id)) return Promise.resolve('held');
  const pending = asked.get(id);
  if (pending !== undefined) return pending;
  const locks = runLocks();
  if (locks === undefined) return Promise.resolve('unavailable');
  const ask = new Promise<Ownership>((resolve) => {
    let free: () => void = () => undefined;
    const until = new Promise<void>((resolved) => {
      free = resolved;
    });
    void locks
      .request(lockName(id), { ifAvailable: true }, (lock) => {
        if (!lock) {
          resolve('busy');
          return undefined;
        }
        held.set(id, { release: free, owners: 0 });
        resolve('held');
        return until;
      })
      .catch(() => {
        resolve('denied');
      });
  }).catch((): Ownership => 'denied');
  asked.set(id, ask);
  void ask.finally(() => {
    asked.delete(id);
  });
  return ask;
}

/** The runs that some window holds now, by their ids; nothing where the browser cannot say. */
async function heldRuns(): Promise<ReadonlySet<string> | undefined> {
  const locks = runLocks();
  if (locks === undefined) return undefined;
  try {
    const state = await locks.query();
    const prefix = lockName('');
    return new Set(
      (state.held ?? []).flatMap((lock) =>
        lock.name?.startsWith(prefix) === true ? [lock.name.slice(prefix.length)] : [],
      ),
    );
  } catch {
    return undefined;
  }
}

function unresolved(run: Run): boolean {
  return (
    !!run.recoveryBlocked ||
    !!Object.keys(run.displaced ?? {}).length ||
    Object.values(run.attempts).some(
      (attempt) =>
        !attempt.reads && (isOpen(attempt) || (attempt.state === 'unknown' && !attempt.counted)),
    )
  );
}

/** Lets the oldest runs go once the browser keeps more than it means to: never one a window holds. */
async function sweepRuns(own: string): Promise<void> {
  const keys = prefKeys(RUN);
  if (keys.length <= RUNS_KEPT) return;
  const live = await heldRuns();
  if (live === undefined) return;
  const runs = keys
    .map((key) => ({ key, run: getPref<KeptRun | null>(key, null) }))
    .filter(
      (one) =>
        one.run !== null && !unresolved(one.run) && one.run.id !== own && !live.has(one.run.id),
    )
    .sort((a, b) => (a.run?.begunAt ?? '').localeCompare(b.run?.begunAt ?? ''));
  for (const one of runs.slice(0, keys.length - RUNS_KEPT)) {
    if (one.run) detach(one.run);
    setPref(one.key, undefined);
  }
}

// Prior versions used a separate session pointer for each revision.
function runPointers(
  storage: Storage,
  origin: Origin,
  name: string,
  namespace: string,
): Map<string, string> {
  const prefix = windowKey(origin, name, namespace);
  const pointers = new Map<string, string>();
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key || (key !== prefix && !key.startsWith(prefix + '@'))) continue;
    const id = storage.getItem(key);
    if (id) pointers.set(key, id);
  }
  return pointers;
}

/** Keep every old pointer until a stable pointer to durable state exists. */
function pointTo(run: Run, previousId = run.id): boolean {
  try {
    const storage = window.sessionStorage;
    const key = sessionKey(run);
    if (storage.getItem(key) !== run.id) storage.setItem(key, run.id);
    for (const [pointer, id] of runPointers(storage, run.origin, run.name, run.namespace)) {
      if (pointer !== key && (id === run.id || id === previousId)) storage.removeItem(pointer);
    }
    return true;
  } catch {
    return false;
  }
}

/** Recover uncertain outcomes even when the visible revision has changed.
 * An independent tab may copy evidence but cannot mutate the source run. */
export async function openRun(
  origin: Origin,
  name: string,
  revision: string,
  namespace: string,
): Promise<Run> {
  const candidates = new Map<string, KeptRun>();
  let unreadable = false;
  try {
    const storage = window.sessionStorage;
    const pointers = runPointers(storage, origin, name, namespace);
    for (const id of pointers.values()) {
      const kept = getPref<KeptRun | null>(RUN + id, null);
      if (
        !kept ||
        kept.id !== id ||
        kept.name !== name ||
        kept.origin !== origin ||
        kept.namespace !== namespace
      )
        continue;
      if (unresolved(kept) || kept.revision === revision) candidates.set(id, kept);
    }
  } catch {
    unreadable = true;
  }
  const uncertain = [...candidates.values()].filter(unresolved);
  const kept = uncertain[0] ?? candidates.values().next().value;
  if (kept) {
    const restored: Run =
      !unreadable && uncertain.length <= 1 && kept.revision === revision
        ? afterReload(kept)
        : { ...kept, revision, attempts: {}, recoveryBlocked: true };
    const ownership = await holdLock(kept.id);
    if (ownership === 'held') {
      pointTo(restored);
      return restored;
    }
    if (ownership !== 'busy' || unresolved(kept)) {
      const copy = { ...restored, id: drawId() };
      if (keepRun(copy)) pointTo(copy, kept.id);
      return copy;
    }
  }
  // A new console tab can inspect the completed run from an embedded notebook.
  // Never share ownership, repeat a request, or import an uncertain outcome.
  const last = resumeRun && !kept && !unreadable ? getPref<string | null>(resumeRun, null) : null;
  const sample = last ? getPref<KeptRun | null>(RUN + last, null) : null;
  const previous =
    sample &&
    !unresolved(sample) &&
    sample.namespace === namespace &&
    sample.origin === origin &&
    sample.name === name &&
    sample.revision === revision
      ? afterReload(sample)
      : undefined;
  const run: KeptRun = {
    id: drawId(),
    origin,
    name,
    revision,
    namespace,
    ...(unreadable ? { recoveryBlocked: true } : {}),
    attempts: previous?.attempts ?? {},
    begunAt: new Date().toISOString(),
  };
  await holdLock(run.id);
  if (previous) keepRun(run);
  void sweepRuns(run.id);
  return run;
}

function sessionKey(run: Run): string {
  return windowKey(run.origin, run.name, run.namespace);
}

function detach(run: Run): void {
  try {
    const storage = window.sessionStorage;
    for (const [pointer, id] of runPointers(storage, run.origin, run.name, run.namespace)) {
      if (id === run.id || run.recoveryBlocked) storage.removeItem(pointer);
    }
  } catch {
    // Session storage may be disabled independently of local storage.
  }
}

/** Keep a single run across revisions. Only a run with attempts needs recovery. */
export function keepRun(run: Run, previous?: Run): boolean {
  const key = RUN + run.id;
  const before = getPref<KeptRun | null>(key, null);
  if (
    !run.recoveryBlocked &&
    !Object.keys(run.attempts).length &&
    !Object.keys(run.displaced ?? {}).length
  ) {
    if (before) setPref(key, undefined);
    detach(run);
    return true;
  }
  setPref(key, { ...run, begunAt: before?.begunAt ?? new Date().toISOString() });
  if (!prefKept(key)) return false;
  if (publishRun) setPref(publishRun, unresolved(run) ? undefined : run.id);
  return pointTo(run, previous?.id);
}

/** Release the window's ownership, retaining the session pointer for Back and reload. */
export function releaseRun(run: Run): void {
  const lock = held.get(run.id);
  if (lock) {
    if (--lock.owners > 0) return;
    lock.release();
    held.delete(run.id);
  }
  void sweepRuns(run.id);
}

/** Clear the session pointer and the persisted attempts together. */
export function forgetRun(run: Run): void {
  setPref(RUN + run.id, undefined);
  detach(run);
  releaseRun(run);
}
