// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

/** How far past the window's edges a thing counts as in sight, so what
 * is about to be scrolled to is read before it is reached. */
const AHEAD = '240px';

/**
 * Whether a thing on the screen has come into sight, or near it. By default it stays seen after the first visit.
 * A list of many lines reads what a line costs to read only for the
 * lines a reader reaches, and keeps what it read.
 */
export function useSeen<T extends Element>(
  mode: 'once' | 'while-visible' = 'once',
): [RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [seen, setSeen] = useState(false);
  const done = mode === 'once' && seen;
  useEffect(() => {
    const element = ref.current;
    if (done || element === null) return;
    if (typeof IntersectionObserver === 'undefined') {
      setSeen(true);
      return;
    }
    const watch = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible || mode === 'while-visible') setSeen(visible);
      },
      { rootMargin: AHEAD },
    );
    watch.observe(element);
    return () => {
      watch.disconnect();
    };
  }, [done, mode]);
  return [ref, seen];
}
