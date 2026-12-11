// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useSyncExternalStore } from 'react';

// The id a reader is typing for a draft, while its field shows another
// id than the draft is kept under: one being typed, one that is
// refused, or one the browser did not keep the draft under. A deploy
// sends a draft under the id it is kept under, so while the field shows
// another, a press would send it under an id its reader does not see.
// The draft's own Deploy waits for it, and so does a deploy of several
// drafts, which reads it here.

const typed = new Map<string, string>();
const listeners = new Set<() => void>();
let snapshot: ReadonlyMap<string, string> = new Map();

/** Says what the Id field of a draft shows where it is another id than the draft's; nothing takes the word back. */
export function setIdTyped(draftId: string, shown: string | undefined): void {
  if (shown === undefined ? !typed.has(draftId) : typed.get(draftId) === shown) return;
  if (shown === undefined) typed.delete(draftId);
  else typed.set(draftId, shown);
  snapshot = new Map(typed);
  for (const listener of listeners) listener();
}

/** The drafts whose Id field shows another id than they are kept under. */
export function useIdsTyped(): ReadonlyMap<string, string> {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => snapshot,
  );
}
