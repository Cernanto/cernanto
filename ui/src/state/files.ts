// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { fileDatabase } from '../api/connection.js';
import type { PickedLine, WaitingFile } from '../model/files.js';
import type { Scope } from '../model/source.js';

// THE BYTES OF A FILE THAT WAITS FOR A DEPLOY. A file chosen in the
// browser for a source goes to the plane with the next deploy and not
// before: the plane takes files with a deploy and keeps no loose one.
// Until then the browser keeps it, in its own database and not among
// its small settings, which take a few megabytes in all. A draft holds
// what it knows of each file, its name and its weight and the key its
// bytes are kept under; the bytes are here.
//
// Like a draft, a file kept here is this browser's alone. Where the
// browser keeps nothing for the page, the bytes last as long as the
// window, and whoever holds them is told so.

const NAME = fileDatabase;
const STORE = 'waiting';

/** What is kept of a file: its bytes, its kind, and when it was chosen. */
interface Kept {
  bytes: ArrayBuffer;
  type: string;
  at: number;
}

/** The files this window holds that the browser did not keep. */
const held = new Map<string, Blob>();

let opening: Promise<IDBDatabase | undefined> | undefined;

/** The browser's database of waiting files, or none where it offers this page no database. */
function database(): Promise<IDBDatabase | undefined> {
  opening ??= new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close();
          opening = undefined;
        };
        resolve(request.result);
      };
      request.onerror = () => {
        resolve(undefined);
      };
      request.onblocked = () => {
        resolve(undefined);
      };
    } catch {
      resolve(undefined);
    }
  });
  return opening;
}

/** One act on the store, answered when the browser has done it. */
function act<Answer>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  ask: (store: IDBObjectStore) => IDBRequest<Answer>,
): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = ask(transaction.objectStore(STORE));
    transaction.oncomplete = () => {
      resolve(request.result);
    };
    transaction.onerror = () => {
      reject(transaction.error ?? new Error('the browser refused the write'));
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('the browser refused the write'));
    };
  });
}

/** A key no file is kept under yet. */
export function drawFileKey(): string {
  const random = new Uint8Array(12);
  window.crypto.getRandomValues(random);
  return `f${[...random].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Keeps a file's bytes under a key. Answers whether the browser kept
 * them: where it did not, its database full or closed to this page,
 * this window holds them for as long as it stays open.
 */
export async function keepBytes(key: string, file: Blob): Promise<boolean> {
  const db = await database();
  if (db !== undefined) {
    try {
      const kept: Kept = { bytes: await file.arrayBuffer(), type: file.type, at: Date.now() };
      await act(db, 'readwrite', (store) => store.put(kept, key));
      held.delete(key);
      return true;
    } catch {
      // The browser did not take it: the window holds it, below.
    }
  }
  held.set(key, file);
  return false;
}

/** The bytes kept under a key, or none where neither the browser nor this window holds them. */
/**
 * Keeps the bytes of files chosen on the computer for some lines of a
 * source, and answers what a draft holds of each: they wait in the
 * browser, and go to the plane with the next deploy.
 *
 * @param scope - The part of the source the lines stand in.
 * @param lines - The lines, each with the files chosen for it.
 */
export async function keepLines(
  scope: Scope,
  lines: readonly PickedLine[],
): Promise<WaitingFile[]> {
  const kept: WaitingFile[] = [];
  for (const line of lines) {
    for (const one of line.files) {
      const key = drawFileKey();
      await keepBytes(key, one.file);
      kept.push({
        key,
        scope,
        written: line.written,
        rel: one.rel,
        name: one.file.name,
        size: one.file.size,
        type: one.file.type,
      });
    }
  }
  return kept;
}

export async function readBytes(key: string): Promise<Blob | undefined> {
  const mine = held.get(key) ?? withheld.get(key)?.bytes;
  if (mine !== undefined) return mine;
  const db = await database();
  if (db === undefined) return undefined;
  try {
    const kept = (await act(db, 'readonly', (store) => store.get(key))) as Kept | undefined;
    return kept === undefined ? undefined : new Blob([kept.bytes], { type: kept.type });
  } catch {
    return undefined;
  }
}

// Recheck references inside the same database transaction that deletes the file. A draft may
// have been restored or renamed since cleanup started. Other drafts can still reference the
// bytes, and this window may offer to restore them. Delete only if neither does. The write
// transaction prevents another writer from changing the answer before deletion.

/** Who names kept files: each says the keys it names now; nobody until a store says. */
const readers: (() => ReadonlySet<string>)[] = [];

/** The kept files that the drafts of this browser name now, whoever keeps them. */
function named(): ReadonlySet<string> {
  if (readers.length === 1 && readers[0] !== undefined) return readers[0]();
  const all = new Set<string>();
  for (const reader of readers) for (const key of reader()) all.add(key);
  return all;
}

/**
 * Tells this module of one who names kept files: the store of the
 * agents' drafts, and the store of the notebooks' drafts, which keep
 * the drafts and which this module does not know.
 *
 * @param reader - The keys the drafts of that store name, as they stand when it is asked.
 */
export function filesNamedBy(reader: () => ReadonlySet<string>): void {
  readers.push(reader);
}

// Read the bytes into this window's memory before discarding the draft. Other windows can
// delete unreferenced files because they can't see this window's undo history. Restoring the
// draft writes those bytes back even if another window has already cleared them.

/** A file this window withholds: its bytes as far as they could be read, and how many offers hold it. */
interface Withheld {
  bytes: Blob | undefined;
  holds: number;
}

/** The files this window offers back. One file may be held by two offers at once, where a draft is
 * put back and discarded again before the first offer has let go of it: each offer lets go once. */
const withheld = new Map<string, Withheld>();

/** Whether a kept file may be let go now: no draft names it, and this window does not offer it back. */
function free(key: string, namedNow: ReadonlySet<string>): boolean {
  return !withheld.has(key) && !namedNow.has(key);
}

/**
 * Withholds some kept files from every letting go, their bytes read
 * into this window's memory: the window means to offer them back while
 * no draft names them. Each withholding is ended once, by a giving
 * back or by a release.
 *
 * @param keys - The keys the files are kept under.
 */
export async function withholdBytes(keys: readonly string[]): Promise<void> {
  for (const key of keys) {
    const known = withheld.get(key);
    if (known !== undefined) {
      known.holds += 1;
      continue;
    }
    const bytes = await readBytes(key);
    // Another offer may have come to hold it while its bytes were read.
    const meanwhile = withheld.get(key);
    if (meanwhile !== undefined) meanwhile.holds += 1;
    else withheld.set(key, { bytes, holds: 1 });
  }
}

/** Ends one withholding of a file; it is withheld no more once no offer holds it. */
function unhold(key: string): void {
  const known = withheld.get(key);
  if (known === undefined) return;
  known.holds -= 1;
  if (known.holds <= 0) withheld.delete(key);
}

/**
 * Gives back the files this window withheld, once a draft names them
 * again: their bytes are written anew, whatever became of what the
 * browser kept of them meanwhile. A file written now is young again,
 * so a sweep that is on its way leaves it.
 *
 * @param keys - The keys the files are kept under.
 */
export async function giveBack(keys: readonly string[]): Promise<void> {
  for (const key of keys) {
    const known = withheld.get(key);
    if (known === undefined) continue;
    if (known.bytes !== undefined) await keepBytes(key, known.bytes);
    unhold(key);
  }
}

/** Withholds some files no more, without writing them: the offer that held them is over. */
export function releaseBytes(keys: readonly string[]): void {
  for (const key of keys) unhold(key);
}

/**
 * Delete files in a single database transaction. Read the draft references once, just before
 * the first deletion check. Load file contents only for age checks. Deletion alone needs only
 * an existence check.
 * @param old - Whether what is kept is old enough to go; where it is not handed, every kept file is.
 */
function letGo(
  db: IDBDatabase,
  keys: readonly string[],
  old?: (kept: Kept) => boolean,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite');
    const store = transaction.objectStore(STORE);
    let namedNow: ReadonlySet<string> | undefined;
    for (const key of keys) {
      // Whether it is there, or what is kept of it where its age is asked.
      const asked: IDBRequest = old === undefined ? store.getKey(key) : store.get(key);
      asked.onsuccess = () => {
        const kept: unknown = asked.result;
        if (kept === undefined) return;
        if (old !== undefined && !old(kept as Kept)) return;
        namedNow ??= named();
        if (free(key, namedNow)) store.delete(key);
      };
    }
    transaction.oncomplete = () => {
      resolve();
    };
    transaction.onerror = () => {
      reject(transaction.error ?? new Error('the browser refused the delete'));
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('the browser refused the delete'));
    };
  });
}

/**
 * Lets go of the bytes kept under some keys, each only where no draft
 * names it and this window does not offer it back at that moment.
 */
export async function dropBytes(keys: readonly string[]): Promise<void> {
  if (keys.length === 0) return;
  const db = await database();
  // What this window alone held, the browser having kept none of it.
  const namedNow = named();
  for (const key of keys) if (free(key, namedNow)) held.delete(key);
  if (db === undefined) return;
  try {
    await letGo(db, keys);
  } catch {
    // What the browser would not remove stays until it is swept.
  }
}

/** How long a file no draft names is left alone: a draft written in
 * another window names its file a moment after the file is kept. */
const LEFT_ALONE_MS = 10 * 60 * 1000;

/**
 * Lets go of every file no draft names any more: a draft discarded in a
 * window that closed, or kept by a browser whose settings were cleared.
 * Each is asked as it would be deleted, and a file that was written
 * since is young again and stays.
 */
export async function sweepBytes(): Promise<void> {
  const db = await database();
  if (db === undefined) return;
  try {
    const keys = (await act(db, 'readonly', (store) => store.getAllKeys())) as string[];
    // What a draft names now is not looked at: its bytes are not read to learn its age. The files
    // that are looked at are asked again as each would be deleted.
    const namedNow = named();
    const loose = keys.filter((key) => free(key, namedNow));
    if (loose.length > 0) await letGo(db, loose, (kept) => Date.now() - kept.at > LEFT_ALONE_MS);
  } catch {
    // A sweep that could not be made is made at the next opening.
  }
}

/** The bytes of a file as the text a deploy carries them in. */
export async function base64Of(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  // A long text is put together in pieces: one call takes only so many characters.
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return window.btoa(binary);
}
