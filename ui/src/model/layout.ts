// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Responsive layout for the agent list and side panels.

/**
 * Match the stylesheet's medium breakpoint. Below it, show the list and the selected agent one
 * at a time, starting with the list.
 */
export const BESIDE = '(min-width: 768px)';

/** Open the info panel by default only when the conversation has room for both sides. */
export const SIDE_PANEL_FROM = 1440;
/** A selected Map item has room for its inspector without the agent list. */
export const MAP_PANEL_FROM = 1000;

/**
 * Honor the saved preference. Use the width of the window only until the user makes a choice.
 * @param chosen - Saved info-panel preference, or null until the user chooses.
 * @param wide - Whether the window is at least `SIDE_PANEL_FROM` wide.
 */
export function sidePanelOpen(chosen: boolean | null, wide: boolean): boolean {
  return chosen ?? wide;
}

/** The right column shows agent information, the assistant or neither. */
export type ColumnShown = 'info' | 'assistant' | 'none';

/**
 * Opening one panel replaces the other. Closing it leaves the column empty. If the user has no
 * saved selection, honor the older info-panel preference before falling back to the window
 * width.
 * @param chosen - Saved panel selection, if any.
 * @param info - Earlier info-panel preference, or null if the user never set it.
 * @param wide - Whether the window is at least `SIDE_PANEL_FROM` wide.
 */
export function columnShown(chosen: unknown, info: boolean | null, wide: boolean): ColumnShown {
  if (chosen === 'info' || chosen === 'assistant' || chosen === 'none') return chosen;
  return sidePanelOpen(info, wide) ? 'info' : 'none';
}
