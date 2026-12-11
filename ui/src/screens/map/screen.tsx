// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import {
  Activity,
  Check,
  Ellipsis,
  FlaskConical,
  Link2,
  Network,
  PanelRight,
  Phone,
  Spline,
  Undo2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { behindCall, chosenOf, chosenOnMap } from '../../app/map-place.js';
import { usePlace } from '../../app/place.js';
import { patched } from '../../app/search.js';
import type { MapSearch } from '../../app/search.js';
import { wordsOf } from '../../api/plane.js';
import { PlaneMark } from '../../components/plane.js';
import { Button, Chip, cx, IconButton, Menu, MenuItem, Quiet } from '../../components/ui.js';
import type { LineFacts } from '../../model/map/calls.js';
import { drawMap, placeInputOf } from '../../model/map/drawn.js';
import type { DrawnLine } from '../../model/map/drawn.js';
import { liveOf } from '../../model/map/live.js';
import {
  choiceOf,
  drawnInFull,
  endsOfLine,
  FULL_UP_TO,
  holderOf,
  lineId,
  partOfHolder,
  thingOfChoice,
} from '../../model/map/picture.js';
import { fitsAtHalf } from '../../model/map/fit.js';
import type { Size } from '../../model/map/fit.js';
import type { MapLine, MapThing } from '../../model/map/picture.js';
import {
  covers,
  heldAfterRemoval,
  narrowed,
  offersPrefixes,
  prefixesOf,
  prefixesSaid,
  prefixesText,
  prefixRows,
  standsFor,
  toggled,
} from '../../model/map/prefix.js';
import { placeMap } from '../../model/map/placing.js';
import type { Box } from '../../model/map/placing.js';
import { routeOf } from '../../model/map/route.js';
import { litBy } from '../../model/map/spotlight.js';
import type { MapFilter } from '../../model/map/spotlight.js';
import { isActive } from '../../model/plane-agents.js';
import { forgetDiscarded, sweepDiscarded, useDrafts } from '../../state/drafts.js';
import { ACTS_IN, holderWords } from '../../state/namespace.js';
import { setPref, usePref } from '../../state/prefs.js';
import { copyText } from '../../state/save.js';
import { useAgentPanel } from '../../state/vibe.js';
import { DeleteDialog } from '../agent/menu.js';
import { AddMenu as NewAgentMenu } from '../agents/add.js';
import { Column, useColumnTake } from '../column.js';
import { AddingContext } from './add-menu.js';
import type { Adding } from './add-menu.js';
import { Canvas } from './canvas.js';
import { HotContext, makeHot, MapContext } from './context.js';
import type { AddAt, MapView } from './context.js';
import { useBatch } from './deploying.js';
import { useEditing } from './editing.js';
import { useNamespacePicture } from './graph.js';
import { AgentPanel } from './panels/agent.js';
import { CallPanel } from './panels/call.js';
import { ConnectionPanel, NoConnection, ThingPanel } from './panels/connection.js';
import { NamespacePanel, TestsPanel } from './panels/small.js';
import { PrefixCard, prefixCorner } from './prefix-card.js';
import { useCallTree, useDefaults, useFollowing, useRunning, useSample } from './reading.js';
import '../../styles/map.css';

const route = getRouteApi('/map');

const NO_FACTS: ReadonlyMap<string, LineFacts> = new Map();
const NO_ROOM: Size = { width: 0, height: 0 };
const NO_PREFIXES: string[] = [];

/** The filters of the Map, in their order, each with its word. */
const FILTER_WORDS: [MapFilter, string][] = [
  ['active', 'Active'],
  ['failed', 'Failed'],
  ['waiting', 'Waiting'],
  ['drafts', 'Drafts'],
];

/** The size of an element, heard as it changes; told once it stands still. */
function useSize(): [(element: HTMLElement | null) => void, Size] {
  const [size, setSize] = useState<Size>(NO_ROOM);
  const observer = useRef<ResizeObserver | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const watch = useCallback((element: HTMLElement | null) => {
    observer.current?.disconnect();
    if (element === null) return;
    const read = (): void => {
      const next = { width: element.clientWidth, height: element.clientHeight };
      setSize((held) => (held.width === next.width && held.height === next.height ? held : next));
    };
    read();
    observer.current = new ResizeObserver(() => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(read, 120);
    });
    observer.current.observe(element);
  }, []);
  useEffect(
    () => () => {
      observer.current?.disconnect();
      window.clearTimeout(timer.current);
    },
    [],
  );
  return [watch, size];
}

/** The box that holds some boxes. */
function around(boxes: readonly Box[]): Box | undefined {
  if (boxes.length === 0) return undefined;
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * THE MAP: one page that draws one namespace. Every agent of it is a
 * block, a line runs from each agent down to each agent it uses and
 * from each interface down to the agents that implement it, an agent's
 * tests stand beside it with what they name, and the calls paint what
 * the grants drew. Nothing is placed by hand.
 *
 * THE RIGHT COLUMN IS THE READER'S, AND ALWAYS HAS SOMETHING TO HOLD:
 * what is chosen on the picture, and the namespace itself while nothing
 * is, so it neither closes nor loses its button as the reader goes
 * from one thing to the next. WHAT A SOURCE GRANTS IS CHANGED ON THE
 * PICTURE AND NOWHERE ELSE ON THIS PAGE: the column of an agent holds
 * what it is and what it does, the column of its tests their text, and
 * everything else of an agent is its own page, one press away.
 */
export default function MapScreen(): ReactNode {
  const search = route.useSearch();
  const navigate = useNavigate();
  const place = usePlace();
  const writes = ACTS_IN !== undefined;
  const {
    picture: whole,
    ran,
    planeAgents,
    sourcesRead,
    packages,
    names,
  } = useNamespacePicture(true);
  const { every, discard: forgetDraft } = useDrafts();

  // THE MAP MAY BE NARROWED TO SOME PREFIXES: the agents under the
  // ticked ones are drawn, and an agent outside them that one of them
  // uses is a circle under it. `whole` is the namespace, which the acts
  // and the column go by; `picture` is what is drawn. WHAT IS TICKED IS
  // THE ADDRESS'S TO SAY, AND THE ADDRESS'S ALONE: one that names no
  // prefix is the whole namespace, so a link opens the same picture in
  // every browser and Back returns to what stood before a tick. The
  // browser keeps the prefixes the Map was left with, for the page's
  // own ways into the Map (the rail's button, a page opened with no
  // place, another namespace chosen from here), which say them in the
  // address they lead to; the Map itself never reads what is kept.
  const rows = useMemo(
    () => prefixRows(whole.agents.filter((agent) => !agent.discarded).map((agent) => agent.id)),
    [whole],
  );
  const ticked = useMemo(() => prefixesOf(search.prefix, rows), [search.prefix, rows]);
  const tickedKey = ticked.join(',');
  // The Map as it is left: what its address says now, as it says it.
  useEffect(() => {
    setPref('map.prefix', prefixesSaid(search.prefix));
  }, [search.prefix]);
  // What the reader chose is always on the Map: an agent opened from
  // the bar's field, from a link or as a new agent stands among the
  // blocks whatever is ticked, for as long as it is chosen.
  const also = useMemo(
    () => (search.agent === undefined ? NO_PREFIXES : [search.agent]),
    [search.agent],
  );
  const { picture, usedBy } = useMemo(() => narrowed(whole, ticked, also), [whole, ticked, also]);
  const [prefixFolded, foldPrefix] = usePref<boolean>('map.prefix-folded', false);
  // The card stands where there is something to choose between, and for
  // as long as a prefix is ticked: the card is where a tick is taken off.
  const prefixCard = offersPrefixes(rows, ticked);

  const [form, setForm] = usePref<'full' | 'compact' | null>('map.form', null);
  const drawnAgents = picture.agents.filter((agent) => !agent.discarded).length;
  const [activity, setActivity] = usePref<boolean>('map.activity', true);

  // The room the Map is laid for is the whole middle, the column's
  // among it: a click that opens the column moves no block.
  const [watchMiddle, middle] = useSize();
  const [watchCanvas, canvasRoom] = useSize();
  const laidFor = useMemo(
    () => ({ width: Math.max(600, middle.width), height: Math.max(400, middle.height) }),
    [middle],
  );
  const corner = useMemo(
    () => (prefixCard ? prefixCorner(rows.length, prefixFolded) : undefined),
    [prefixCard, rows.length, prefixFolded],
  );

  // A SMALL NAMESPACE IS DRAWN IN FULL, a large one compact, and the
  // reader's own choice stands over both, kept for the namespace. SMALL
  // IS A FEW AGENTS WHOSE FULL PICTURE FITS: a few agents that use many
  // things, as the agents under a prefix use the agents outside it,
  // make a picture several screens wide. The fit is asked of the canvas
  // as it stands beside the column, shown or not, and beside the card
  // of the prefixes as it stands open, so that neither a press that
  // opens the column nor a fold of the card draws the Map another way.
  const columnTake = useColumnTake();
  const few = form === null && drawnAgents <= FULL_UP_TO;
  const inFull = useMemo(
    () => (few ? placeMap(placeInputOf(picture, true, laidFor)) : undefined),
    [few, picture, laidFor],
  );
  const full = drawnInFull(
    drawnAgents,
    form,
    inFull === undefined ||
      middle.width === 0 ||
      fitsAtHalf(
        inFull,
        { width: middle.width - columnTake, height: middle.height },
        prefixCard ? prefixCorner(rows.length, false) : undefined,
      ),
  );
  const placing = useMemo(
    () => (full && inFull !== undefined ? inFull : placeMap(placeInputOf(picture, full, laidFor))),
    [picture, full, inFull, laidFor],
  );

  const own = useMemo(
    () => planeAgents.agents.filter((agent) => !agent.platform && !agent.pair),
    [planeAgents.agents],
  );
  // THE STREAM OF THE NAMESPACE'S CALLS IS OPENED FIRST, and the calls
  // are read once it answered: what the reading says runs now is then
  // no older than the stream. The whole namespace is followed while
  // its activity is painted; with no stream asked, the calls are read
  // at once. The stream is one namespace's, the one the calls are read
  // in: the Map is drawn on a page of one namespace alone.
  const [streamAt, setStreamAt] = useState<string | undefined>(undefined);
  const following = useFollowing(activity, streamAt);
  const [ready, setReady] = useState(false);
  if (!ready && (!activity || following.settled)) setReady(true);
  const sample = useSample(own, packages, ready, following.openedAt);
  if (sample.at !== streamAt) setStreamAt(sample.at);
  useRunning(following, sample.runs, sample.whole);
  const interfaces = useMemo(
    () =>
      picture.agents
        .filter((agent) => agent.type === 'interface' && !agent.unborn)
        .map((agent) => agent.id),
    [picture],
  );
  const { defaults } = useDefaults(interfaces);
  const facts = sample.read?.lines ?? NO_FACTS;

  // WHAT IS CHOSEN, as the address says it; a thing the picture does
  // not hold is chosen and lights nothing.
  const chosen = chosenOf(search);
  const chosenKey = chosen === undefined ? '' : `${chosen.kind} ${chosen.id}`;
  const behind = behindCall(search);
  const chosenLine: MapLine | undefined =
    behind?.kind === 'line' ? whole.lines.find((line) => line.id === behind.id) : undefined;
  // A connection that is no line between two agents is a small thing of
  // an agent: what it uses, what its tests name, the document it implements.
  const chosenThing: MapThing | undefined = useMemo(
    () =>
      behind?.kind !== 'line' || chosenLine !== undefined
        ? undefined
        : thingOfChoice(picture, behind.id),
    [behind, chosenLine, picture],
  );
  // A connection of the namespace that the narrowed Map draws as a
  // small thing: the agent used stands outside the ticked prefixes.
  const lineAsThing: MapThing | undefined = useMemo(
    () =>
      behind?.kind !== 'line' || chosenLine === undefined || picture.lines.includes(chosenLine)
        ? undefined
        : thingOfChoice(picture, behind.id),
    [behind, chosenLine, picture],
  );
  const callTree = useCallTree(search.call);
  const route_ = useMemo(
    () =>
      callTree.tree === undefined
        ? undefined
        : routeOf(callTree.tree, picture, sample.deployed, sample.running, full, whole),
    [callTree.tree, picture, whole, sample.deployed, sample.running, full],
  );

  const filterIds = useMemo((): Record<MapFilter, string[]> => {
    const sampledAt = planeAgents.sampledAt ?? '';
    const deployed = picture.agents.flatMap((agent) => {
      const held = planeAgents.byId.get(agent.id);
      return held === undefined ? [] : [held];
    });
    return {
      active: deployed.filter((agent) => isActive(agent, sampledAt)).map((agent) => agent.id),
      failed: deployed.filter((agent) => agent.ls.status === 'Failed').map((agent) => agent.id),
      waiting: deployed.filter((agent) => agent.asks.length > 0).map((agent) => agent.id),
      drafts: picture.agents.filter((agent) => agent.draft).map((agent) => agent.id),
    };
  }, [picture, planeAgents]);

  const lit = useMemo((): ReadonlySet<string> | undefined => {
    if (chosen?.kind === 'call') return route_?.lit;
    if (chosen !== undefined) {
      const stands =
        chosen.kind === 'line'
          ? chosenLine !== undefined || chosenThing !== undefined
          : picture.byId.has(chosen.id);
      return stands ? litBy(chosen, picture, facts) : undefined;
    }
    return search.filter === undefined ? undefined : new Set(filterIds[search.filter]);
  }, [chosen, chosenLine, chosenThing, route_, picture, facts, search.filter, filterIds]);

  // The agent that made a call, where the reading knows the call: an
  // event of a call that began before its stream's first event names none.
  const callers = useMemo(() => {
    const by = new Map<string, string>();
    for (const call of sample.read?.sample ?? []) {
      if (call.callerAgentId !== undefined) by.set(call.callId, call.callerAgentId);
    }
    return by;
  }, [sample.read]);
  const live = useMemo(
    () =>
      activity && following.open
        ? liveOf(following.heard, sample.deployed, (callId) => callers.get(callId))
        : undefined,
    // What the streams told is changed in place: its stamp says when.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activity, following.open, following.heard, following.stamp, sample.deployed, callers],
  );

  const batch = useBatch({ picture: whole, ran, names, planeAgents, every, packages });
  const drawn = useMemo(
    () =>
      drawMap({
        picture,
        placing,
        names,
        full,
        calls: activity ? sample.read : undefined,
        sampledAt: sample.at,
        defaults,
        chosen,
        lit,
        route: chosen?.kind === 'call' ? route_ : undefined,
        live,
        compiling: batch.compiling,
      }),
    // What is chosen is told by its kind and its id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      picture,
      placing,
      names,
      full,
      activity,
      sample.read,
      sample.at,
      defaults,
      chosenKey,
      lit,
      route_,
      live,
      batch.compiling,
    ],
  );

  // What the picture's acts say when one could not be made.
  const [said, setSaid] = useState<string | undefined>(undefined);
  const editing = useEditing({
    picture: whole,
    names,
    planeAgents,
    packages,
    say: setSaid,
  });
  // The line under the pointer is kept apart: a move of the pointer draws two lines again.
  const [hot] = useState(makeHot);
  const [adding, setAdding] = useState<AddAt | undefined>(undefined);
  const [deleting, setDeleting] = useState<string | undefined>(undefined);
  const [fit, setFit] = useState<{ stamp: number; nodes: string[] | undefined }>({
    stamp: 0,
    nodes: undefined,
  });
  const [column, showColumn] = useAgentPanel();
  // The legend is a part of the namespace's panel, where it stands open
  // until the reader closes it: asked for in the Map's menu, it is
  // opened there and brought into sight.
  const [, setLegendOpen] = usePref<boolean>('map.legend.open', true);
  const [legendAsked, setLegendAsked] = useState(0);

  const go = useCallback(
    (next: (previous: MapSearch) => MapSearch) => {
      void navigate({ to: '/map', search: next });
    },
    [navigate],
  );
  // A click chooses, and the column shows it; a second click on what
  // is chosen lets it go.
  const choose = useCallback(
    (target: Parameters<typeof chosenOnMap>[1], key: string) => {
      setAdding(undefined);
      if (target !== undefined && key === chosenKey) {
        go((previous) => chosenOnMap(previous, undefined));
        return;
      }
      go((previous) => chosenOnMap(previous, target));
      if (target !== undefined) showColumn(true);
    },
    [go, chosenKey, showColumn],
  );
  const chooseAgent = useCallback(
    (agentId: string) => {
      choose({ kind: 'agent', id: agentId }, `agent ${agentId}`);
    },
    [choose],
  );
  const chooseThing = useCallback(
    (thing: MapThing) => {
      choose({ kind: 'thing', thing }, `line ${choiceOf(thing)}`);
    },
    [choose],
  );
  const chooseLine = useCallback(
    (lineId: string) => {
      const line = drawn.lines.find((one) => one.id === lineId);
      if (line === undefined) return;
      if (line.kind === 'tie') {
        choose({ kind: 'tests', id: line.to }, `tests ${line.to}`);
        return;
      }
      if (line.kind === 'thing') {
        const thing = drawn.things.find((one) => one.id === line.to)?.thing;
        if (thing !== undefined) chooseThing(thing);
        return;
      }
      if (line.kind === 'tests') {
        // A line of an agent's tests: what the tests use, by the agent it leads to.
        const user = line.line?.from;
        if (user !== undefined) {
          choose(
            { kind: 'thing', thing: { owner: user, part: 'tests', entry: line.to } },
            `line ${line.id}`,
          );
        }
        return;
      }
      choose(
        { kind: 'line', from: line.from, to: line.to, serves: line.kind === 'serves' },
        `line ${line.id}`,
      );
    },
    [drawn.lines, drawn.things, choose, chooseThing],
  );

  // A NEW AGENT THAT IS DISCARDED LEAVES THE PICTURE AT ONCE: its
  // block, its lines and what was chosen of it. Its reader meant it
  // gone, and a block that stayed would say otherwise. A slip is taken
  // back by the line at the canvas's top, which offers to put the
  // draft back until that line is closed, the next deploy from the Map,
  // or the Map is left.
  const discardNew = useCallback(
    (agentId: string) => {
      editing.discard(agentId);
      go((previous) => (previous.agent === agentId ? chosenOnMap(previous, undefined) : previous));
    },
    [editing, go],
  );
  const discardedIds = useMemo(
    () =>
      Object.values(every)
        .filter((draft) => draft.discarded !== undefined && !planeAgents.byId.has(draft.id))
        .map((draft) => draft.id)
        .sort(),
    [every, planeAgents],
  );

  const removeAgent = useCallback(
    (agentId: string) => {
      const agent = whole.byId.get(agentId);
      if (agent === undefined) return;
      // A draft that was never deployed is discarded; an agent of the
      // plane is deleted by the UI's own window.
      if (agent.unborn) discardNew(agentId);
      else setDeleting(agentId);
    },
    [whole, discardNew],
  );

  // THE ACTS ON A CONNECTION GO BY THE NAMESPACE'S OWN LINE, WHATEVER
  // THE MAP DRAWS OF IT. Narrowed to some prefixes, the Map draws a
  // connection to an agent outside them as a small thing, and one that
  // a draft took away as nothing at all: the connection is the same,
  // and so are its removal and its putting back.
  const removeConnection = useCallback(
    (line: MapLine) => {
      void editing.removeLine(line).then(() => {
        const held = heldAfterRemoval(line, picture);
        if (held !== undefined) go((previous) => chosenOnMap(previous, held));
      });
    },
    [editing, go, picture],
  );

  // A small thing that is taken off is drawn no more: what held it is
  // chosen in its place, the agent or its tests.
  const removeThing = useCallback(
    (thing: MapThing) => {
      const ofTests = thing.part === 'tests';
      if (thing.kind === 'agent') {
        // An agent outside the ticked prefixes stands for a line of the
        // namespace: that line is what is taken off.
        const id = lineId(ofTests ? holderOf(thing.owner, 'tests') : thing.owner, thing.entry);
        const line = whole.lines.find((one) => one.id === id);
        if (line !== undefined) removeConnection(line);
        return;
      }
      void editing.removeThing(thing).then((changed) => {
        if (!changed) return;
        go((previous) =>
          chosenOnMap(previous, { kind: ofTests ? 'tests' : 'agent', id: thing.owner }),
        );
      });
    },
    [editing, go, whole, removeConnection],
  );

  // A line of the picture is taken off as the connection it draws, and
  // the short line to a small thing as that thing.
  const removeLine = useCallback(
    (line: DrawnLine) => {
      if (line.kind === 'thing') {
        const thing = drawn.things.find((one) => one.id === line.to)?.thing;
        if (thing !== undefined) removeThing(thing);
        return;
      }
      if (line.line !== undefined) removeConnection(line.line);
    },
    [drawn.things, removeConnection, removeThing],
  );

  // What a pulled line is let go on is handed to the acts as what it
  // stands for: the circle of an agent outside the ticked prefixes is
  // that agent.
  const agentBehind = useCallback(
    (block: string): string =>
      standsFor(block, drawn.things.find((one) => one.id === block)?.thing),
    [drawn.things],
  );

  const view = useMemo(
    (): MapView => ({
      picture,
      whole,
      usedBy,
      packages,
      drawn,
      names,
      full,
      planeAgents,
      chosen,
      spotlit: lit !== undefined,
      adding,
      writes,
      chooseAgent,
      chooseTests: (agentId) => {
        choose({ kind: 'tests', id: agentId }, `tests ${agentId}`);
      },
      chooseThing,
      refusal: (from, block) => editing.refusal(from, agentBehind(block)),
      toggleAdd: (holder) => {
        setAdding((held) =>
          held?.at === 'block' && held.id === holder ? undefined : { at: 'block', id: holder },
        );
      },
      removeLine,
      removeThing,
      putBackLine: (line: DrawnLine) => {
        if (line.line !== undefined) void editing.putBackLine(line.line);
      },
      removeAgent,
    }),
    // What is chosen is told by its kind and its id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      picture,
      whole,
      usedBy,
      packages,
      drawn,
      names,
      full,
      planeAgents,
      chosenKey,
      lit,
      adding,
      writes,
      chooseAgent,
      choose,
      chooseThing,
      editing,
      removeAgent,
      removeLine,
      removeThing,
    ],
  );

  const addingActs = useMemo((): Adding => {
    /** What holds a + is chosen once something was added to it: the tests, or the agent. */
    const show = (holder: string): void => {
      const { agentId, part } = partOfHolder(holder);
      setAdding(undefined);
      showColumn(true);
      go((previous) =>
        chosenOnMap(previous, { kind: part === 'tests' ? 'tests' : 'agent', id: agentId }),
      );
    };
    return {
      newAgent: (owner) => {
        setAdding(undefined);
        void editing.newAgent(owner).then((id) => {
          if (id === undefined) return;
          // The new agent is chosen at once, the caret in its text.
          showColumn(true);
          place.open(id, undefined, { mark: 'write' });
        });
      },
      addEntry: (holder, entry) => {
        void editing.addEntry(holder, entry).then((changed) => {
          if (!changed) return;
          const { agentId, part } = partOfHolder(holder);
          if (part === 'tests') {
            show(holder);
            return;
          }
          setAdding(undefined);
          showColumn(true);
          // A new connection asks for its sentence: the caret stands in the agent's text.
          const face = whole.byId.get(agentId)?.type === 'interface';
          place.open(face ? entry : agentId, undefined, { mark: 'write' });
        });
      },
      addFiles: (holder, picked) => {
        void editing.addFiles(holder, picked).then((changed) => {
          if (changed) show(holder);
        });
      },
      implement: (owner, document) => {
        void editing.implement(owner, document).then((changed) => {
          if (changed) show(owner);
        });
      },
      refuses: (holder, agentId) => editing.refusal(holder, agentId),
      close: () => {
        setAdding(undefined);
      },
    };
  }, [editing, place, whole, go, showColumn]);

  // A discarded draft is offered here alone: leaving the Map lets the
  // ones this window offers go for good, and what a closed window left
  // behind is swept.
  useEffect(
    () => () => {
      forgetDiscarded();
      void sweepDiscarded();
    },
    [],
  );

  // What is kept in sight: what was chosen, and nothing wider. A click
  // on a block moves nothing, so the row that is drawn beside a chosen
  // agent, its tests and its small things, is no part of it: what was
  // pressed stays under the pointer. The tests, a small thing or the
  // two ends of a line are kept in sight where they are chosen.
  const inSight = useMemo((): Box | undefined => {
    if (behind === undefined) return undefined;
    const blockOf = (id: string): Box[] => {
      const box = drawn.tests.find((one) => one.id === id)?.box ?? placing.boxes.get(id);
      return box === undefined ? [] : [box];
    };
    if (behind.kind === 'agent') return placing.boxes.get(behind.id);
    if (behind.kind === 'tests') {
      return (
        drawn.tests.find((one) => one.agent.id === behind.id)?.box ?? placing.boxes.get(behind.id)
      );
    }
    const small = chosenThing ?? lineAsThing;
    if (small !== undefined) {
      const own = drawn.things.find((one) => one.id === small.id);
      return around([...blockOf(small.owner), ...(own === undefined ? [] : [own.box])]);
    }
    // A line leaves an agent's block, or its tests.
    const { from, to } = endsOfLine(behind.id);
    return around([...blockOf(from), ...blockOf(to)]);
    // What is drawn is made anew at every call that is told: its places
    // change with the picture, its form and what is chosen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosenKey, chosenThing, lineAsThing, placing, picture, full]);
  // What the Map opens on where it does not fit at half size: the agent that holds the most calls.
  const opening = useMemo(() => {
    let best: { id: string; calls: number } | undefined;
    for (const agent of picture.agents) {
      const calls = (agent.ls?.incomingActive ?? 0) + (agent.ls?.outgoingActive ?? 0);
      if (calls > 0 && (best === undefined || calls > best.calls)) best = { id: agent.id, calls };
    }
    return best?.id;
  }, [picture]);

  // A choice made in the bar's field fits the window to it and what it touches.
  const { mark, dropMark } = place;
  useEffect(() => {
    if (mark !== 'fit' || lit === undefined) return;
    setFit((held) => ({ stamp: held.stamp + 1, nodes: [...lit] }));
    dropMark();
  }, [mark, lit, dropMark]);

  // THE COLUMN: what is chosen, or the namespace itself.
  const panel = ((): { title: string; icon: ReactNode; body: ReactNode } => {
    if (chosen?.kind === 'call') {
      return {
        title: 'Call',
        icon: <Phone size={18} />,
        body: (
          <CallPanel
            key={chosen.id}
            callId={chosen.id}
            read={callTree}
            route={route_}
            namespace={whole}
            names={names}
            search={search}
          />
        ),
      };
    }
    if (chosen?.kind === 'agent') {
      const agent = whole.byId.get(chosen.id);
      // What only the deploy together holds the draft for: its own line says the rest.
      const waits = batch.together.get(chosen.id);
      return {
        title: 'Agent',
        icon: <PanelRight size={18} />,
        body: (
          <>
            <AgentPanel
              key={chosen.id}
              agentId={chosen.id}
              picture={whole}
              planeAgents={planeAgents}
              search={search}
              sample={sample.read?.sample}
              onDiscardNew={discardNew}
            />
            {waits !== undefined && agent?.draft === true && batch.drafts > 1 && (
              <div className="shrink-0 border-t bg-sunken px-4 py-2 text-xs leading-snug text-ink-secondary">
                In a deploy of the drafts together: {waits}
              </div>
            )}
          </>
        ),
      };
    }
    if (chosen?.kind === 'tests') {
      const agent = whole.byId.get(chosen.id);
      return {
        title: 'Tests',
        icon: <FlaskConical size={18} />,
        body:
          agent === undefined ? (
            <Quiet>{`${holderWords()} holds no agent "${chosen.id}".`}</Quiet>
          ) : (
            <TestsPanel
              key={agent.id}
              agent={agent}
              planeAgents={planeAgents}
              search={search}
              writes={writes}
              onUnmock={(agentId) => {
                void editing.setMock(agent.id, agentId, false);
              }}
              onDiscardNew={discardNew}
            />
          ),
      };
    }
    if (chosen?.kind === 'line') {
      return {
        title: 'Connection',
        icon: <Spline size={18} />,
        body:
          chosenLine !== undefined ? (
            <ConnectionPanel
              key={chosenLine.id}
              line={chosenLine}
              picture={whole}
              names={names}
              facts={facts.get(chosenLine.id)}
              sample={sample}
              defaults={defaults}
              packages={packages}
              search={search}
              writes={writes}
              onRemove={() => {
                removeConnection(chosenLine);
              }}
              onPutBack={() => {
                void editing.putBackLine(chosenLine);
              }}
              onMock={(mocked) => {
                void editing.setMock(chosenLine.from, chosenLine.to, mocked);
              }}
            />
          ) : chosenThing !== undefined ? (
            <ThingPanel
              key={chosenThing.id}
              thing={chosenThing}
              picture={whole}
              planeAgents={planeAgents}
              search={search}
              writes={writes}
              onRemove={() => {
                removeThing(chosenThing);
              }}
              onMock={(mocked) => {
                void editing.setMock(chosenThing.owner, chosenThing.entry, mocked);
              }}
              onDiscardNew={discardNew}
            />
          ) : (
            <NoConnection words="The Map draws no such connection: the entry it stood for is gone, or its agent is." />
          ),
      };
    }
    return {
      title: 'Namespace',
      icon: <Network size={18} />,
      body: <NamespacePanel picture={whole} legendAsked={legendAsked} />,
    };
  })();

  if (planeAgents.loading) return <Quiet className="flex-1">Asking the plane…</Quiet>;
  if (!planeAgents.read) {
    return (
      <Quiet className="flex-1">
        The plane&apos;s agents could not be read.
        {planeAgents.error !== null && planeAgents.error !== undefined && (
          <span className="mt-1 block text-xs">{wordsOf(planeAgents.error)}</span>
        )}
      </Quiet>
    );
  }
  const waitsForSources = full && !sourcesRead;
  const deleted = deleting === undefined ? undefined : planeAgents.byId.get(deleting);

  // A box of the prefixes was pressed: the Map is drawn for what is
  // ticked now, and what was chosen stays chosen while it is still drawn.
  const tickPrefix = (prefix: string): void => {
    const next = toggled(ticked, prefix);
    go((previous) => {
      const stays =
        previous.agent !== undefined && (next.length === 0 || covers(next, previous.agent));
      return patched<MapSearch>(stays ? previous : chosenOnMap(previous, undefined), {
        prefix: prefixesText(next),
      });
    });
  };

  // The filters and the card under them take the presses on themselves
  // alone: beside the narrower of the two the picture is pressed.
  const topLeft = (
    <div className="flex flex-col items-start gap-2">
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
        {FILTER_WORDS.filter(([filter]) => filter !== 'drafts' || filterIds[filter].length > 0).map(
          ([filter, word]) => (
            <span key={filter} className="rounded-full bg-ground">
              <Chip
                active={search.filter === filter}
                count={filterIds[filter].length}
                onClick={() => {
                  const on = search.filter !== filter;
                  go((previous) => {
                    const next: MapSearch = { ...previous };
                    if (on) next.filter = filter;
                    else delete next.filter;
                    return next;
                  });
                }}
              >
                {word}
              </Chip>
            </span>
          ),
        )}
      </div>
      {prefixCard && (
        <div className="pointer-events-auto">
          <PrefixCard
            rows={rows}
            ticked={ticked}
            folded={prefixFolded}
            onFold={foldPrefix}
            onToggle={tickPrefix}
          />
        </div>
      )}
    </div>
  );

  const topRight = (
    <div className="flex items-center gap-1">
      {/* Deploy counts the drafts that can go now. One that cannot waits,
          and its own panel says why. */}
      {batch.drafts > 0 &&
        writes &&
        (batch.go.length === 0 ? (
          <span className="mr-1 inline-flex h-8 items-center rounded-md border border-line-strong bg-surface px-3 text-[13px] text-ink-secondary">
            {batch.word}
          </span>
        ) : (
          <button
            type="button"
            onClick={batch.begin}
            className="mr-1 inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-semibold text-on-accent hover:brightness-105"
          >
            {batch.word}
            <PlaneMark />
          </button>
        ))}
      <button
        type="button"
        aria-pressed={activity}
        title={
          !activity
            ? 'The Map is a plain picture of grants'
            : following.broken === undefined
              ? 'The calls are painted on the Map, as they happen'
              : `The calls are not told right now: the stream of the namespace's calls ended${
                  following.broken === '' ? '' : ` (${following.broken})`
                } and is taken up again`
        }
        onClick={() => {
          setActivity(!activity);
        }}
        className={cx(
          'inline-flex h-8 items-center gap-1.5 rounded-md border bg-surface px-2.5 text-[13px]',
          activity ? 'border-line-strong text-ink' : 'border-line text-ink-muted',
        )}
      >
        <Activity
          size={15}
          className={activity && following.broken === undefined ? 'text-accent-text' : ''}
        />
        {activity && following.broken !== undefined ? 'Reconnecting…' : 'Activity'}
      </button>
      <Menu
        trigger={
          <IconButton label="The Map's menu" className="border border-line-strong bg-surface">
            <Ellipsis size={16} />
          </IconButton>
        }
      >
        <MenuItem
          icon={!full ? <Check size={14} /> : undefined}
          hint="The agents and their lines alone"
          onSelect={() => {
            setForm(full ? 'compact' : 'full');
          }}
        >
          Compact
        </MenuItem>
        <MenuItem
          onSelect={() => {
            setFit((held) => ({ stamp: held.stamp + 1, nodes: undefined }));
          }}
        >
          Fit
        </MenuItem>
        <MenuItem
          icon={<Link2 size={14} />}
          onSelect={() => {
            void copyText(window.location.href);
          }}
        >
          Copy link
        </MenuItem>
        <MenuItem
          onSelect={() => {
            // The legend is a part of the namespace's panel: what is
            // chosen is let go, and the panel stands on its legend.
            setLegendOpen(true);
            setLegendAsked((asked) => asked + 1);
            go((previous) => chosenOnMap(previous, undefined));
            showColumn(true);
          }}
        >
          Legend
        </MenuItem>
      </Menu>
      {writes && <NewAgentMenu planeAgents={planeAgents} framed />}
    </div>
  );

  // WHAT STANDS AT THE CANVAS'S TOP: what an act said, the drafts that
  // were discarded and can be put back, and what the last deploy did.
  // EACH IS SHOWN WHILE IT STANDS, ONE UNDER THE OTHER. The offer to put
  // a draft back is the one way to that act, and it ends when the Map is
  // left: no word that only tells something stands in its place.
  const alert = said !== undefined && (
    <div
      role="alert"
      className="sheet flex max-w-[560px] items-start gap-2 px-3 py-2 text-[13px] text-ink"
    >
      <span className="min-w-0 flex-1 leading-snug">{said}</span>
      <IconButton
        label="Close"
        className="-my-1 -mr-1.5 size-6"
        onClick={() => {
          setSaid(undefined);
        }}
      >
        <X size={13} />
      </IconButton>
    </div>
  );
  const takenBack = writes && discardedIds.length > 0 && (
    // What was discarded is gone from the picture: this line takes a slip back.
    <div role="status" className="sheet flex max-w-[560px] flex-col gap-1 px-3 py-1.5 text-[13px]">
      {discardedIds.map((id) => (
        <div key={id} className="flex items-center gap-2 text-ink">
          <span className="min-w-0 flex-1 truncate">
            <span className="mono text-xs">{id}</span> was discarded.
          </span>
          <Button
            small
            onClick={() => {
              void editing.putBack(id).then((back) => {
                // Where it could not be put back whole, it is still offered: nothing is chosen.
                if (!back) return;
                showColumn(true);
                go((previous) => chosenOnMap(previous, { kind: 'agent', id }));
              });
            }}
          >
            <Undo2 size={12} />
            Put back
          </Button>
          <IconButton
            label="Close"
            className="-my-1 -mr-1.5 size-6"
            onClick={() => {
              forgetDraft(id);
            }}
          >
            <X size={13} />
          </IconButton>
        </div>
      ))}
    </div>
  );
  const report = batch.outcome !== undefined && (
    <div role="status" className="sheet px-3 py-1.5 text-[13px] text-ink">
      {batch.outcome.deployed} deployed
      {batch.outcome.left > 0 &&
        ` · ${String(batch.outcome.left)} ${batch.outcome.left === 1 ? 'is' : 'are'} still ${batch.outcome.left === 1 ? 'a draft' : 'drafts'}`}
    </div>
  );
  const notice =
    alert === false && takenBack === false && report === false ? undefined : (
      <div className="flex flex-col items-center gap-1.5">
        {alert}
        {takenBack}
        {report}
      </div>
    );

  return (
    <div ref={watchMiddle} className="relative flex h-full min-w-0 flex-1">
      <HotContext.Provider value={hot}>
        <MapContext.Provider value={view}>
          <AddingContext.Provider value={addingActs}>
            <div ref={watchCanvas} className="relative flex h-full min-w-0 flex-1">
              {waitsForSources ? (
                <Quiet className="flex-1">Reading the agents&apos; sources…</Quiet>
              ) : (
                <Canvas
                  drawn={drawn}
                  size={{ width: placing.width, height: placing.height }}
                  room={canvasRoom}
                  corner={corner}
                  again={tickedKey}
                  opening={opening}
                  openOn={lit === undefined || chosen === undefined ? undefined : [...lit]}
                  inSight={inSight}
                  fit={fit}
                  onFitted={() => undefined}
                  onHot={hot.set}
                  onAdding={setAdding}
                  onChooseLine={chooseLine}
                  onLetGo={() => {
                    if (chosen !== undefined) go((previous) => chosenOnMap(previous, undefined));
                  }}
                  onFitTo={(agentId) => {
                    // The second press of the two let the agent go: it is chosen again, and fitted.
                    place.open(agentId, undefined, { mark: 'fit' });
                    showColumn(true);
                  }}
                  onConnect={(from, drawnBlock) => {
                    const block = agentBehind(drawnBlock);
                    void editing.connect(from, block).then((changed) => {
                      if (!changed) return;
                      setAdding(undefined);
                      showColumn(true);
                      const holder = partOfHolder(from);
                      if (holder.part === 'tests') {
                        // The tests are chosen: what they use now stands after them.
                        go((previous) =>
                          chosenOnMap(previous, { kind: 'tests', id: holder.agentId }),
                        );
                        return;
                      }
                      // The puller is chosen, the caret in its text: a new
                      // connection asks for its sentence.
                      const puller = whole.byId.get(from);
                      place.open(puller?.type === 'interface' ? block : from, undefined, {
                        mark: 'write',
                      });
                    });
                  }}
                  topLeft={topLeft}
                  topRight={topRight}
                  notice={notice}
                />
              )}
              {!waitsForSources && picture.agents.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <Quiet>
                    {holderWords()} holds no agent yet.
                    {/* The three steps to a first reply stand on the Agents screen, where they end. */}
                    <Link
                      to="/agents"
                      className="pointer-events-auto mt-1 block font-medium text-accent-text hover:underline"
                    >
                      Three steps to a first reply
                    </Link>
                  </Quiet>
                </div>
              )}
            </div>
          </AddingContext.Provider>
        </MapContext.Provider>
      </HotContext.Provider>
      {column && (
        <Column
          label={panel.title}
          icon={panel.icon}
          title={panel.title}
          onClose={() => {
            showColumn(false);
          }}
        >
          {panel.body}
        </Column>
      )}
      {deleted !== undefined && (
        <DeleteDialog
          agent={deleted}
          open
          stay
          onOpenChange={(open) => {
            if (!open) setDeleting(undefined);
          }}
        />
      )}
    </div>
  );
}
