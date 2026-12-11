// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { Count, cx } from '../../components/ui.js';
import { covers } from '../../model/map/prefix.js';
import type { PrefixRow } from '../../model/map/prefix.js';

// THE PREFIXES OF A NAMESPACE, AS A SMALL CARD OVER THE MAP'S TOP LEFT
// CORNER. It is always in sight, so nobody has to find it, and it
// floats: it takes no width from the picture. The list shows eight
// lines and scrolls for the rest, and a chevron folds the card to one
// small button, which still says how many prefixes are ticked.

/** How high one line of the list is. */
const LINE = 26;

/** How many lines the list shows before it scrolls. */
const LINES = 8;

/** How wide the card is. */
const WIDTH = 212;

/**
 * The room the card takes of the canvas, from the canvas's own top left
 * corner, with a little air: a fit of the whole picture leaves it free.
 * It stands under the filters, which is where it begins.
 *
 * @param lines - How many lines the list holds.
 * @param folded - Whether the card is folded to its button.
 */
export function prefixCorner(lines: number, folded: boolean): { width: number; height: number } {
  if (folded) return { width: 150, height: 96 };
  return { width: WIDTH + 30, height: 54 + 32 + Math.min(lines, LINES) * LINE + 22 };
}

/**
 * The card of the prefixes.
 *
 * @param rows - The namespace's list of prefixes.
 * @param ticked - The prefixes that are ticked.
 * @param folded - Whether the card is folded to its button.
 * @param onFold - Folds the card, or opens it.
 * @param onToggle - A line's box was pressed.
 */
export function PrefixCard({
  rows,
  ticked,
  folded,
  onFold,
  onToggle,
}: {
  rows: readonly PrefixRow[];
  ticked: readonly string[];
  folded: boolean;
  onFold: (folded: boolean) => void;
  onToggle: (prefix: string) => void;
}): ReactNode {
  if (folded) {
    return (
      <button
        type="button"
        aria-expanded={false}
        aria-label="Show the prefixes"
        title="Show the prefixes"
        className="sheet nodrag nopan inline-flex h-[30px] items-center gap-2 pr-1.5 pl-2.5 text-xs font-semibold text-ink"
        onClick={() => {
          onFold(false);
        }}
      >
        Prefix
        <Count value={ticked.length} label="Ticked" />
        <ChevronRight size={14} className="text-ink-muted" />
      </button>
    );
  }
  return (
    <div
      role="group"
      aria-label="Prefix"
      className="sheet nodrag nopan overflow-hidden text-[13px] text-ink"
      style={{ width: WIDTH }}
    >
      <div className="flex h-[30px] items-center gap-2 border-b pr-1 pl-2.5">
        <span className="text-xs font-semibold">Prefix</span>
        <Count value={ticked.length} label="Ticked" />
        <span className="flex-1" />
        <button
          type="button"
          aria-expanded
          aria-label="Fold the prefixes"
          title="Fold"
          className="inline-flex size-6 items-center justify-center rounded-sm text-ink-muted hover:text-ink"
          onClick={() => {
            onFold(true);
          }}
        >
          <ChevronLeft size={14} />
        </button>
      </div>
      {/* The list scrolls by itself: a turn of the wheel over it is no zoom of the Map. */}
      <div className="nowheel overflow-y-auto py-[3px]" style={{ maxHeight: LINES * LINE + 6 }}>
        {rows.map((row) => {
          const own = ticked.includes(row.prefix);
          // A line under a ticked prefix is ticked with it, and is not pressed by itself.
          const under = !own && covers(ticked, row.prefix);
          return (
            <label
              key={row.prefix}
              title={row.prefix}
              className={cx(
                'flex items-center gap-2 pr-2.5',
                under ? 'text-ink-muted' : 'cursor-pointer',
              )}
              style={{ height: LINE, paddingLeft: 10 + row.depth * 18 }}
            >
              <input
                type="checkbox"
                className="accent-[var(--accent)]"
                checked={own || under}
                disabled={under}
                onChange={() => {
                  onToggle(row.prefix);
                }}
              />
              <span className="min-w-0 flex-1 truncate">{row.name}</span>
              <span className="figures text-xs text-ink-muted">{row.count}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
