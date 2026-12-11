// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { Popover } from 'radix-ui';
import type { ReactNode } from 'react';

import { chosenOnMap } from '../../../app/map-place.js';
import type { MapSearch } from '../../../app/search.js';
import { TypeSign } from '../../../components/agent-type.js';
import { AgentName, Avatar, cx } from '../../../components/ui.js';
import { dotOf } from '../../../model/agent.js';
import type { MapAgent, Picture } from '../../../model/map/picture.js';
import type { PlaneAgents } from '../../../model/plane-agents.js';
import { Colleagues } from '../../agent/panel.js';

// The parts the Map's panels are made of: an agent told as a line, a
// part's head, and the line of an agent's connections.

/** An agent as a panel tells it: its picture, its whole id, its kind and how it stands. */
export function Party({
  agent,
  id,
  word,
  to,
}: {
  /** The agent as the Map draws it; none for one the namespace does not hold. */
  agent: MapAgent | undefined;
  id: string;
  /** What is said of it at its right. */
  word?: ReactNode;
  /** The Map's address the line leads to: the agent chosen. */
  to?: MapSearch | undefined;
}): ReactNode {
  const line = agent?.ls;
  const inner = (
    <>
      <Avatar
        agentId={id}
        size={28}
        dot={line === undefined || agent?.unborn === true ? undefined : dotOf(line)}
        status={line?.status}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <AgentName agentId={id} className="text-left text-[14px]" />
        <span className="flex items-center gap-1 text-xs text-ink-muted">
          {agent === undefined ? (
            'The plane does not have it'
          ) : (
            <>
              <TypeSign type={agent.type} size={11} />
              {agent.type} ·{' '}
              {agent.discarded ? 'Discarded' : agent.unborn ? 'Not deployed' : (line?.status ?? '')}
            </>
          )}
        </span>
      </div>
      {word !== undefined && <span className="shrink-0 text-xs text-ink-muted">{word}</span>}
    </>
  );
  const frame = 'flex items-center gap-2.5 rounded-md';
  if (to === undefined) return <div className={frame}>{inner}</div>;
  return (
    <Link to="/map" search={to} className={cx(frame, '-mx-1.5 px-1.5 py-0.5 hover:bg-hover')}>
      {inner}
    </Link>
  );
}

/** The small head of a part of a panel, under a line; `plain` where the part before it ends in a line of its own. */
export function PartHead({
  word,
  plain = false,
  children,
}: {
  word: string;
  plain?: boolean;
  children?: ReactNode;
}): ReactNode {
  return (
    <div
      className={cx(
        'flex items-center gap-2 text-[11px] font-semibold tracking-wider text-ink-muted uppercase',
        !plain && 'border-t pt-3',
      )}
    >
      {word}
      {children}
    </div>
  );
}

/**
 * THE LINE OF AN AGENT'S CONNECTIONS, under its name in its panel's
 * head: "Used by 3 · uses 2", and for an interface "served by 2". A
 * press opens the lists the Agent info column has, and each entry opens
 * that connection. At the fitted size of a large namespace two lines
 * run a few pixels of the screen apart, so the list is the surer way to
 * a connection, and it is the keyboard's way.
 */
export function ConnectionsLine({
  agentId,
  picture,
  planeAgents,
  search,
}: {
  agentId: string;
  picture: Picture;
  planeAgents: PlaneAgents;
  /** The Map's address as it stands. */
  search: MapSearch;
}): ReactNode {
  const stands = picture.lines.filter(
    (line) => line.standing === 'plane' || line.standing === 'draft' || line.standing === 'gone',
  );
  const users = stands.filter((line) => line.kind === 'uses' && line.to === agentId);
  const uses = stands.filter((line) => line.kind === 'uses' && line.from === agentId);
  const servedBy = stands.filter((line) => line.kind === 'serves' && line.from === agentId);
  const implemented = stands.filter((line) => line.kind === 'serves' && line.to === agentId);
  const things = picture.byId.get(agentId)?.things ?? [];
  const words = [
    users.length > 0 ? `Used by ${String(users.length)}` : '',
    uses.length + things.length > 0 ? `uses ${String(uses.length + things.length)}` : '',
    servedBy.length > 0 ? `served by ${String(servedBy.length)}` : '',
    implemented.length > 0 ? `implements ${String(implemented.length)}` : '',
  ].filter((word) => word !== '');
  if (words.length === 0) return null;
  const said = words.join(' · ');
  /** A line of a list as the way to the connection with the agent it names. */
  const way =
    (to: (id: string) => MapSearch) =>
    (id: string, line: ReactNode, frame: string): ReactNode => (
      <Link to="/map" search={to(id)} className={frame} title={`Open the connection with ${id}`}>
        {line}
      </Link>
    );
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="mt-0.5 flex items-center gap-1 self-start rounded-sm text-left text-xs text-ink-secondary hover:text-ink"
          aria-label={`${said}. Open its connections`}
        >
          {said.charAt(0).toUpperCase()}
          {said.slice(1)}
          <ChevronRight size={12} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} className="sheet z-[60]">
          <div className="max-h-[60vh] w-[300px] max-w-[calc(100vw-24px)] overflow-y-auto px-3 py-1.5">
            <Colleagues
              title="Used by"
              ids={users.map((line) => line.from)}
              planeAgents={planeAgents}
              way={way((id) =>
                chosenOnMap(search, { kind: 'line', from: id, to: agentId, serves: false }),
              )}
            />
            <Colleagues
              title="Uses"
              ids={[...uses.map((line) => line.to), ...things.map((thing) => thing.entry)]}
              planeAgents={planeAgents}
              way={way((id) =>
                chosenOnMap(search, { kind: 'line', from: agentId, to: id, serves: false }),
              )}
            />
            <Colleagues
              title="Served by"
              ids={servedBy.map((line) => line.to)}
              planeAgents={planeAgents}
              way={way((id) =>
                chosenOnMap(search, { kind: 'line', from: agentId, to: id, serves: true }),
              )}
            />
            <Colleagues
              title="Implements"
              ids={implemented.map((line) => line.from)}
              planeAgents={planeAgents}
              way={way((id) =>
                chosenOnMap(search, { kind: 'line', from: id, to: agentId, serves: true }),
              )}
            />
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
