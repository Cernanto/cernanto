// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useEffect, useState } from 'react';

// A TEXT IS SEARCHED ONCE THE TYPING RESTS. Every search of a field,
// npm's, the MCP Registry's and the directory of OpenAPI documents',
// goes by the text as it stood when no key had come for a while: a
// text that a key later is another is never searched, and nothing is
// asked for a result it would have found.

/**
 * A text as it stood once the typing rested: the text itself, a while
 * after its last change.
 *
 * @param text - The text as it is typed.
 * @param rest - How long no change comes before the text counts as rested, in milliseconds.
 * @returns The rested text; while it is another than `text`, the typing has not rested.
 */
export function useRested(text: string, rest: number): string {
  const [rested, setRested] = useState(text);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setRested(text);
    }, rest);
    return () => {
      window.clearTimeout(timer);
    };
  }, [text, rest]);
  return rested;
}
