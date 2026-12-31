// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useMemo } from 'react';

import { getPref, setPref, usePref } from './prefs.js';

// The calls the reader sent from this browser, by their ids alone. The
// plane names the gateway as the caller of a call an operator sent and
// no record names the operator, so a browser knows its own messages by
// the ids it remembers. Nothing of what was asked or answered is kept.

/** How many ids the browser remembers. */
const MOST = 500;
const NONE: string[] = [];

/** Remember the call ID once the platform accepts a request from this browser. */
export function rememberOwnCall(callId: string): void {
  const ids = getPref('sent', NONE);
  if (!ids.includes(callId)) setPref('sent', [...ids, callId].slice(-MOST));
}

/** The ids of the calls sent from this browser, and the function that adds one. */
export function useOwnCalls(): [ReadonlySet<string>, (callId: string) => void] {
  const [ids] = usePref('sent', NONE);
  const set = useMemo(() => new Set(ids), [ids]);
  return [set, rememberOwnCall];
}
