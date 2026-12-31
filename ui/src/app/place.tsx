// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { createContext, useContext, useMemo } from 'react';
import type { MouseEventHandler, ReactNode } from 'react';
import { embedded } from '../api/connection.js';

import { chosenOnMap, onMap, openOnMap, patchedOnMap } from './map-place.js';
import { agentSearch, mapSearch, patched } from './search.js';
import type { AgentSearch, MapSearch, Patch } from './search.js';

// WHERE AN AGENT'S PARTS STAND. An agent's tabs, its calls, its menu
// and a conversation are shown by two screens, the agents' page and the
// Map, and each of them says which agent is open, which tab, which call
// and which file, and opens another. None of them reads an address of
// its own: the screen they stand on hands them one value, the place,
// and they read it and ask it. On the agents' page the place is that
// page's address, an agent's id in its path. On the Map it is the Map's
// address, where an agent that is opened is an agent whose block is
// chosen, so nothing a part does takes the reader off the picture; what
// only an agent's own page has, its conversation and its other tabs, is
// asked of the place by name, and leads to that page from either screen.

/** How an address is taken: over the one before it, or after it. */
export interface How {
  /** Written over the address the reader is at, so Back does not return to it. */
  replace?: boolean;
  /** The mark after the address, said once: the function a search chose, a part of Settings. */
  mark?: string;
}

/** Where an agent's parts stand, and the way to open another thing there. */
export interface Place {
  /** The screen that hosts them. */
  host: 'agents' | 'map';
  /** The agent that is open; the empty text where none is. */
  agentId: string;
  /** What is open of it, in the agents' page's words: a tab none names is Trace. */
  search: AgentSearch;
  /** The mark after the address: empty where it has none. */
  mark: string;
  /** Lays a change over what is open of the agent. */
  patch: (change: Patch<AgentSearch>, how?: How) => void;
  /** Opens an agent, with what is to be open of it; with nothing named, as the screen opens one. */
  open: (agentId: string, search?: AgentSearch, how?: How) => void;
  /** Opens an agent's own page, whichever screen the reader is on: what
   * is asked for stands on that page alone, a tab, its send box. */
  page: (agentId: string, search?: AgentSearch, how?: How) => void;
  /** Leaves the agent: to the list of them, or to the picture with nothing chosen. */
  leave: () => void;
  /** Takes the mark off the address once it was read. */
  dropMark: () => void;
  /** The Map's address for an agent opened on it; only the Map's place makes one. */
  onMap?: {
    of: (agentId: string, search: AgentSearch | undefined) => MapSearch;
    patched: (change: Patch<AgentSearch>) => MapSearch;
  };
}

const PlaceContext = createContext<Place | undefined>(undefined);

/** Where the agents' pages begin in an address. */
const AGENTS = '/agents/';

/** An agent's id as a path writes it. */
function idOfPath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/**
 * Hands the place to everything the window shows: the Map's while the
 * reader is on the Map, the agents' page's on every other screen.
 */
export function PlaceProvider({ children }: { children: ReactNode }): ReactNode {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // What the address says after its place is read as an object alone:
  // each screen's own reader says what it holds.
  const said = useRouterState({ select: (state): unknown => state.location.search });
  const mark = useRouterState({ select: (state) => state.location.hash });
  const place = useMemo((): Place => {
    const read = Object(said) as object;
    const page: Place['page'] = (to, open, how) => {
      void navigate({
        to: '/agents/$',
        params: { _splat: to },
        ...(open === undefined ? {} : { search: open }),
        ...(how?.replace === true ? { replace: true } : {}),
        ...(how?.mark === undefined ? {} : { hash: how.mark }),
      });
    };
    if (pathname === '/map') {
      const here = mapSearch(read);
      return {
        host: 'map',
        agentId: here.agent ?? '',
        search: openOnMap(here),
        mark,
        // A change is laid over the address as it stands when it is
        // made, which may be later than this place was read.
        patch: (change, how) => {
          void navigate({
            to: '/map',
            search: (previous: object) => patchedOnMap(mapSearch(previous), change),
            ...(how?.replace === true ? { replace: true } : {}),
            ...(how?.mark === undefined ? {} : { hash: how.mark }),
          });
        },
        open: (agentId, search, how) => {
          void navigate({
            to: '/map',
            search: (previous: object) => onMap(mapSearch(previous), agentId, search),
            ...(how?.replace === true ? { replace: true } : {}),
            ...(how?.mark === undefined ? {} : { hash: how.mark }),
          });
        },
        page,
        leave: () => {
          void navigate({
            to: '/map',
            search: (previous: object) => chosenOnMap(mapSearch(previous), undefined),
          });
        },
        dropMark: () => {
          void navigate({
            to: '/map',
            search: (previous: object) => mapSearch(previous),
            replace: true,
          });
        },
        onMap: {
          of: (agentId, search) => onMap(here, agentId, search),
          patched: (change) => patchedOnMap(here, change),
        },
      };
    }
    const agentId = pathname.startsWith(AGENTS) ? idOfPath(pathname.slice(AGENTS.length)) : '';
    const search = agentSearch(read);
    return {
      host: 'agents',
      agentId,
      search,
      mark,
      patch: (change, how) => {
        void navigate({
          to: '/agents/$',
          params: { _splat: agentId },
          search: (previous: object) => patched(agentSearch(previous), change),
          ...(how?.replace === true ? { replace: true } : {}),
          ...(how?.mark === undefined ? {} : { hash: how.mark }),
        });
      },
      open: page,
      page,
      leave: () => {
        void navigate({ to: '/agents' });
      },
      dropMark: () => {
        void navigate({
          to: '/agents/$',
          params: { _splat: agentId },
          search: (previous: object) => agentSearch(previous),
          replace: true,
        });
      },
    };
  }, [pathname, said, mark, navigate]);
  return <PlaceContext.Provider value={place}>{children}</PlaceContext.Provider>;
}

/** The place the screen handed down. */
export function usePlace(): Place {
  const place = useContext(PlaceContext);
  if (place === undefined) throw new Error('a part of an agent stands on no screen');
  return place;
}

/**
 * A link that opens an agent where the reader is: its page on the
 * agents' screen, its block on the Map. With `patch` it lays a change
 * over what is open of the agent that is open.
 */
export function PlaceLink({
  agent,
  open,
  patch,
  mark,
  exact = false,
  className,
  title,
  onClick,
  children,
  'aria-current': current,
  'aria-label': label,
}: {
  /** The agent to open; the one that is open where `patch` is given. */
  agent?: string;
  /** What is to be open of it. */
  open?: AgentSearch;
  /** A change laid over what is open of the agent that is open. */
  patch?: Patch<AgentSearch>;
  mark?: string;
  /** Whether the link counts as the reader's own place only where the whole address is the same. */
  exact?: boolean;
  className?: string;
  title?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  children?: ReactNode;
  'aria-current'?: 'page' | undefined;
  'aria-label'?: string;
}): ReactNode {
  const place = usePlace();
  // An embedded notebook can have its own workspace. The full console has no trace
  // or deployed agent corresponding to these links.
  if (embedded) return <span>{children}</span>;
  const rest = {
    ...(className === undefined ? {} : { className }),
    ...(title === undefined ? {} : { title }),
    ...(onClick === undefined ? {} : { onClick }),
    ...(current === undefined ? {} : { 'aria-current': current }),
    ...(label === undefined ? {} : { 'aria-label': label }),
    ...(mark === undefined ? {} : { hash: mark }),
    ...(exact ? { activeOptions: { exact: true, includeSearch: true } } : {}),
  };
  if (place.onMap !== undefined) {
    const to =
      patch !== undefined
        ? place.onMap.patched(patch)
        : place.onMap.of(agent ?? place.agentId, open);
    return (
      <Link to="/map" search={to} {...rest}>
        {children}
      </Link>
    );
  }
  if (patch !== undefined) {
    return (
      <Link
        to="/agents/$"
        params={{ _splat: place.agentId }}
        search={patched(place.search, patch)}
        {...rest}
      >
        {children}
      </Link>
    );
  }
  return (
    <Link
      to="/agents/$"
      params={{ _splat: agent ?? place.agentId }}
      {...(open === undefined ? {} : { search: open })}
      {...rest}
    >
      {children}
    </Link>
  );
}
