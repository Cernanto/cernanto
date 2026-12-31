// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { namespaceAddresses } from '@cernanto/package-format/browser';
import { Check, FlaskConical } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

import { PLANE_ORIGIN } from '../../../api/plane.js';
import { chosenOnMap } from '../../../app/map-place.js';
import type { MapSearch } from '../../../app/search.js';
import { FoldHead } from '../../../components/fold-head.js';
import { KindMark } from '../../../components/party.js';
import { Button, Count, Moment, Quiet, Tag } from '../../../components/ui.js';
import type { MapAgent, Picture } from '../../../model/map/picture.js';
import { figuresOf } from '../../../model/map/spotlight.js';
import type { PlaneAgents } from '../../../model/plane-agents.js';
import { factMoment } from '../../../model/time.js';
import { NAMESPACE } from '../../../state/namespace.js';
import { useDrafts } from '../../../state/drafts.js';
import { useClock, usePref } from '../../../state/prefs.js';
import { AddressRows } from '../../agent/addresses.js';
import { NewSource, SourceTab } from '../../agent/source/tab.js';
import { Party } from './parts.js';

/**
 * THE TESTS PANEL: the agent, how the tests of the package it runs
 * stand, and what its source says of its tests, in its own text. What
 * the tests use is drawn from the tests on the picture, and a mock is
 * told on the agent's own connection with what it replaces: both are
 * changed there. A mock of an agent that the agent does not use has no
 * connection to be told on, and is said here. THE CHECK IS THE
 * DEPLOYED PACKAGE'S, AND SAYS SO: it is read from the stamp of the
 * package the plane runs and says nothing of a draft, whose tests a
 * deploy runs.
 */
export function TestsPanel({
  agent,
  planeAgents,
  search,
  writes,
  onUnmock,
  onDiscardNew,
}: {
  agent: MapAgent;
  planeAgents: PlaneAgents;
  search: MapSearch;
  writes: boolean;
  /** Has the tests replace an agent with a mock no more. */
  onUnmock: (agentId: string) => void;
  /** Discards the draft of an agent never deployed, kept to be put back. */
  onDiscardNew: (agentId: string) => void;
}): ReactNode {
  const [clock] = useClock();
  const { drafts } = useDrafts();
  const deployed = planeAgents.byId.get(agent.id);
  const draft = drafts[agent.id];
  const verified = agent.entry?.verified?.at;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-3 border-b px-4 pt-4 pb-3">
        <Party
          agent={agent}
          id={agent.id}
          to={chosenOnMap(search, { kind: 'agent', id: agent.id })}
        />
        <div className="flex items-start gap-2 text-[13px] text-ink">
          {agent.type === 'loop' ? (
            <span className="text-ink-muted">
              A coding assistant handles each call to a loop agent. Loop agents skip tests.
            </span>
          ) : agent.unborn ? (
            <span className="text-ink-muted">Tests run when you first deploy this agent.</span>
          ) : verified === undefined ? (
            <>
              <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" />
              <span>The deployed package has no record of passing its tests.</span>
            </>
          ) : (
            <>
              <Check
                size={14}
                strokeWidth={2.5}
                className="mt-0.5 shrink-0"
                style={{ color: agent.draft ? 'var(--ink-muted)' : 'var(--ui-green)' }}
              />
              <span>
                The deployed package passed{' '}
                <Moment at={verified}>{factMoment(verified, clock)}</Moment>
                {agent.draft && (
                  <span className="block text-xs text-ink-muted">
                    Deploy this draft to run its tests.
                  </span>
                )}
              </span>
            </>
          )}
        </div>
        {agent.strayMocks.map((agentId) => (
          <div key={agentId} className="flex items-start gap-2 text-[13px] text-ink">
            <span className="min-w-0 flex-1 leading-snug">
              The tests replace <span className="mono text-[12px]">{agentId}</span> with a mock, and
              the agent does not use it.
            </span>
            {writes && (
              <Button
                small
                look="quiet"
                onClick={() => {
                  onUnmock(agentId);
                }}
              >
                Remove
              </Button>
            )}
          </div>
        ))}
      </div>
      {deployed !== undefined ? (
        <SourceTab key={agent.id} agent={deployed} planeAgents={planeAgents} simple part="tests" />
      ) : draft !== undefined ? (
        // An agent never deployed is its draft: its tests are written here as its source is.
        <NewSource
          key={agent.id}
          draft={draft}
          planeAgents={planeAgents}
          simple
          part="tests"
          onDiscardNew={onDiscardNew}
        />
      ) : (
        <Quiet>Couldn't read this agent's source.</Quiet>
      )}
    </div>
  );
}

/** One line of the legend: a small drawing, and its words. */
function LegendRow({ words, children }: { words: string; children: ReactNode }): ReactNode {
  return (
    <div className="flex min-h-[26px] items-center gap-3 text-[13px] text-ink">
      <span className="flex h-6 w-[76px] shrink-0 items-center justify-center">{children}</span>
      <span className="min-w-0 flex-1 leading-snug">{words}</span>
    </div>
  );
}

const FLOW = 'var(--accent)';

/** A line as the legend draws it, lying: where it leaves at the left, where it arrives at the right. */
function LineSample({
  stroke = 'var(--border-strong)',
  dashes,
  leaves = 'ring',
  filled = false,
  arrow = true,
  stream = false,
  band = false,
  width = 1.4,
  round = false,
}: {
  stroke?: string;
  dashes?: string;
  /** Fine dots: the ends of each dash are round. */
  round?: boolean;
  leaves?: 'ring' | 'diamond';
  /** A diamond that is filled: the default's. */
  filled?: boolean;
  arrow?: boolean;
  stream?: boolean;
  /** The band alone, which stands still. */
  band?: boolean;
  width?: number;
}): ReactNode {
  return (
    <svg width={72} height={16} viewBox="0 0 72 16" aria-hidden="true">
      {(stream || band) && (
        <line
          x1={8}
          y1={8}
          x2={62}
          y2={8}
          stroke={FLOW}
          strokeOpacity={0.16}
          strokeWidth={11}
          strokeLinecap="round"
        />
      )}
      <line
        x1={8}
        y1={8}
        x2={arrow ? 60 : 66}
        y2={8}
        stroke={stroke}
        strokeWidth={width}
        strokeOpacity={stream || band ? 0.45 : 1}
        {...(dashes === undefined ? {} : { strokeDasharray: dashes })}
        {...(round ? { strokeLinecap: 'round' as const } : {})}
      />
      {stream && (
        <>
          <line
            x1={9}
            y1={8}
            x2={60}
            y2={8}
            stroke={FLOW}
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray="0.1 8.9"
          />
          <line
            x1={11}
            y1={5}
            x2={60}
            y2={5}
            stroke={FLOW}
            strokeOpacity={0.6}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeDasharray="0.1 12.9"
          />
          <line
            x1={14}
            y1={11}
            x2={60}
            y2={11}
            stroke={FLOW}
            strokeOpacity={0.6}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeDasharray="0.1 10.9"
          />
        </>
      )}
      {leaves === 'ring' ? (
        <circle
          cx={6}
          cy={8}
          r={2.6}
          fill="var(--surface)"
          stroke={stroke === 'var(--border-strong)' ? 'var(--ink-muted)' : stroke}
          strokeWidth={1.2}
        />
      ) : (
        <rect
          x={3.2}
          y={5.2}
          width={5.6}
          height={5.6}
          transform="rotate(45 6 8)"
          fill={filled ? 'var(--ink-muted)' : 'var(--ground)'}
          stroke="var(--ink-muted)"
          strokeWidth={1.1}
        />
      )}
      {arrow && <path d="M 59 4 L 67 8 L 59 12 Z" fill={stroke} />}
    </svg>
  );
}

/** A heading inside the legend, with no line over it. */
function LegendHead({ word }: { word: string }): ReactNode {
  return (
    <div className="pt-2.5 pb-0.5 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
      {word}
    </div>
  );
}

/** THE LEGEND: every shape, line and mark of the Map, drawn small, each with its words. */
function Legend(): ReactNode {
  const box = 'inline-flex h-5 w-12 border border-line-strong';
  return (
    <div className="flex w-full flex-col gap-0.5 pb-2">
      <LegendHead word="Blocks" />
      <LegendRow words="A service, task or job">
        <span className={`${box} rounded-[5px] bg-surface`} />
      </LegendRow>
      <LegendRow words="A worker runs on its own">
        <span className={`${box} rounded-full bg-surface`} />
      </LegendRow>
      <LegendRow words="An interface that other agents implement">
        <span className={`${box} rounded-[5px] border-dashed bg-ground`} />
      </LegendRow>
      <LegendRow words="A module runs inside the agents that use it">
        <span className={`${box} relative rounded-[5px] bg-surface`}>
          <span className="absolute inset-y-0 left-[3px] w-px bg-line-strong" />
          <span className="absolute inset-y-0 right-[3px] w-px bg-line-strong" />
        </span>
      </LegendRow>
      <LegendRow words="An MCP server, an API, a package or a file">
        <span className="inline-flex size-5 rounded-full border border-line-strong bg-surface" />
      </LegendRow>
      <LegendRow words="Tests for the adjacent agent">
        <span className="inline-flex h-5 items-center gap-1 rounded-[4px] border border-line-strong bg-surface px-1.5 text-[10px] text-ink">
          <FlaskConical size={10} strokeWidth={1.75} />
          Tests
        </span>
      </LegendRow>
      <LegendRow words="A dependency missing from the platform">
        <span className={`${box} rounded-[5px] border-dashed bg-ground opacity-60`} />
      </LegendRow>
      <LegendHead word="Lines" />
      <LegendRow words="uses">
        <LineSample />
      </LegendRow>
      <LegendRow words="Dependency drawn upward to complete a loop">
        <svg width={72} height={18} viewBox="0 0 72 18" aria-hidden="true">
          <path
            d="M 52 3 L 52 14 Q 52 16 50 16 L 12 16 Q 10 16 10 14 L 10 6 Q 10 4 12 4 L 22 4 Q 24 4 24 6 L 24 8"
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth={1.4}
          />
          <circle
            cx={52}
            cy={3}
            r={2.4}
            fill="var(--surface)"
            stroke="var(--ink-muted)"
            strokeWidth={1.2}
          />
          <path d="M 20.5 8 L 27.5 8 L 24 14 Z" fill="var(--border-strong)" />
        </svg>
      </LegendRow>
      <LegendRow words="Default implementor from the interface settings">
        <LineSample leaves="diamond" filled arrow={false} />
      </LegendRow>
      <LegendRow words="Another implementor of the interface">
        <LineSample leaves="diamond" arrow={false} dashes="5 4" />
      </LegendRow>
      <LegendRow words="Dependency on a file, package, API or server">
        <LineSample arrow={false} dashes="4 4" />
      </LegendRow>
      <LegendRow words="Dependency used by tests">
        <LineSample dashes="0.1 5" round width={1.9} />
      </LegendRow>
      <LegendRow words="Dependency replaced by a mock in tests">
        <span className="relative inline-flex">
          <LineSample />
          <span className="absolute -top-1.5 left-5 rounded-sm bg-ground px-1 text-[9px] leading-[12px] font-medium text-ink-muted">
            mock
          </span>
        </span>
      </LegendRow>
      <LegendRow words="Added in a draft and awaiting deployment">
        <LineSample stroke="var(--accent)" dashes="6 4" />
      </LegendRow>
      <LegendRow words="Removed in a draft but still deployed">
        <LineSample stroke="var(--ink-muted)" dashes="2 5" />
      </LegendRow>
      <LegendHead word="Calls" />
      <LegendRow words="No calls in this sample">
        <LineSample />
      </LegendRow>
      <LegendRow words="Called in the minute before the last update">
        <LineSample stroke="var(--ink-muted)" />
      </LegendRow>
      <LegendRow words="Active at the last update">
        <LineSample stroke={FLOW} band width={1} />
      </LegendRow>
      <LegendRow words="Live call in progress">
        <LineSample stroke={FLOW} stream width={1} />
      </LegendRow>
      <LegendRow words="Most recent call failed">
        <LineSample stroke="var(--ui-red)" />
      </LegendRow>
      <LegendHead word="Marks" />
      <LegendRow words="Active calls">
        <Count value={2} />
      </LegendRow>
      <LegendRow words="Tests for the deployed package passed or are unverified">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex size-4 items-center justify-center rounded-full border border-line-strong bg-surface text-ink-muted">
            <FlaskConical size={10} strokeWidth={2} />
          </span>
          <span className="inline-flex size-4 items-center justify-center rounded-full border border-accent bg-surface text-accent-text">
            <FlaskConical size={10} strokeWidth={2} />
          </span>
        </span>
      </LegendRow>
      <LegendRow words="called from outside the namespace">
        <span className="flex flex-col items-center">
          <span className="h-[10px] w-px bg-ink-muted" />
          <span className="border-x-[3.5px] border-t-[5px] border-x-transparent border-t-ink-muted" />
        </span>
      </LegendRow>
      <LegendRow words="serves an OpenAPI document">
        <span className="inline-flex size-4 items-center justify-center rounded-full border border-line-strong bg-surface">
          <KindMark kind="openapi" size={11} />
        </span>
      </LegendRow>
      <LegendRow words="Changes awaiting deployment">
        <Tag>Draft</Tag>
      </LegendRow>
    </div>
  );
}

/**
 * THE NAMESPACE'S PANEL: what the column holds while nothing is chosen
 * on the picture, so that the column stays where it is as the reader
 * goes from one thing to the next. It tells the namespace in a few
 * figures and holds the legend of the picture, which stands open until
 * the reader closes it at its head. The figures are the namespace's,
 * whatever the Map draws of it.
 */
export function NamespacePanel({
  picture,
  legendAsked,
}: {
  /** The namespace whole. */
  picture: Picture;
  /** How many times the legend was asked for in the Map's menu: at each, it is brought into sight. */
  legendAsked: number;
}): ReactNode {
  const figures = figuresOf(picture);
  const [legendOpen, setLegendOpen] = usePref<boolean>('map.legend.open', true);
  const legend = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (legendAsked > 0) legend.current?.scrollIntoView({ block: 'start' });
  }, [legendAsked]);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex w-full flex-col px-6 pt-4 pb-4">
        <div className="text-[15px] font-semibold text-ink">{NAMESPACE}</div>
        <div className="figures mt-0.5 text-[13px] text-ink-secondary">
          {figures.agents} {figures.agents === 1 ? 'agent' : 'agents'} · {figures.connections}{' '}
          {figures.connections === 1 ? 'connection' : 'connections'}
          {figures.drafts > 0 &&
            ` · ${String(figures.drafts)} ${figures.drafts === 1 ? 'draft' : 'drafts'}`}
        </div>
        {figures.kinds.length > 0 && (
          <div className="figures mt-0.5 pb-3 text-xs leading-snug text-ink-muted">
            {figures.kinds.map(([kind, count]) => `${String(count)} ${kind}`).join(' · ')}
          </div>
        )}
        <div className="pb-3">
          <AddressRows addresses={namespaceAddresses(PLANE_ORIGIN, NAMESPACE)} />
        </div>
        <FoldHead
          word="Legend"
          id="map-legend"
          open={legendOpen}
          onToggle={() => {
            setLegendOpen(!legendOpen);
          }}
        />
        <div ref={legend}>{legendOpen && <Legend />}</div>
      </div>
    </div>
  );
}
