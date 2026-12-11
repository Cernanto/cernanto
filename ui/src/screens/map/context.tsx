// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { createContext, useContext, useSyncExternalStore } from 'react';

import type { Drawn, DrawnLine } from '../../model/map/drawn.js';
import type { MapThing, Picture } from '../../model/map/picture.js';
import type { Chosen } from '../../model/map/spotlight.js';
import type { PlaneAgents } from '../../model/plane-agents.js';

// What every part of the Map's picture is handed: the picture itself,
// what is chosen on it, and the acts a press or a pull makes. A block
// and a line read it and ask it; none of them keeps a state of its own
// of what the picture holds.

/** Where the field that adds stands open: under what holds the +, an
 * agent's block or its tests, or where a pulled line was let go over
 * the ground. What holds the + is named by the id its block goes by. */
export type AddAt =
  | { at: 'block'; id: string }
  | {
      at: 'ground';
      /** What the line was pulled from: an agent, or an agent's tests. */
      id: string;
      /** Where it was let go, and where it began, in the canvas's own pixels. */
      x: number;
      y: number;
      fromX: number;
      fromY: number;
    };

/** What a part of the picture reads and asks. */
export interface MapView {
  /** What the Map draws: the namespace, or what of it stands under the ticked prefixes. */
  picture: Picture;
  /** The namespace whole, whatever is drawn of it. */
  whole: Picture;
  /** For an agent that is drawn, the agents that use it and are not drawn. */
  usedBy: ReadonlyMap<string, string[]>;
  drawn: Drawn;
  names: ReadonlyMap<string, string>;
  /** Whether the Map is drawn in full. */
  full: boolean;
  planeAgents: PlaneAgents;
  /** The package each agent runs, by the agent's id: what a thing's picture is asked with. */
  packages: ReadonlyMap<string, string>;
  chosen: Chosen | undefined;
  /** Whether something is lit apart from the rest: what is chosen, or a filter. */
  spotlit: boolean;
  /** Where the field that adds stands open. */
  adding: AddAt | undefined;
  /** Whether the page may write: it stands in one namespace. */
  writes: boolean;
  chooseAgent: (agentId: string) => void;
  chooseTests: (agentId: string) => void;
  /** Chooses a small thing of an agent: what it uses, what its tests name, the document it implements. */
  chooseThing: (thing: MapThing) => void;
  /** Why a block cannot take a line pulled from an agent or from its
   * tests, in words; `granted` where it is there already, nothing
   * where it can. */
  refusal: (from: string, block: string) => string | undefined;
  /** A + was pressed: an agent's, or its tests'. */
  toggleAdd: (holder: string) => void;
  /** Takes the entry a line was drawn from off its source. */
  removeLine: (line: DrawnLine) => void;
  /** Takes a small thing's entry off its source. */
  removeThing: (thing: MapThing) => void;
  /** Puts back an entry that a draft took off. */
  putBackLine: (line: DrawnLine) => void;
  /** The bin of a block: a draft never deployed is discarded, an agent of the plane asked about. */
  removeAgent: (agentId: string) => void;
}

export const MapContext = createContext<MapView | undefined>(undefined);

/** What the picture's parts are handed. */
export function useMapView(): MapView {
  const view = useContext(MapContext);
  if (view === undefined) throw new Error('a part of the Map stands on no Map');
  return view;
}

// THE LINE UNDER THE POINTER changes at every move of the pointer. It
// is kept apart from what the picture's parts are handed, so that a
// move draws again the line it names and the line it named before, and
// no other part: handed with the rest, every block and every line of a
// large namespace was drawn again at each move.

/** The line under the pointer, and who hears of it. */
export interface Hot {
  set: (line: string | undefined) => void;
  get: () => string | undefined;
  subscribe: (heard: () => void) => () => void;
}

/** Keeps the line under the pointer for one Map. */
export function makeHot(): Hot {
  let line: string | undefined;
  const listeners = new Set<() => void>();
  return {
    set: (next) => {
      if (next === line) return;
      line = next;
      for (const heard of listeners) heard();
    },
    get: () => line,
    subscribe: (heard) => {
      listeners.add(heard);
      return () => {
        listeners.delete(heard);
      };
    },
  };
}

export const HotContext = createContext<Hot | undefined>(undefined);

/** Whether a line is the one under the pointer: its reader is drawn
 * again when that changes for this line, and at no other move. */
export function useIsHot(line: string): boolean {
  const hot = useContext(HotContext);
  if (hot === undefined) throw new Error('a part of the Map stands on no Map');
  return useSyncExternalStore(hot.subscribe, () => hot.get() === line);
}
