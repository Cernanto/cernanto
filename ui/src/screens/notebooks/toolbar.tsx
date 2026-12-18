// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  ArrowDown,
  ArrowUp,
  ClipboardPaste,
  Copy,
  CopyPlus,
  FastForward,
  Play,
  Plus,
  RotateCw,
  Save,
  Scissors,
  Square,
  Trash2,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { cx, Tip } from '../../components/ui.js';

// THE MARKS OF A NOTEBOOK, IN THE ORDER A NOTEBOOK'S READER KNOWS THEM.
// Above the sheet: save, add a cell, cut, copy, paste, run, stop,
// clear the results, run all, and the kind of the selected cell. On the selected
// cell: duplicate, move up, move down, insert above, insert below,
// delete. They are the marks and the order of Jupyter's notebook, so
// that whoever worked with one knows this one at first sight. Run alone
// wears the window's accent, as the main act of every screen does: a
// reader who never worked with a notebook sees which mark to press.

/** A cell with a plus over it: insert a cell above. */
function InsertAbove({ size }: { size: number }): ReactNode {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3v8M8 7h8" />
      <rect x="4" y="15" width="16" height="6" rx="1.5" />
    </svg>
  );
}

/** A cell with a plus under it: insert a cell below. */
function InsertBelow({ size }: { size: number }): ReactNode {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="3" width="16" height="6" rx="1.5" />
      <path d="M12 13v8M8 17h8" />
    </svg>
  );
}

/** One mark of a bar: a drawing alone, with its words under the pointer. */
function Mark({
  label,
  onPress,
  disabled = false,
  small = false,
  main = false,
  children,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  small?: boolean;
  /** The bar's main act, which wears the accent. */
  main?: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <Tip label={label} side="bottom">
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        // A mark of a bar takes no keys from the sheet: the cell that is selected stays the one the keys act on.
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onClick={(event) => {
          event.stopPropagation();
          onPress();
        }}
        // Two quick presses of a mark are two presses: no opening of the cell under it.
        onDoubleClick={(event) => {
          event.stopPropagation();
        }}
        className={cx(
          'inline-flex shrink-0 items-center justify-center rounded-sm transition-colors duration-150 disabled:opacity-35',
          main
            ? 'bg-accent text-on-accent hover:brightness-105'
            : 'text-ink-secondary hover:bg-hover hover:text-ink disabled:hover:bg-transparent disabled:hover:text-ink-secondary',
          small ? 'size-6' : 'size-7',
        )}
      >
        {children}
      </button>
    </Tip>
  );
}

/** What the six marks of the selected cell do. */
export interface CellMarks {
  duplicate: (() => void) | undefined;
  moveUp: (() => void) | undefined;
  moveDown: (() => void) | undefined;
  insertAbove: (() => void) | undefined;
  insertBelow: (() => void) | undefined;
  remove: (() => void) | undefined;
}

/** The marks of the selected cell, at its top right, in their known order. */
export function CellToolbar({ marks }: { marks: CellMarks }): ReactNode {
  const size = 15;
  return (
    <div role="toolbar" aria-label="This cell" className="flex items-center gap-0.5">
      <Mark
        small
        label="Duplicate this cell"
        disabled={marks.duplicate === undefined}
        onPress={() => marks.duplicate?.()}
      >
        <CopyPlus size={size} />
      </Mark>
      <Mark
        small
        label="Move this cell up"
        disabled={marks.moveUp === undefined}
        onPress={() => marks.moveUp?.()}
      >
        <ArrowUp size={size} />
      </Mark>
      <Mark
        small
        label="Move this cell down"
        disabled={marks.moveDown === undefined}
        onPress={() => marks.moveDown?.()}
      >
        <ArrowDown size={size} />
      </Mark>
      <Mark
        small
        label="Insert a cell above"
        disabled={marks.insertAbove === undefined}
        onPress={() => marks.insertAbove?.()}
      >
        <InsertAbove size={size} />
      </Mark>
      <Mark
        small
        label="Insert a cell below"
        disabled={marks.insertBelow === undefined}
        onPress={() => marks.insertBelow?.()}
      >
        <InsertBelow size={size} />
      </Mark>
      <Mark
        small
        label="Delete this cell"
        disabled={marks.remove === undefined}
        onPress={() => marks.remove?.()}
      >
        <Trash2 size={size} />
      </Mark>
    </div>
  );
}

/** The kind of a cell. */
export type CellKind = 'command' | 'text';

/** What the marks above the sheet do; a mark with nothing to do is greyed. */
export interface SheetMarks {
  save: (() => void) | undefined;
  add: () => void;
  cut: (() => void) | undefined;
  copy: (() => void) | undefined;
  paste: (() => void) | undefined;
  run: (() => void) | undefined;
  stop: (() => void) | undefined;
  clear: () => void;
  runAll: (() => void) | undefined;
  /** The kind of the selected cell, and the way to change it where it can be changed. */
  kind: CellKind | undefined;
  setKind: ((kind: CellKind) => void) | undefined;
}

/** The marks above the sheet, in their known order, and at their right a circle that fills while a cell is at work. */
export function NotebookToolbar({
  marks,
  busy,
  children,
}: {
  marks: SheetMarks;
  /** Whether a cell is at work; nothing on the page of every namespace, where no cell runs. */
  busy: boolean | undefined;
  /** What stands at the bar's far right: how the notebook is shown, and its menu. */
  children?: ReactNode;
}): ReactNode {
  const size = 16;
  return (
    <div role="toolbar" aria-label="The notebook" className="shrink-0 border-b bg-surface">
      {/* The marks stand over the sheet: as wide as it is, and in the middle as it is. */}
      <div className="mx-auto flex min-h-10 w-[calc(100%-32px)] max-w-[1180px] flex-wrap items-center gap-x-1 gap-y-1 py-1">
        <Mark
          label="Save the notebook"
          disabled={marks.save === undefined}
          onPress={() => marks.save?.()}
        >
          <Save size={size} />
        </Mark>
        <Mark label="Insert a cell below (B)" onPress={marks.add}>
          <Plus size={size + 2} />
        </Mark>
        <Mark
          label="Cut this cell (X)"
          disabled={marks.cut === undefined}
          onPress={() => marks.cut?.()}
        >
          <Scissors size={size} />
        </Mark>
        <Mark
          label="Copy this cell (C)"
          disabled={marks.copy === undefined}
          onPress={() => marks.copy?.()}
        >
          <Copy size={size} />
        </Mark>
        <Mark
          label="Paste a cell below (V)"
          disabled={marks.paste === undefined}
          onPress={() => marks.paste?.()}
        >
          <ClipboardPaste size={size} />
        </Mark>
        <Mark
          main
          label="Run this cell and go to the next (Shift Enter)"
          disabled={marks.run === undefined}
          onPress={() => marks.run?.()}
        >
          <Play size={size} fill="currentColor" />
        </Mark>
        <Mark
          label="Stop what runs"
          disabled={marks.stop === undefined}
          onPress={() => marks.stop?.()}
        >
          <Square size={size - 2} fill="currentColor" />
        </Mark>
        <Mark label="Clear the results" onPress={marks.clear}>
          <RotateCw size={size} />
        </Mark>
        <Mark
          label="Run all the cells"
          disabled={marks.runAll === undefined}
          onPress={() => marks.runAll?.()}
        >
          <FastForward size={size} fill="currentColor" />
        </Mark>
        <select
          aria-label="The kind of this cell"
          value={marks.kind ?? 'command'}
          disabled={marks.setKind === undefined}
          onChange={(event) => marks.setKind?.(event.target.value === 'text' ? 'text' : 'command')}
          className="ml-2 h-7 rounded-sm border border-line-strong bg-surface px-1.5 text-[13px] text-ink disabled:opacity-50"
        >
          <option value="command">Command</option>
          <option value="text">Text</option>
        </select>
        <span className="flex-1" />
        {busy !== undefined && (
          <Tip label={busy ? 'A cell is at work' : 'No cell is at work'}>
            <span
              role="img"
              aria-label={busy ? 'A cell is at work' : 'No cell is at work'}
              className={cx(
                'mr-2 size-3 rounded-full border-[1.5px] border-ink-secondary',
                busy && 'animate-pulse bg-ink-secondary',
              )}
            />
          </Tip>
        )}
        {children}
      </div>
    </div>
  );
}
