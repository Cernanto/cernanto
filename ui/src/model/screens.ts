// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// THE SCREENS OF THE RAIL, AND THE ONE A PAGE OPENS ON. An address
// names its screen after the `#`. Where it names none, the page opens
// on the screen its reader left: the one who watches comes back to the
// Map or the Overview, and the one who writes to the agent in work. A
// first visit has nothing kept and opens on the agents, where the first
// reply is.

/** The screens the rail leads to, in the rail's own order. */
export const SCREENS = ['map', 'agents', 'overview', 'git', 'settings'] as const;

/** One screen of the rail. */
export type Screen = (typeof SCREENS)[number];

/**
 * The screen a place stands on. An agent's page is the Agents screen,
 * and a path that names no screen is the Agents screen too.
 *
 * @param pathname - The path of the place the page is at, after the `#`.
 * @example screenOf('/agents/desk/router'); // 'agents'
 * @example screenOf('/map'); // 'map'
 */
export function screenOf(pathname: string): Screen {
  const first = pathname.split('/').find((part) => part !== '');
  return SCREENS.find((screen) => screen === first) ?? 'agents';
}

/**
 * The screen a place is kept as, for the next opening. THE ADDRESS OF
 * NOTHING KEEPS NOTHING, since it is where a page opens and no place a
 * reader chose; and Settings keeps nothing either: it is gone to for
 * one change and left, and nobody means to come back to it.
 *
 * @param pathname - The path of the place the page is at, after the `#`.
 * @returns The screen to keep, or nothing where the place keeps none.
 * @example screenToKeep('/map'); // 'map'
 * @example screenToKeep('/'); // undefined
 * @example screenToKeep('/settings'); // undefined
 */
export function screenToKeep(pathname: string): Screen | undefined {
  const first = pathname.split('/').find((part) => part !== '');
  if (first === undefined) return undefined;
  const screen = screenOf(pathname);
  return screen === 'settings' ? undefined : screen;
}

/**
 * The screen a page opens on when its address names none: the one its
 * reader left, and the agents where nothing was kept, where what was
 * kept is no screen, and where the page has no such screen, as the
 * page of every namespace has no Map.
 *
 * @param kept - What the browser kept as the screen left last.
 * @param page.all - Whether the page shows every namespace at once.
 * @example screenToOpen('map', { all: false }); // 'map'
 * @example screenToOpen('map', { all: true }); // 'agents'
 * @example screenToOpen(null, { all: false }); // 'agents'
 */
export function screenToOpen(kept: unknown, page: { all: boolean }): Screen {
  const screen = SCREENS.find((one) => one === kept);
  if (screen === undefined || screen === 'settings') return 'agents';
  return screen === 'map' && page.all ? 'agents' : screen;
}
