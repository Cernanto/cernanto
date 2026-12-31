// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { SquareArrowOutUpRight } from 'lucide-react';
import { useMemo } from 'react';
import type { ReactNode } from 'react';

import { usePlace } from '../../../app/place.js';
import type { MapSearch } from '../../../app/search.js';
import { useAgents } from '../../../api/queries.js';
import { AgentName, Avatar, IconButton, Quiet } from '../../../components/ui.js';
import type { CallSummary } from '../../../gateway/types.gen.js';
import { dotOf } from '../../../model/agent.js';
import { newestCalls } from '../../../model/map/calls.js';
import type { Picture } from '../../../model/map/picture.js';
import type { PlaneAgents } from '../../../model/plane-agents.js';
import { useDrafts } from '../../../state/drafts.js';
import { holderWords } from '../../../state/namespace.js';
import { AgentMenu } from '../../agent/menu.js';
import { Standing } from '../../agent/screen.js';
import { NewSource, SourceTab } from '../../agent/source/tab.js';
import { AskVibe } from '../../vibe/ask.js';
import { CallLine } from './connection.js';
import { ConnectionsLine, PartHead } from './parts.js';

/** How many of an agent's calls its panel lists. */
const CALLS_SHOWN = 3;

/**
 * THE AGENT'S PANEL: who the agent is and how it stands, what it does,
 * written where it is read, and its newest calls. What it uses, what it
 * implements and its tests are the picture's own, and are changed on the
 * picture. Everything else of the agent is its own page, one press away.
 */
export function AgentPanel({
  agentId,
  picture,
  planeAgents,
  search,
  sample,
  onDiscardNew,
}: {
  agentId: string;
  picture: Picture;
  planeAgents: PlaneAgents;
  /** The Map's address as it stands. */
  search: MapSearch;
  /** The calls of the Map's reading, each once; nothing while none was read. */
  sample: readonly CallSummary[] | undefined;
  /** Discards the draft of an agent never deployed, kept to be put back. */
  onDiscardNew: (agentId: string) => void;
}): ReactNode {
  const place = usePlace();
  const shipped = useAgents();
  const { drafts } = useDrafts();
  const agent = planeAgents.byId.get(agentId);
  const draft = drafts[agentId];
  const calls = useMemo(() => newestCalls(sample ?? [], agentId, CALLS_SHOWN), [sample, agentId]);
  const connections = (
    <ConnectionsLine
      agentId={agentId}
      picture={picture}
      planeAgents={planeAgents}
      search={search}
    />
  );
  const page = (
    <IconButton
      label="Open the agent's own page"
      onClick={() => {
        place.page(agentId, { tab: 'source' });
      }}
    >
      <SquareArrowOutUpRight size={16} />
    </IconButton>
  );

  if (agent === undefined) {
    // A new agent that was never deployed stands in this browser alone.
    if (draft !== undefined && !planeAgents.loading) {
      return (
        <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
          <header className="flex shrink-0 items-start gap-3 border-b pt-3 pr-2 pb-2 pl-4">
            <Avatar agentId={draft.id} faded />
            <div className="flex min-w-0 flex-1 flex-col">
              <AgentName agentId={draft.id} className="text-left text-[15px]" />
              <span className="text-xs text-ink-muted">
                {!planeAgents.read
                  ? 'Not checked against the platform'
                  : planeAgents.occupied(draft.id)
                    ? 'An agent already uses this ID'
                    : 'Not deployed'}
              </span>
              {connections}
            </div>
            {page}
          </header>
          <NewSource
            key={draft.id}
            draft={draft}
            planeAgents={planeAgents}
            simple
            part="text"
            onDiscardNew={onDiscardNew}
          />
        </div>
      );
    }
    return (
      <Quiet className="flex-1">
        {planeAgents.loading
          ? 'Asking the platform…'
          : !planeAgents.read
            ? "The platform's agents could not be read."
            : planeAgents.occupied(agentId)
              ? `The platform's listing does not show "${agentId}" yet.`
              : `${holderWords()} has no agent named "${agentId}".`}
      </Quiet>
    );
  }

  const version = shipped.data?.versions.find(
    (entry) => entry.agentId === agentId && entry.status === 'active',
  )?.version;
  const waiting = agent.asks.length;
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex shrink-0 items-start gap-3 border-b pt-3 pr-2 pb-2 pl-4">
        <Avatar agentId={agent.id} size={36} dot={dotOf(agent.ls)} status={agent.ls.status} />
        <div className="flex min-w-0 flex-1 flex-col">
          <AgentName agentId={agent.id} className="text-left text-[15px]" />
          <Standing agent={agent} version={version} />
          {connections}
        </div>
        {(agent.ls.status === 'Failed' || agent.ls.status === 'Waiting') && (
          <AskVibe about={{ agent: agent.id }} />
        )}
        {page}
        {/* What a menu holds of one agent, a window that is open, is that agent's alone. */}
        <AgentMenu key={agent.id} agent={agent} planeAgents={planeAgents} />
      </header>
      {(calls.length > 0 || waiting > 0) && (
        <div className="flex shrink-0 flex-col gap-1 border-b px-2 pt-2 pb-2">
          {waiting > 0 && (
            <button
              type="button"
              className="flex min-h-8 items-center gap-2 rounded-md px-2 text-left text-[13px] text-ink hover:bg-hover"
              onClick={() => {
                // A person answers it in the agent's Settings, its one home.
                place.page(agentId, { tab: 'settings' });
              }}
            >
              <span className="size-2 shrink-0 rounded-full bg-accent" />
              <span className="min-w-0 flex-1">
                {waiting === 1 ? 'It waits for a person' : `${String(waiting)} wait for a person`}
              </span>
              <span className="shrink-0 text-xs text-ink-muted">Settings</span>
            </button>
          )}
          {calls.length > 0 && (
            <>
              <div className="px-2">
                <PartHead word="Calls" plain>
                  <span className="flex-1" />
                  <button
                    type="button"
                    className="font-normal tracking-normal text-ink-muted normal-case hover:text-ink"
                    onClick={() => {
                      place.page(agentId, { tab: 'calls' });
                    }}
                  >
                    All
                  </button>
                </PartHead>
              </div>
              {calls.map((call) => (
                <CallLine key={call.callId} call={call} />
              ))}
            </>
          )}
        </div>
      )}
      <SourceTab key={agent.id} agent={agent} planeAgents={planeAgents} simple part="text" />
    </div>
  );
}
