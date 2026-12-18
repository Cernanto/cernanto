// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import type { ReactNode } from 'react';

import { wordsOf } from '../../api/plane.js';
import { Quiet } from '../../components/ui.js';
import { WelcomeLink } from '../../components/welcome-link.js';
import { agentToOpen, usePlaneAgents } from '../../model/plane-agents.js';
import { useDrafts } from '../../state/drafts.js';
import { ALL_NAMESPACES, holderWords } from '../../state/namespace.js';
import { usePref } from '../../state/prefs.js';
import { useListBeside } from '../../state/vibe.js';

const route = getRouteApi('/agents/');

/**
 * The Agents screen where the address names no agent. Beside the list
 * it never stands empty: it opens the agent the reader had open last,
 * as a chat opens on its last conversation, or else the first of their
 * own; and a plane that holds none of theirs says so, with the way to
 * the notebook that leads to a first reply. On a narrow window the list is the screen, so nothing is
 * opened for the reader. An address of the table of agents made while
 * the table stood here still leads to it, on the Overview.
 */
export function NoAgent(): ReactNode {
  const planeAgents = usePlaneAgents();
  const search = route.useSearch();
  const navigate = useNavigate();
  const beside = useListBeside();
  const { drafts } = useDrafts();
  const [last] = usePref<string | null>('list.last', null);
  // The table's own words in an address: its view, its order, a state it is narrowed to.
  const table =
    search.view !== undefined || search.sort !== undefined || search.status !== undefined;
  // The one open last is opened as soon as the plane's agents are read. Without one, the
  // choice is by the agents' newest calls, and waits until each was read: it is made once.
  const kept =
    last !== null && (drafts[last] !== undefined || planeAgents.byId.has(last)) ? last : undefined;
  // The page of every namespace is the list of the whole plane: an agent
  // opened there opens in its own namespace, so none is opened for the reader.
  const asking =
    planeAgents.loading || (!ALL_NAMESPACES && kept === undefined && !planeAgents.callsRead);
  const open = asking || ALL_NAMESPACES ? undefined : (kept ?? agentToOpen(planeAgents, null));

  useEffect(() => {
    if (table) {
      void navigate({ to: '/overview', search, replace: true });
    } else if (beside && open !== undefined) {
      void navigate({ to: '/agents/$', params: { _splat: open }, search, replace: true });
    }
  }, [table, beside, open, search, navigate]);

  if (planeAgents.error !== null && planeAgents.error !== undefined) {
    return (
      <Quiet>
        The plane does not answer.
        <span className="mt-1 block text-xs">{wordsOf(planeAgents.error)}</span>
      </Quiet>
    );
  }
  if (table || asking) return <Quiet>Asking the plane…</Quiet>;
  if (ALL_NAMESPACES) {
    return (
      <Quiet>
        Every namespace of this plane.
        <span className="mt-1 block text-xs">An agent opens in its own namespace.</span>
      </Quiet>
    );
  }
  // An agent is being opened; for the moment before it stands, nothing does.
  if (open !== undefined) return null;
  return (
    <Quiet className="flex-1">
      {holderWords()} holds no agent yet.
      <WelcomeLink className="mt-1 block" />
    </Quiet>
  );
}
