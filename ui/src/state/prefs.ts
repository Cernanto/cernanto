// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useCallback, useSyncExternalStore } from 'react';

import { storagePrefix as PREFIX } from '../api/connection.js';
import { keptIn } from './namespace.js';

// What this browser keeps for the reader: the clock, the plane's name
// and kind, the favorites, what is folded. Each plane is its own
// address. The hosted UI scopes the same keys to the selected server.
// Nothing here is a secret, and
// nothing here is the plane's.

const SERVER_LIST = 'cernanto.planes';

// WHAT IS A NAMESPACE'S IS KEPT BY THE NAMESPACE. Two namespaces hold
// agents of the same ids, so what the browser keeps of an agent, or of
// the work on one, is kept under the namespace the page stands in: a
// draft and its lock, a favorite, a compile's progress, the
// conversation with the coding assistant, the files the pane took from
// a turn's result and the marks a result left on a draft, the agent
// opened last, the screen left last, what was sent, and the kind the
// reader gave the namespace. A NOTEBOOK IS OF ITS NAMESPACE TOO, so the
// one that is not saved yet is kept under the namespace it was begun
// in, and the notebook opened last with it. What is the
// reader's own, the clock, the widths, what is folded, is kept once.
// In `default` every key is the one it always was.
const OF_THE_NAMESPACE = [
  'draft.',
  'drafts',
  'favorites',
  'compile.',
  'compiles',
  'vibe.conversation',
  'vibe.file.',
  'vibe.mark.',
  'list.last',
  'screen.last',
  'sent',
  'send.last.',
  'namespace.kind',
  'map.form',
  'map.prefix',
  'notebook.last',
  'notebook.draft.',
];

/** How a key kept for a namespace other than `default` begins. */
const OF_ANOTHER_NAMESPACE = /^ns\.[a-z0-9]+(?:-[a-z0-9]+)*\./;

/** The name the browser keeps a key under. */
function stored(key: string): string {
  if (key === 'planes') return SERVER_LIST;
  const own = OF_THE_NAMESPACE.some((word) =>
    word.endsWith('.') ? key.startsWith(word) : key === word || key.startsWith(`${word}.`),
  );
  return PREFIX + (own ? keptIn(key) : key);
}

/** The key the page names a kept name by, when the name is one this
 * page reads: none for a thing of another namespace. */
function keyOf(name: string): string | undefined {
  if (name === SERVER_LIST) return 'planes';
  if (!name.startsWith(PREFIX)) return undefined;
  const rest = name.slice(PREFIX.length);
  const here = keptIn('');
  if (here !== '' && rest.startsWith(here)) {
    const key = rest.slice(here.length);
    return stored(key) === name ? key : undefined;
  }
  return stored(rest) === name ? rest : undefined;
}
const listeners = new Map<string, Set<() => void>>();

/** The keys that begin with one word: a family, each of its things kept
 * under a key of its own, so that a write of one rewrites no other. */
interface Family {
  /** Who hears a change of any of its keys. */
  heard: Set<() => void>;
  /** Moves at every change of one of its keys. */
  version: number;
  /** The family read whole, good for as long as its version stands. */
  whole?: { version: number; value: Record<string, unknown> };
}
const families = new Map<string, Family>();
const cache = new Map<string, { raw: string | null; value: unknown }>();
/** The keys whose last write the browser did not keep. */
const unkept = new Set<string>();

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(stored(key));
  } catch {
    return null;
  }
}

function familyOf(prefix: string): Family {
  const known = families.get(prefix);
  if (known !== undefined) return known;
  const made: Family = { heard: new Set(), version: 0 };
  families.set(prefix, made);
  return made;
}

function tell(key: string): void {
  for (const listener of listeners.get(key) ?? []) listener();
  for (const [prefix, family] of families) {
    if (!key.startsWith(prefix)) continue;
    family.version += 1;
    for (const listener of family.heard) listener();
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    const key = event.key === null ? undefined : keyOf(event.key);
    if (key !== undefined) tell(key);
  });
}

/** What the browser keeps under a key, or the fallback. */
export function getPref<T>(key: string, fallback: T): T {
  const raw = read(key);
  const held = cache.get(key);
  if (held?.raw === raw) return held.value as T;
  let value: unknown = fallback;
  if (raw !== null) {
    try {
      value = JSON.parse(raw) as unknown;
    } catch {
      value = fallback;
    }
  }
  cache.set(key, { raw, value });
  return value as T;
}

/**
 * What the browser keeps under a key FOR ANOTHER NAMESPACE than the
 * page's own, or the fallback: read where the page leads to that
 * namespace and opens it as its reader left it. Nothing of another
 * namespace is ever written from here.
 *
 * @param namespace - The namespace the value is kept for.
 * @param key - The key as the page names it; one that is kept per namespace.
 */
export function getPrefIn<T>(namespace: string, key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + keptIn(key, namespace));
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/**
 * Keeps a value under a key; `undefined` forgets it. Where the browser
 * does not take the write, its storage full or closed to this page, the
 * value lasts as long as the window, and `prefKept` says so to whoever
 * must tell the reader.
 */
export function setPref(key: string, value: unknown): void {
  try {
    if (value === undefined) window.localStorage.removeItem(stored(key));
    else window.localStorage.setItem(stored(key), JSON.stringify(value));
    // What the browser took is read from the browser from here on.
    cache.delete(key);
    unkept.delete(key);
  } catch {
    cache.set(key, { raw: read(key), value });
    unkept.add(key);
  }
  tell(key);
}

/** Whether the browser kept what this window last wrote under a key. */
export function prefKept(key: string): boolean {
  return !unkept.has(key);
}

/** Whether the browser itself holds a value under a key, whatever this
 * window holds of it: what a reload would find. */
export function prefStored(key: string): boolean {
  return read(key) !== null;
}

/**
 * The keys kept under a word they all begin with, each by itself: the
 * ones the browser holds, and beside them the ones this window alone
 * holds after a write the browser did not take. One key a thing means
 * that two windows never rewrite one value between them.
 */
export function prefKeys(prefix: string): string[] {
  const keys = new Set<string>();
  try {
    const storage = window.localStorage;
    for (let at = 0; at < storage.length; at += 1) {
      const name = storage.key(at);
      const key = name === null ? undefined : keyOf(name);
      if (key?.startsWith(prefix) === true) keys.add(key);
    }
  } catch {
    // No storage for this page: what the window holds is all there is.
  }
  for (const key of unkept) {
    if (!key.startsWith(prefix)) continue;
    if (cache.get(key)?.value === undefined) keys.delete(key);
    else keys.add(key);
  }
  return [...keys].sort();
}

/**
 * What the browser keeps under a family in EVERY namespace, the values
 * alone: for whoever must know of all of them at once, as the sweep of
 * the files no draft names, which would otherwise let go of the files
 * of every namespace but the page's own.
 *
 * @param family - The word the family's keys begin with.
 * @returns Every value the browser holds under it, whatever its namespace.
 */
export function prefsOfEveryNamespace<T>(family: string): T[] {
  const values: T[] = [];
  try {
    const storage = window.localStorage;
    for (let at = 0; at < storage.length; at += 1) {
      const name = storage.key(at);
      if (name === null || !name.startsWith(PREFIX)) continue;
      const key = name.slice(PREFIX.length).replace(OF_ANOTHER_NAMESPACE, '');
      if (!key.startsWith(family)) continue;
      const raw = storage.getItem(name);
      if (raw === null) continue;
      try {
        values.push(JSON.parse(raw) as T);
      } catch {
        // What is no value of ours is none of the family's.
      }
    }
  } catch {
    // No storage for this page: the browser keeps nothing for any namespace.
  }
  return values;
}

/** Hears a kept value change, by this window and by another of this
 * browser alike. Answers the function that ends the hearing. */
export function onPref(key: string, listener: () => void): () => void {
  const set = listeners.get(key) ?? new Set<() => void>();
  listeners.set(key, set);
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

/** Hears every key that begins with a word change, as `onPref` hears one. */
export function onPrefs(prefix: string, listener: () => void): () => void {
  const family = familyOf(prefix);
  family.heard.add(listener);
  return () => {
    family.heard.delete(listener);
  };
}

/**
 * Everything kept under a family, by what follows the family's word in
 * each key. The same reading is answered until one of its keys changes.
 * It has no names of its own, so a thing kept under any name is found by
 * that name and nothing else is.
 */
export function getPrefs<T>(prefix: string): Record<string, T> {
  const family = familyOf(prefix);
  if (family.whole?.version === family.version) return family.whole.value as Record<string, T>;
  const value = Object.create(null) as Record<string, unknown>;
  for (const key of prefKeys(prefix)) {
    const held = getPref<unknown>(key, undefined);
    if (held !== undefined) value[key.slice(prefix.length)] = held;
  }
  family.whole = { version: family.version, value };
  return value as Record<string, T>;
}

/** Everything kept under a family, heard as any of its keys changes,
 * in this window and in another of this browser alike. */
export function usePrefs<T>(prefix: string): Record<string, T> {
  const subscribe = useCallback((listener: () => void) => onPrefs(prefix, listener), [prefix]);
  return useSyncExternalStore(subscribe, () => getPrefs<T>(prefix));
}

/** Whether the browser kept what this window last wrote under a key, heard as it changes. */
export function usePrefKept(key: string): boolean {
  const subscribe = useCallback((listener: () => void) => onPref(key, listener), [key]);
  return useSyncExternalStore(subscribe, () => prefKept(key));
}

/**
 * A value this browser keeps, with the function that changes it. Every
 * part of the screen that reads the same key hears the change, another
 * tab's among them.
 */
export function usePref<T>(
  key: string,
  fallback: T,
): [T, (next: T | ((previous: T) => T)) => void] {
  const subscribe = useCallback((listener: () => void) => onPref(key, listener), [key]);
  const value = useSyncExternalStore(subscribe, () => getPref(key, fallback));
  const change = useCallback(
    (next: T | ((previous: T) => T)) => {
      const settled =
        typeof next === 'function' ? (next as (previous: T) => T)(getPref(key, fallback)) : next;
      setPref(key, settled);
    },
    [key, fallback],
  );
  return [value, change];
}

/** The clock every moment on the screen follows. */
export type Clock = 'local' | 'utc';

export function useClock(): [Clock, (next: Clock) => void] {
  const [value, change] = usePref<Clock>('clock', 'local');
  return [value === 'utc' ? 'utc' : 'local', change];
}

const NO_IDS: string[] = [];

/** The agents the reader pinned on top of the list, in their order. */
export function useFavorites(): [string[], (agentId: string) => void] {
  const [value, change] = usePref<string[]>('favorites', NO_IDS);
  const toggle = useCallback(
    (agentId: string) => {
      change((previous) =>
        previous.includes(agentId)
          ? previous.filter((id) => id !== agentId)
          : [...previous, agentId],
      );
    },
    [change],
  );
  return [value, toggle];
}
