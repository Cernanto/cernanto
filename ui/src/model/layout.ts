// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// How the screen lays itself out by the window's width.

/** The window from which the agent list and an agent stand side by
 * side; on a narrower one they are the screen one at a time, the list
 * first. It is the stylesheet's own middle width. */
export const BESIDE = '(min-width: 768px)';

/** The window's width from which an agent's info stands open before
 * the reader chose: on a narrower window the open column leaves the
 * conversation too little to be read by its two sides. */
export const SIDE_PANEL_FROM = 1440;

/**
 * Whether an agent's info stands open: as the reader last chose, and
 * before they chose, open on a wide window and closed on a narrow one.
 * What it holds, how the agent stands, is worth the room where there is
 * room.
 *
 * @param chosen - What the reader chose with the info's button; null before they pressed it.
 * @param wide - Whether the window is at least `SIDE_PANEL_FROM` wide.
 */
export function sidePanelOpen(chosen: boolean | null, wide: boolean): boolean {
  return chosen ?? wide;
}

/** What the right column holds: the open agent's info, the coding
 * assistant, or nothing. */
export type ColumnShown = 'info' | 'assistant' | 'none';

/**
 * What the right column holds. It holds one thing at a time or is
 * closed, as the reader last chose with its two buttons: opening one
 * thing takes the other's place, and closing what is open leaves the
 * column closed. Before they chose, it stands as the agent's info did
 * while that was the column's one thing: as the reader chose with its
 * button, and before that open on a wide window and closed on a narrow
 * one.
 *
 * @param chosen - What the reader chose with the column's buttons; anything else before they pressed one.
 * @param info - What the reader chose with the info's button while it was the column's one thing; null before they pressed it.
 * @param wide - Whether the window is at least `SIDE_PANEL_FROM` wide.
 */
export function columnShown(chosen: unknown, info: boolean | null, wide: boolean): ColumnShown {
  if (chosen === 'info' || chosen === 'assistant' || chosen === 'none') return chosen;
  return sidePanelOpen(info, wide) ? 'info' : 'none';
}
