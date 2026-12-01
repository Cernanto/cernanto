// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { ReactNode } from 'react';

import { cx, Tip } from '../../components/ui.js';
import { VibeMark } from '../../components/vibe-mark.js';
import type { About } from '../../model/vibe.js';
import { openVibeOn } from '../../state/vibe.js';

/** The words of every way into the pane from a thing on the screen. */
export const ASK_WORDS = 'Ask the coding assistant';

/**
 * The way into the coding assistant's pane from a thing that failed or
 * waits: a call, a compile, an agent. It opens the pane with that thing
 * as what the request is about, and sends nothing. It is the pane's own
 * drawing, with its words beside it where there is room and shown when
 * the reader points at it where it stands alone.
 */
export function AskVibe({
  about,
  words = false,
  className,
}: {
  about: About;
  /** Whether the words stand beside the drawing. */
  words?: boolean;
  className?: string;
}): ReactNode {
  const button = (
    <button
      type="button"
      aria-label={ASK_WORDS}
      onClick={(event) => {
        // The press is the button's own, and opens nothing under it.
        event.stopPropagation();
        openVibeOn(about);
      }}
      className={cx(
        'flex shrink-0 items-center justify-center gap-1.5 rounded-md text-ink-muted hover:bg-hover hover:text-ink',
        words ? 'h-7 px-2 text-xs' : 'size-6',
        className,
      )}
    >
      <VibeMark size={14} />
      {words && <span className="whitespace-nowrap">{ASK_WORDS}</span>}
    </button>
  );
  return words ? button : <Tip label={ASK_WORDS}>{button}</Tip>;
}
