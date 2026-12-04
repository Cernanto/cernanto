// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  createBrowserHistory,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Navigate,
  useRouterState,
} from '@tanstack/react-router';
import type { HistoryLocation, RouterHistory } from '@tanstack/react-router';
import { useEffect } from 'react';
import type { ReactNode } from 'react';

import { agentOnPage, ofThisPage } from '../model/namespaces.js';
import { AgentScreen } from '../screens/agent/screen.js';
import { AgentsLayout } from '../screens/agents/layout.js';
import { NoAgent } from '../screens/agents/start.js';
import { Overview } from '../screens/overview.js';
import { Settings } from '../screens/settings.js';
import { agentAddress, ALL_NAMESPACES, NAMESPACE, restOfPlace } from '../state/namespace.js';
import { agentSearch, agentsSearch } from './search.js';
import { Shell } from './shell.js';

// Every agent, call, tab and screen has an address, and all of it
// stands after the `#`, which a browser keeps to itself and sends to
// no server: the gateway answers one document, at `/`.

const rootRoute = createRootRoute({ component: Shell });

/** The UI opens on its agents: the address of nothing leads to them. */
function Start(): ReactNode {
  return <Navigate to="/agents" replace />;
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
 * AN AGENT'S PAGE STANDS IN THE NAMESPACE THE AGENT IS OF. A page shows
 * one namespace, and a way on it may name an agent of another: a
 * platform agent an agent of the namespace called, the caller of a
 * platform agent's call, or any agent on the page that shows every
 * namespace at once. Such an address is opened in the agent's own
 * namespace, with what it carried after the agent, in the place of the
 * address that named it, so the bar follows and Back returns to where
 * the reader came from.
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
  return elsewhere ? null : <AgentScreen />;
}

const agentRoute = createRoute({
  getParentRoute: () => agentsRoute,
  path: '$',
  component: AgentInItsNamespace,
  validateSearch: agentSearch,
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'settings',
  component: Settings,
});

const routeTree = rootRoute.addChildren([
  startRoute,
  agentsRoute.addChildren([noAgentRoute, agentRoute]),
  overviewRoute,
  settingsRoute,
]);

/**
 * A PLACE IS WHAT STANDS AFTER THE `#`, ALONE. The page's own query,
 * before the `#`, names the namespace the page stands in and is no part
 * of a place. The library's own hash history reads that query into every
 * place's search, written after the place's own (`tab=calls?ns=staging`,
 * which is no tab), so the history is made here from the library's own
 * parts: a place is read off the hash by the library's parser, and an
 * address keeps the page's path and query before it.
 */
function placeHistory(): RouterHistory {
  return createBrowserHistory({
    parseLocation: (): HistoryLocation => {
      const hash = window.location.hash;
      const place = createMemoryHistory({
        initialEntries: [hash === '' ? '/' : hash.slice(1)],
      }).location;
      const state = window.history.state as HistoryLocation['state'] | null;
      return state === null ? place : { ...place, state };
    },
    createHref: (href) => `${window.location.pathname}${window.location.search}#${href}`,
  });
}

export const router = createRouter({
  routeTree,
  history: placeHistory(),
  defaultPreload: false,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
