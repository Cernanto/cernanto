// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { AgentSelection } from '@cernanto/package-format/browser';
import { useQueries } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  ArrowUpRight,
  ChevronDown,
  Focus,
  Maximize2,
  Minimize2,
  Network,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { embedded, standaloneURL } from '../../api/connection.js';
import { chosenOnMap, mapPlace } from '../../app/map-place.js';
import { mapQuery } from '../../api/queries.js';
import { wordsOf } from '../../api/plane.js';
import { NAMESPACE } from '../../state/namespace.js';
import { PlaceLink } from '../../app/place.js';
import { PlatformMark } from '../../app/platform-chooser.js';
import { Button, IconButton, Menu, MenuItem, Quiet, Tag } from '../../components/ui.js';
import { linkedFunctionOf } from '../../model/agent.js';
import { lineByGrants, type LineFacts } from '../../model/map/calls.js';
import { drawMap, placeInputOf } from '../../model/map/drawn.js';
import { focusedMap } from '../../model/map/focus.js';
import { shortNames } from '../../model/map/names.js';
import { choiceOf, thingOfChoice } from '../../model/map/picture.js';
import type { MapLine, MapThing } from '../../model/map/picture.js';
import { placeMap } from '../../model/map/placing.js';
import { litBy } from '../../model/map/spotlight.js';
import type { Chosen } from '../../model/map/spotlight.js';
import { useCompiles } from '../../state/compiles.js';
import { Canvas } from '../map/canvas.js';
import { HotContext, makeHot, MapContext } from '../map/context.js';
import type { MapView } from '../map/context.js';
import { useDefaults } from '../map/reading.js';
import { useSize } from '../map/size.js';
import { thingWords } from '../map/panels/connection.js';
import { useNotebookMaps } from './map-activity.js';
import { Raw, ReadResult } from './results.js';
import '../../styles/map.css';

type Selection = Exclude<Chosen, { kind: 'call' }>;
const none = (): void => undefined;
const noCalls: ReadonlyMap<string, LineFacts> = new Map();
const fit = { stamp: 0, nodes: undefined };

/** Inspect a connection without leaving the notebook or changing the full Map's selection. */
function Connection({ line, guide }: { line: MapLine; guide: boolean }): ReactNode {
  const { live, sample, following } = useNotebookMaps();
  const facts = sample.read?.lines.get(line.id);
  const calls = facts?.calls ?? [];
  const running = live?.lines.has(line.id) ?? false;
  // The bot can begin its wait after the first snapshot of recent calls.
  // Identify the provider from that live call, never from a configured default.
  const active =
    guide && running && line.kind === 'uses'
      ? [...following.heard.held].find(([, call]) => {
          const route = lineByGrants(call.callerAgentId, call.agentId, sample.deployed);
          return route.how === 'worked' && route.lines[0] === line.id;
        })
      : undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mono break-all">{line.kind === 'serves' ? line.to : line.from}</span>
        {line.kind === 'serves' ? 'implements' : 'uses'}
        <span className="mono break-all">{line.kind === 'serves' ? line.from : line.to}</span>
        {running && <Tag>Running</Tag>}
      </div>
      {active && (
        <a
          className="inline-flex items-center gap-1 text-xs underline"
          href={standaloneURL(mapPlace({ agent: line.from, call: active[0] }))}
          target="_blank"
          rel="noopener noreferrer"
        >
          Follow the call to {active[1].agentId} <ArrowUpRight size={12} />
        </a>
      )}
      {calls.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
          Recent calls
          {calls.slice(0, 3).map((call) =>
            embedded ? (
              <a
                key={call.callId}
                target="_blank"
                rel="noopener noreferrer"
                href={standaloneURL(mapPlace({ agent: line.from, call: call.callId }))}
              >
                {call.agentId} · {call.function} · {call.status} <ArrowUpRight size={12} />
              </a>
            ) : (
              <Link
                key={call.callId}
                to="/map"
                search={{ agent: line.from, call: call.callId }}
                className="inline-flex items-center gap-1 hover:underline"
              >
                {call.agentId} · {call.function} · {call.status} <ArrowUpRight size={12} />
              </Link>
            ),
          )}
        </div>
      )}
    </div>
  );
}

/** A map cell uses the live namespace and the Map's own canvas. All navigation
 * inside it is local until the reader explicitly opens the full Map or Trace. */
export default function NotebookMap({
  selection,
  addCall,
  guide,
}: {
  selection: AgentSelection;
  guide?: { reset: () => void; expanded: boolean; toggle: (() => void) | undefined };
  addCall: ((agent: string, fn: string) => void) | undefined;
}): ReactNode {
  const { planeAgents, packages, sample, following, live } = useNotebookMaps();
  const [pinned, setPinned] = useState<string>();
  const [expanded, setExpanded] = useState<string[]>([]);
  const focus = pinned ?? selection.agent;
  const [selected, setSelected] = useState<Selection>();
  const [showSource, setShowSource] = useState(false);
  const [hot] = useState(makeHot);
  const [watch, room] = useSize();
  const { graphs, read, error } = useQueries({
    queries: [
      mapQuery(pinned ? { agent: pinned, prefixes: [] } : selection),
      ...expanded.map((agent) => mapQuery({ agent, prefixes: [] })),
    ],
    combine: (results) => ({
      graphs: results.flatMap((result) => (result.data ? [result.data] : [])),
      read: results.every((result) => !result.isPending),
      error: results.find((result) => result.error)?.error,
    }),
  });
  const { picture, maps, usedBy } = useMemo(
    () => focusedMap(planeAgents.agents, graphs),
    [planeAgents.agents, graphs],
  );
  const heading = focus ?? (selection.prefixes.map((path) => path + '/').join('  ') || NAMESPACE);
  const names = useMemo(
    () => shortNames([...picture.byId.keys(), ...picture.absent.map((one) => one.id)]),
    [picture],
  );
  const interfaces = useMemo(
    () => picture.agents.filter((agent) => agent.type === 'interface').map((agent) => agent.id),
    [picture],
  );
  const { defaults } = useDefaults(interfaces);
  const placing = useMemo(
    () =>
      placeMap(
        placeInputOf(picture, true, {
          width: Math.max(360, room.width),
          height: Math.max(320, room.height),
        }),
      ),
    [picture, room],
  );
  const compiles = useCompiles();
  const compiling = useMemo(
    () => new Set([...compiles].filter(([, run]) => !run.endedAt).map(([id]) => id)),
    [compiles],
  );
  const chosen = selected ?? (focus ? { kind: 'agent' as const, id: focus } : undefined);
  const lit = selected ? litBy(selected, picture, sample.read?.lines ?? noCalls) : undefined;
  const drawn = drawMap({
    picture,
    placing,
    names,
    full: true,
    calls: sample.read,
    sampledAt: sample.at,
    defaults,
    chosen,
    lit,
    route: undefined,
    live,
    compiling,
  });
  const reset = (id?: string): void => {
    setPinned(id);
    setExpanded([]);
    setSelected(undefined);
    setShowSource(false);
    hot.set(undefined);
  };
  const select = (next?: Selection): void => {
    setSelected(next && selected?.id === next.id && selected.kind === next.kind ? undefined : next);
    setShowSource(false);
  };
  const chooseThing = (thing: MapThing): void => {
    select({ kind: 'line', id: choiceOf(thing) });
  };
  const chooseLine = (id: string): void => {
    const line = drawn.lines.find((one) => one.id === id);
    if (!line) return;
    if (line.kind === 'tie') {
      select({ kind: 'tests', id: line.to });
      return;
    }
    if (line.kind === 'thing') {
      const thing = drawn.things.find((one) => one.id === line.to)?.thing;
      if (thing) chooseThing(thing);
      return;
    }
    select({ kind: 'line', id });
  };
  const view: MapView = {
    picture,
    whole: picture,
    usedBy,
    drawn,
    names,
    full: true,
    planeAgents,
    packages,
    chosen,
    spotlit: !!lit,
    adding: undefined,
    writes: false,
    chooseAgent: (id) => {
      select({ kind: 'agent', id });
    },
    chooseTests: (id) => {
      select({ kind: 'tests', id });
    },
    chooseThing,
    refusal: () => undefined,
    toggleAdd: none,
    removeLine: none,
    removeThing: none,
    putBackLine: none,
    removeAgent: none,
  };
  const selectedLine =
    chosen?.kind === 'line' ? picture.lines.find((one) => one.id === chosen.id) : undefined;
  const thing =
    chosen?.kind === 'line' && !selectedLine ? thingOfChoice(picture, chosen.id) : undefined;
  const agent = !chosen || chosen.kind === 'line' ? undefined : picture.byId.get(chosen.id);
  const inspected = agent?.id ?? focus;
  const functions =
    agent?.type === 'worker'
      ? []
      : (agent?.entry?.functions ?? []).filter((fn) => !linkedFunctionOf(fn));
  const current = graphs[0];
  const destination =
    guide && selectedLine
      ? chosenOnMap(
          {},
          {
            kind: 'line',
            from: selectedLine.from,
            to: selectedLine.to,
            serves: selectedLine.kind === 'serves',
          },
        )
      : inspected
        ? { agent: inspected }
        : {};
  const hostIds = inspected ? (maps.get(inspected)?.composedInto ?? []) : [];
  const sourceOpen = chosen?.kind === 'tests' || showSource;
  const reconnecting = following.broken !== undefined;
  const layoutKey = JSON.stringify([
    focus,
    expanded,
    selection.prefixes,
    placing.width,
    placing.height,
    guide && room.width,
    guide && room.height,
    drawn.blocks.map((block) => block.id),
  ]);
  return (
    <section
      data-notebook-map={selection.agent ?? (selection.prefixes.join(',') || '*')}
      aria-label={`Map of ${heading}`}
      className={
        guide
          ? 'flex h-full min-h-0 flex-col bg-surface text-[13px] text-ink-secondary'
          : 'overflow-hidden rounded-md border bg-surface text-[13px] text-ink-secondary'
      }
      onMouseDown={(event) => {
        event.stopPropagation();
      }}
    >
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        {guide ? <PlatformMark /> : <Network size={15} />}
        <span className="mono min-w-0 flex-1 truncate text-ink" title={heading}>
          {heading}
        </span>
        {!focus && current && (
          <Tag>
            {current.agents.length} {current.agents.length === 1 ? 'agent' : 'agents'}
          </Tag>
        )}
        {guide && (
          <>
            <Button small look="quiet" onClick={guide.reset}>
              <RotateCcw size={13} /> Reset view
            </Button>
            {guide.toggle && (
              <Button small look="quiet" onClick={guide.toggle}>
                {guide.expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                {guide.expanded ? 'Exit full screen' : 'Full screen'}
              </Button>
            )}
          </>
        )}
        {!guide && (pinned !== undefined || expanded.length > 0) && (
          <Button
            small
            look="quiet"
            onClick={() => {
              reset();
            }}
          >
            <RotateCcw size={13} /> Reset
          </Button>
        )}
        {reconnecting && (
          <span role="status" className="text-xs text-ink-muted">
            Reconnecting…
          </span>
        )}
        {embedded ? (
          <a
            href={standaloneURL(
              mapPlace(destination, inspected || (guide && selectedLine) ? 'fit' : ''),
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2 text-xs font-medium hover:underline"
          >
            Open full Map <ArrowUpRight size={14} />
          </a>
        ) : (
          <Link
            to="/map"
            search={inspected ? { agent: inspected } : {}}
            hash={inspected ? 'fit' : ''}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-ink hover:bg-hover"
          >
            Open full Map <ArrowUpRight size={14} />
          </Link>
        )}
      </div>
      <div
        ref={watch}
        className={
          guide
            ? 'relative flex min-h-0 min-w-0 flex-1'
            : 'relative flex h-[clamp(350px,49vh,510px)] min-w-0'
        }
      >
        {error || planeAgents.error ? (
          <Quiet className="flex-1">{wordsOf(error ?? planeAgents.error)}</Quiet>
        ) : !read || !planeAgents.read ? (
          <Quiet className="flex-1">Reading the map…</Quiet>
        ) : !current || !picture.agents.length ? (
          <Quiet className="flex-1">No agents in this selection.</Quiet>
        ) : (
          <HotContext.Provider value={hot}>
            <MapContext.Provider value={view}>
              <Canvas
                embedded
                drawn={drawn}
                room={room}
                size={{ width: placing.width, height: placing.height }}
                corner={undefined}
                again={layoutKey}
                opening={focus}
                openOn={undefined}
                inSight={selected?.kind === 'agent' ? placing.boxes.get(selected.id) : undefined}
                fit={fit}
                onFitted={none}
                onHot={hot.set}
                onAdding={none}
                onChooseLine={chooseLine}
                onLetGo={() => {
                  select();
                }}
                onConnect={none}
                onFitTo={reset}
                topLeft={null}
                topRight={null}
                notice={null}
              />
            </MapContext.Provider>
          </HotContext.Provider>
        )}
      </div>
      {current && (!guide || selected || pinned) && (
        <div
          className={
            guide
              ? 'flex max-h-[40%] flex-col gap-2 overflow-auto border-t px-3 py-2'
              : 'flex flex-col gap-2 border-t px-3 py-2'
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            {selectedLine && <Connection line={selectedLine} guide={!!guide} />}
            {thing && (
              <div className="min-w-0 flex-1 break-words">
                <span className="mono mr-2 text-ink">{thing.entry}</span>
                {thingWords(thing)}
              </div>
            )}
            {agent && (
              <>
                <span className="mono min-w-0 truncate text-ink" title={agent.id}>
                  {agent.id}
                </span>
                <Tag>{agent.type}</Tag>
                <div className="flex-1" />
                {agent.id !== focus && (
                  <Button
                    small
                    onClick={() => {
                      reset(agent.id);
                    }}
                  >
                    <Focus size={13} />
                    Focus here
                  </Button>
                )}
                {(focus || selection.prefixes.length > 0) &&
                  agent.id !== focus &&
                  !expanded.includes(agent.id) && (
                    <Button
                      small
                      onClick={() => {
                        setExpanded([...expanded, agent.id]);
                      }}
                    >
                      <Plus size={13} />
                      Expand
                    </Button>
                  )}
                {agent.entry && !agent.standaloneOf && (
                  <>
                    <Button
                      small
                      look="quiet"
                      aria-pressed={sourceOpen}
                      onClick={() => {
                        setSelected({ kind: 'agent', id: agent.id });
                        setShowSource(!sourceOpen);
                      }}
                    >
                      Source
                    </Button>
                  </>
                )}
                {addCall && functions.length > 0 && (
                  <Menu
                    trigger={
                      <Button small>
                        Add call <ChevronDown size={12} />
                      </Button>
                    }
                  >
                    {functions.map((fn) => (
                      <MenuItem
                        key={fn}
                        onSelect={() => {
                          addCall(agent.id, fn);
                        }}
                      >
                        {fn}
                      </MenuItem>
                    ))}
                  </Menu>
                )}
                {guide && agent.type !== 'interface' && (
                  <a
                    className="inline-flex items-center gap-1 px-1 text-xs hover:underline"
                    href={standaloneURL('#/agents/' + agent.id + '?tab=trace')}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Trace <ArrowUpRight size={12} />
                  </a>
                )}
                {!guide && agent.type !== 'interface' && (
                  <PlaceLink
                    agent={agent.id}
                    open={{ tab: 'trace' }}
                    className="inline-flex items-center gap-1 px-1 text-xs hover:underline"
                  >
                    Trace <ArrowUpRight size={12} />
                  </PlaceLink>
                )}
              </>
            )}
            {selected && (
              <IconButton
                label="Clear map selection"
                className="ml-auto"
                onClick={() => {
                  select();
                }}
              >
                <X size={14} />
              </IconButton>
            )}
          </div>
          {hostIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              Runs inside{' '}
              {hostIds.map((id) => (
                <button
                  type="button"
                  key={id}
                  className="mono underline"
                  onClick={() => {
                    reset(id);
                  }}
                >
                  {id}
                </button>
              ))}
            </div>
          )}
          {sourceOpen && agent?.entry && (
            <div className="max-h-96 overflow-auto border-t pt-2">
              <ReadResult kind="source" read={{ agent: agent.id, entry: agent.entry }} />
            </div>
          )}
          {!guide && <Raw text={() => JSON.stringify(current, null, 2)} />}
        </div>
      )}
    </section>
  );
}
