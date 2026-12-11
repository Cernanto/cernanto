// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useSyncExternalStore } from 'react';

// A call loaded into an agent's send box from elsewhere than the
// agent's own screen: a call opened on the Map carries the call menu's
// own action, Load in send box, and the box it fills is the agent's,
// which stands on another panel. What was loaded waits here, for the
// agent it was loaded for, until that agent's screen takes it. It
// fills the box and sends nothing.

/** What a send box is handed: a function, and what it was asked. */
export interface OfferedBox {
  function: string;
  args: unknown;
  /** Changes at every loading, so the same call can be loaded twice. */
  stamp: number;
}

let waiting: { agent: string; loaded: OfferedBox } | undefined;
const listeners = new Set<() => void>();

function tell(): void {
  for (const listener of listeners) listener();
}

/** Loads a call for an agent's send box, to be taken by the agent's screen. */
export function offerBox(agent: string, fn: string, args: unknown): void {
  waiting = { agent, loaded: { function: fn, args, stamp: Date.now() } };
  tell();
}

/** Lets go of what waits for an agent's box, once it was taken. */
export function takeOfferedBox(agent: string): void {
  if (waiting?.agent !== agent) return;
  waiting = undefined;
  tell();
}

/** What waits for an agent's send box, heard as it changes. */
export function useOfferedBox(agent: string): OfferedBox | undefined {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => (waiting?.agent === agent ? waiting.loaded : undefined),
  );
}
