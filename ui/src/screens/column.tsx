// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useRouterState } from '@tanstack/react-router';
import { X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { cx, IconButton } from '../components/ui.js';
import { PANE_WIDTH, paneWidth } from '../model/vibe.js';
import { usePref } from '../state/prefs.js';
import { useListBeside } from '../state/vibe.js';

// The right column: one place at the right of the screen that holds one
// thing at a time, the open agent's info or the coding assistant, or is
// closed. Whatever it holds it is drawn one way, so a reader sees one
// column with two contents: one width, pulled by one edge; one head,
// with the content's drawing, its name, its own actions and the mark
// that closes; and one ground.

/** The rail's width, at the window's left. */
const RAIL = 56;

/** The window's width, heard as it changes. */
function useWindowWidth(): number {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const heard = (): void => {
      setWidth(window.innerWidth);
    };
    window.addEventListener('resize', heard);
    return () => {
      window.removeEventListener('resize', heard);
    };
  }, []);
  return width;
}

/** The window's width under which the column lies over the screen, and takes nothing of it. */
const LAID_OVER_UNDER = 1024;

/** What stands at the column's left besides the screen itself: the
 * rail, and the list of agents where it stands beside an agent. */
function useBeside(): number {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const [listWidth] = usePref<number>('list.width', 320);
  const listBeside = useListBeside();
  return (
    RAIL + (path.startsWith('/agents') && listBeside ? Math.min(420, Math.max(260, listWidth)) : 0)
  );
}

/**
 * The width the column takes of the screen beside it, shown or not: a
 * screen that is laid for the room it has beside the column is laid
 * the same when the column opens.
 */
export function useColumnTake(): number {
  const [chosen] = usePref<number>('column.width', PANE_WIDTH);
  const windowWidth = useWindowWidth();
  const beside = useBeside();
  return windowWidth < LAID_OVER_UNDER ? 0 : paneWidth(chosen, windowWidth, beside);
}

/**
 * The right column, holding one content. Its width is the reader's own,
 * kept in the browser and the same whatever it holds, pulled by its
 * left edge between its bounds; a double press on the edge puts it
 * back. On a narrow window it lies over the screen.
 */
export function Column({
  label,
  icon,
  title,
  actions,
  onClose,
  over = false,
  children,
}: {
  /** The column's name for a reader who does not see it. */
  label: string;
  /** The content's drawing, the one its button in the bar wears. */
  icon: ReactNode;
  /** The content's name, the one its button in the bar says. */
  title: string;
  /** The content's own actions, before the mark that closes. */
  actions?: ReactNode;
  onClose: () => void;
  /** Laid over the middle, from the list's edge to the window's: the wide form. */
  over?: boolean;
  children: ReactNode;
}): ReactNode {
  const [chosen, setChosen] = usePref<number>('column.width', PANE_WIDTH);
  const windowWidth = useWindowWidth();
  const beside = useBeside();
  const width = paneWidth(chosen, windowWidth, beside);
  const dragging = useRef(false);
  const onMove = useCallback(
    (event: PointerEvent) => {
      if (!dragging.current) return;
      setChosen(paneWidth(window.innerWidth - event.clientX, window.innerWidth, beside));
    },
    [setChosen, beside],
  );
  useEffect(() => {
    const stop = (): void => {
      dragging.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
    };
  }, [onMove]);

  return (
    <aside
      aria-label={label}
      style={over ? { left: `${String(beside)}px` } : { width: `${String(width)}px` }}
      className={cx(
        'flex h-full max-w-full shrink-0 flex-col border-l bg-surface',
        over
          ? 'absolute inset-y-0 right-0 z-30 shadow-sheet'
          : 'relative max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-30 max-lg:shadow-sheet',
      )}
    >
      {!over && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Pull to change the column's width"
          className="absolute top-0 left-[-3px] z-10 h-full w-[6px] cursor-col-resize hover:bg-line-strong max-lg:hidden"
          onPointerDown={() => {
            dragging.current = true;
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';
          }}
          onDoubleClick={() => {
            setChosen(PANE_WIDTH);
          }}
        />
      )}
      <div className="flex h-[52px] shrink-0 items-center gap-1 border-b pr-2 pl-4">
        <span className="flex shrink-0 text-ink-secondary" aria-hidden="true">
          {icon}
        </span>
        <h2 className="ml-1.5 min-w-0 truncate text-[15px] font-semibold text-ink">{title}</h2>
        <span className="flex-1" />
        {actions}
        <IconButton label="Close" onClick={onClose}>
          <X size={16} />
        </IconButton>
      </div>
      {children}
    </aside>
  );
}
