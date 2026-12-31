// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  createBrowserHistory,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Navigate,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router';
import type { HistoryLocation, RouterHistory } from '@tanstack/react-router';
import { lazy, Suspense, useEffect } from 'react';
import type { ReactNode } from 'react';

import { loadMarkdownView } from '../components/markdown.js';
import { Quiet } from '../components/ui.js';
import { asLeft } from '../model/map/prefix.js';
import { agentOnPage, ofThisPage } from '../model/namespaces.js';
import { holdsWelcome, notebookOfPlace } from '../model/notebook.js';
import { holdsOwnAgent, usePlaneAgents } from '../model/plane-agents.js';
import { firstScreen, screenToOpen } from '../model/screens.js';
import { AgentScreen } from '../screens/agent/screen.js';
import { AgentsLayout } from '../screens/agents/layout.js';
import { NoAgent } from '../screens/agents/start.js';
import { GitScreen } from '../screens/git/screen.js';
import { NoNotebook, NotebooksLayout, OpenNotebook } from '../screens/notebooks/screen.js';
import { Overview } from '../screens/overview.js';
import { Settings } from '../screens/settings.js';
import {
  addressIn,
  agentAddress,
  ALL_NAMESPACES,
  NAMESPACE,
  restOfPlace,
} from '../state/namespace.js';
import { useDrafts } from '../state/drafts.js';
import { askNotebooksEarly } from '../state/notebooks.js';
import { getPref } from '../state/prefs.js';
import { mapPlace, mapSearchIn } from './map-place.js';
import { agentSearch, agentsSearch, mapSearch, notebookSearch, patched } from './search.js';
import { Shell } from './shell.js';
import { embedded, framed, embeddedMap } from '../api/connection.js';
import { EmbeddedNotebook } from '../screens/notebooks/embed.js';

// The canvas and what places its blocks are a file of their own, asked
// for when the Map is first opened: a reader who never opens it pays
// nothing for it.
const MapScreen = lazy(() => import('../screens/map/screen.js'));

// Every agent, call, tab and screen has an address, and all of it
// stands after the `#`, which a browser keeps to itself and sends to
// no server: the gateway answers one document, at `/`.

const rootRoute = createRootRoute({
  component: embeddedMap
    ? lazy(() => import('../screens/map/guide.js'))
    : embedded
      ? EmbeddedNotebook
      : Shell,
});

/** A FIRST VISIT OPENS BY WHAT THE NAMESPACE HOLDS, once the plane has
 * said it: the notebooks, whose first leads to a first reply, where it
 * holds no agent of the reader's, deployed or drafted; the agents where
 * it holds some, and where the plane does not answer, so that it says so. */
function FirstVisit(): ReactNode {
  const planeAgents = usePlaneAgents();
  const { drafts } = useDrafts();
  if (planeAgents.loading) return <Quiet>Connecting to the platform…</Quiet>;
  const answered = planeAgents.error === null || planeAgents.error === undefined;
  const holdsOwn = !answered || holdsOwnAgent(planeAgents) || Object.keys(drafts).length > 0;
  return (
    <Navigate
      to={`/${firstScreen({ all: ALL_NAMESPACES, holdsOwn, welcome: holdsWelcome(NAMESPACE) })}`}
      replace
    />
  );
}

/**
 * Open the last screen the user visited. On a first visit, choose a screen based on the
 * namespace contents. Restore the saved prefix filters in the URL when reopening the Map.
 */
function Start(): ReactNode {
  const kept = getPref<string | null>('screen.last', null);
  if (kept === null) return <FirstVisit />;
  const screen = screenToOpen(kept, { all: ALL_NAMESPACES });
  if (screen === 'map') {
    return (
      <Navigate to="/map" search={asLeft(getPref<unknown>('map.prefix', undefined))} replace />
    );
  }
  return <Navigate to={`/${screen}`} replace />;
}

const startRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: Start,
});

const agentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'agents',
  component: AgentsLayout,
  validateSearch: agentsSearch,
});

const noAgentRoute = createRoute({
  getParentRoute: () => agentsRoute,
  path: '/',
  component: NoAgent,
});

const overviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'overview',
  component: Overview,
  validateSearch: agentsSearch,
});

/** Where the agents' pages begin in an address. */
const AGENTS = '/agents/';

/**
 * Open agents in their own namespace, even from the all-namespaces view or a cross-namespace
 * call. Preserve the rest of the URL and replace the intermediate history entry so Back returns
 * to the original screen.
 */
function AgentInItsNamespace(): ReactNode {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const agentId = path.startsWith(AGENTS) ? path.slice(AGENTS.length) : '';
  const page = { namespace: NAMESPACE, all: ALL_NAMESPACES };
  const agent = agentOnPage(agentId, page);
  // An id that names no agent of any namespace is shown as the page reads it.
  const elsewhere = agentId !== '' && agent.agentId !== '' && !ofThisPage(agentId, page);
  useEffect(() => {
    if (!elsewhere) return;
    // What the address carries after the agent's path: a tab, a call.
    const rest = restOfPlace(window.location.hash);
    window.location.replace(agentAddress(agent.namespace, agent.agentId, rest));
  }, [elsewhere, agentId, agent.namespace, agent.agentId]);
  // An address made while the contract and the tests were readings of
  // the Compiled tab is written over by the one that says the same
  // today, so its old word rides on no link of the screen it opened.
  const navigate = useNavigate();
  const older = useRouterState({
    select: (state) => (state.location.search as Record<string, unknown>)['reading'] !== undefined,
  });
  useEffect(() => {
    if (!older) return;
    // The router has already laid today's words over the address; the old one is taken out of it.
    void navigate({
      to: '.',
      search: (previous) => patched(previous as Record<string, unknown>, { reading: undefined }),
      replace: true,
    });
  }, [older, navigate]);
  return elsewhere ? null : <AgentScreen />;
}

const agentRoute = createRoute({
  getParentRoute: () => agentsRoute,
  path: '$',
  component: AgentInItsNamespace,
  validateSearch: agentSearch,
});

/**
 * Each Map shows one namespace. For a link into another namespace, open that namespace's Map
 * and rewrite all the agent IDs for that page. Replace the current history entry so Back works.
 * The all-namespaces view has no single Map to show.
 */
function MapOfTheNamespace(): ReactNode {
  const search = mapRoute.useSearch();
  const agentId = search.agent ?? '';
  const mark = useRouterState({ select: (state) => state.location.hash });
  const page = { namespace: NAMESPACE, all: ALL_NAMESPACES };
  const agent = agentOnPage(agentId, page);
  const elsewhere =
    !ALL_NAMESPACES && agentId !== '' && agent.agentId !== '' && !ofThisPage(agentId, page);
  useEffect(() => {
    if (!elsewhere) return;
    const there = mapSearchIn(
      search,
      { namespace: NAMESPACE, all: ALL_NAMESPACES },
      agent.namespace,
    );
    window.location.replace(addressIn(agent.namespace, mapPlace(there, mark)));
    // The address is read once, as it stood when it named an agent of another namespace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elsewhere, agent.namespace]);
  if (ALL_NAMESPACES) {
    return <Quiet className="flex-1">Choose a namespace in the top bar to see its Map.</Quiet>;
  }
  if (elsewhere) return null;
  return (
    <Suspense fallback={<Quiet className="flex-1">Opening…</Quiet>}>
      <MapScreen />
    </Suspense>
  );
}

const mapRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'map',
  component: MapOfTheNamespace,
  validateSearch: mapSearch,
});

const gitRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'git',
  component: GitScreen,
});

/**
 * The notebooks of the namespace the page stands in. A notebook is of
 * one namespace, so the page of every namespace has no notebooks to
 * show, as it has no Map: an address that names the screen there says
 * where they are.
 */
function NotebooksOfTheNamespace(): ReactNode {
  if (ALL_NAMESPACES) {
    return (
      <Quiet className="flex-1">Choose a namespace in the top bar to see its notebooks.</Quiet>
    );
  }
  return <NotebooksLayout />;
}

// Start loading the notebook list, selected notebook and Markdown renderer before rendering the
// screen. Both notebook routes use `askNotebooksEarly` to start these requests before the top
// bar's shared queries.

const notebooksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'notebooks',
  component: NotebooksOfTheNamespace,
});

const noNotebookRoute = createRoute({
  getParentRoute: () => notebooksRoute,
  path: '/',
  component: NoNotebook,
  // Where the address names none, the list leads to the notebook that opens.
  loader: () => {
    if (ALL_NAMESPACES) return;
    loadMarkdownView();
    askNotebooksEarly(undefined, getPref<string | null>('notebook.last', null));
  },
});

/** A notebook's place: where it comes from, then its name, which may hold slashes. */
const notebookRoute = createRoute({
  getParentRoute: () => notebooksRoute,
  path: '$',
  component: OpenNotebook,
  validateSearch: notebookSearch,
  loader: ({ params }) => {
    if (ALL_NAMESPACES) return;
    loadMarkdownView();
    askNotebooksEarly(notebookOfPlace(params._splat));
  },
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'settings',
  component: Settings,
});

/** A part of the settings, named after the screen: the screen reads it off the address and shows it. */
const settingsPartRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '$part',
});

const routeTree = rootRoute.addChildren([
  startRoute,
  agentsRoute.addChildren([noAgentRoute, agentRoute]),
  mapRoute,
  notebooksRoute.addChildren([noNotebookRoute, notebookRoute]),
  overviewRoute,
  gitRoute,
  settingsRoute.addChildren([settingsPartRoute]),
]);

/**
 * Keep the namespace query before the `#`. Only the part after the `#` is the route. The default
 * history combines the two queries, turning `tab=calls` into `tab=calls?ns=staging`. Use the
 * library's parser on the hash and write relative URLs so the browser preserves the page path.
 */
function placeHistory(): RouterHistory {
  const history = createBrowserHistory({
    parseLocation: (): HistoryLocation => {
      const hash = window.location.hash;
      const place = createMemoryHistory({
        initialEntries: [hash === '' ? '/' : hash.slice(1)],
      }).location;
      const state = window.history.state as HistoryLocation['state'] | null;
      return state === null ? place : { ...place, state };
    },
    createHref: (href) => `${window.location.search}#${href}`,
  });
  // Navigating the inline console must not consume the host page's Back button.
  if (framed) history.push = history.replace;
  return history;
}

export const router = createRouter({
  routeTree,
  history: embedded ? createMemoryHistory() : placeHistory(),
  defaultPreload: false,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
