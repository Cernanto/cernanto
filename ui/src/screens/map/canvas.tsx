// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  Background,
  BackgroundVariant,
  Controls,
  getSmoothStepPath,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  useViewport,
} from '@xyflow/react';
import type {
  ConnectionLineComponentProps,
  FinalConnectionState,
  NodeChangeset,
  ReactFlowInstance,
} from '@xyflow/react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';

import type { Drawn } from '../../model/map/drawn.js';
import { tabOrder, walk } from '../../model/map/drawn.js';
import { framed } from '../../api/connection.js';
import { ASKED, EDGE, edgesOf, fitsAtHalf, HALF, intoSight } from '../../model/map/fit.js';
import type { Edges, Size } from '../../model/map/fit.js';
import { nearestLine } from '../../model/map/geometry.js';
import { thingOfChoice } from '../../model/map/picture.js';
import { SIZES } from '../../model/map/placing.js';
import type { Box } from '../../model/map/placing.js';
import { useLook } from '../../state/theme.js';
import { AddMenu } from './add-menu.js';
import { AbsentBlock, AgentBlock, TestsBlock, ThingBlock } from './blocks.js';
import type { MapNode } from './blocks.js';
import { useMapView } from './context.js';
import type { AddAt } from './context.js';
import { Line } from './line.js';
import type { MapEdge } from './line.js';

const FLOW_OPTIONS = { hideAttribution: true };
const NODE_TYPES = { agent: AgentBlock, thing: ThingBlock, tests: TestsBlock, absent: AbsentBlock };
const EDGE_TYPES = { line: Line };

/** How round a turn of a line is. */
const TURN = 6;

/** Edges as a fit takes them. */
function padded(edge: Edges): {
  top: `${number}px`;
  right: `${number}px`;
  bottom: `${number}px`;
  left: `${number}px`;
} {
  return {
    top: `${edge.top}px`,
    right: `${edge.right}px`,
    bottom: `${edge.bottom}px`,
    left: `${edge.left}px`,
  };
}
/** How far under the blocks the lowest line stands: a line's level is
 * counted up from it, and the highest still stands under every block. */
const UNDER_THE_BLOCKS = 5;
/** No block was measured yet. */
const NOTHING_MEASURED: ReadonlyMap<string, Size> = new Map();
/** How far a pointer goes before a press on the + is a pull. */
const PULL_FROM = 12;
/** What is laid over the picture stands over every block: the chosen
 * agent's tests and small things, in the compact form. */
const OVER_THE_BLOCKS = 5;
/** The room the small map takes from the canvas's bottom right corner, with a little air. */
const SMALL_MAP: Size = { width: 230, height: 180 };

/** A line while it is pulled: as one that is not on the plane yet. */
function Pulled({ fromX, fromY, toX, toY }: ConnectionLineComponentProps): ReactNode {
  const [path] = getSmoothStepPath({
    sourceX: fromX,
    sourceY: fromY,
    sourcePosition: Position.Bottom,
    targetX: toX,
    targetY: toY,
    targetPosition: Position.Top,
    borderRadius: TURN,
  });
  return (
    <g>
      <path d={path} fill="none" stroke="var(--accent)" strokeWidth={1.75} strokeDasharray="6 4" />
      <circle cx={toX} cy={toY} r={3.5} fill="var(--accent)" />
    </g>
  );
}

/** The small map of the whole, only while the Map is larger than the window. */
function SmallMap({
  width,
  height,
  room,
}: {
  width: number;
  height: number;
  room: Size;
}): ReactNode {
  const { zoom } = useViewport();
  if (width * zoom <= room.width + 1 && height * zoom <= room.height + 1) return null;
  return <MiniMap pannable zoomable position="bottom-right" ariaLabel="The whole Map, small" />;
}

/** The canvas of the Map: the picture, moved and zoomed, pressed and pulled. */
export function Canvas({
  embedded = false,
  drawn,
  size,
  room,
  corner,
  again,
  opening,
  openOn,
  inSight,
  fit,
  onFitted,
  onHot,
  onAdding,
  onChooseLine,
  onLetGo,
  onConnect,
  onFitTo,
  topLeft,
  topRight,
  notice,
}: {
  embedded?: boolean;
  drawn: Drawn;
  /** The picture's own size at full size. */
  size: Size;
  /** The room the canvas has now, the column's taken off. */
  room: Size;
  /** The room a card takes from the canvas's top left corner: a fit of the whole picture leaves it free. */
  corner: Size | undefined;
  /** What the picture is drawn for: once that is another, the Map opens again as at first. */
  again: string;
  /** What the Map opens on where it does not fit at half size: the agent that holds the most calls. */
  opening: string | undefined;
  /** What an address that names something chosen opens on: that thing and what it touches. */
  openOn: readonly string[] | undefined;
  /** What is kept in sight: the box of what is chosen. */
  inSight: Box | undefined;
  /** Asks to fit the window to some blocks: a count that moves at each asking. */
  fit: { stamp: number; nodes: string[] | undefined };
  onFitted: () => void;
  onHot: (line: string | undefined) => void;
  onAdding: (adding: AddAt | undefined) => void;
  onChooseLine: (line: string) => void;
  onLetGo: () => void;
  /** A pulled line was let go on a block. */
  onConnect: (from: string, block: string) => void;
  /** An agent's block was pressed twice: the window is fitted to it and what it touches. */
  onFitTo: (agentId: string) => void;
  topLeft: ReactNode;
  topRight: ReactNode;
  /** Words over the picture: what kept an act from being made. */
  notice: ReactNode;
}): ReactNode {
  const view = useMapView();
  const instance = useId();
  const [look] = useLook();
  const flow = useRef<ReactFlowInstance<MapNode, MapEdge> | null>(null);
  const [ready, setReady] = useState(false);
  const ground = useRef<HTMLDivElement | null>(null);
  const pull = useRef({ x: 0, y: 0, ended: 0 });

  // WHAT THE CANVAS MEASURED OF A BLOCK IS HANDED BACK WITH IT. The
  // blocks are made anew at every drawing, and the canvas package takes
  // a block that comes without its measure for one it never saw: it
  // forgets where its points are, takes every line that ends there out
  // until it has measured them again, and puts the lines back as new
  // elements. A press that is down on a line at that moment chooses
  // nothing. So the measure the package tells is kept, and every block
  // is handed back with its own.
  const [measured, setMeasured] = useState<ReadonlyMap<string, Size>>(NOTHING_MEASURED);
  const onNodesChange = useCallback((changes: NodeChangeset<MapNode>) => {
    const sizes = changes.getByType('dimensions');
    if (sizes.length === 0) return;
    setMeasured((held) => {
      let next: Map<string, Size> | undefined;
      for (const change of sizes) {
        if (change.dimensions === undefined) continue;
        const { width, height } = change.dimensions;
        const was = held.get(change.id);
        if (was?.width === width && was.height === height) continue;
        next ??= new Map(held);
        next.set(change.id, { width, height });
      }
      return next ?? held;
    });
  }, []);

  const nodes = useMemo((): MapNode[] => {
    const byId = new Map(drawn.blocks.map((block) => [block.id, block]));
    const told = (id: string): { measured?: Size } => {
      const size = measured.get(id);
      return size === undefined ? {} : { measured: size };
    };
    const blocks = tabOrder(drawn.blocks).flatMap((id): MapNode[] => {
      const block = byId.get(id);
      if (block === undefined) return [];
      return [
        {
          id: block.id,
          type: 'agent',
          position: { x: block.box.x, y: block.box.y },
          width: block.box.width,
          height: block.box.height,
          data: { block },
          ...told(block.id),
          // The chosen block stands over what is laid over the picture
          // for it: its bin is its own, and lies on no plate.
          ...(block.chosen ? { zIndex: OVER_THE_BLOCKS + 1 } : {}),
          ariaLabel: `${block.agent.id}, ${block.agent.type}`,
        },
      ];
    });
    return [
      ...blocks,
      ...drawn.tests.map((tests): MapNode => ({
        id: tests.id,
        type: 'tests',
        position: { x: tests.box.x, y: tests.box.y },
        width: SIZES.tests.width,
        height: SIZES.tests.height,
        data: { tests },
        ...told(tests.id),
        ...(tests.over ? { zIndex: OVER_THE_BLOCKS } : {}),
        ariaLabel: `The tests of ${tests.agent.id}`,
      })),
      ...drawn.things.map((thing): MapNode => ({
        id: thing.id,
        type: 'thing',
        position: { x: thing.box.x, y: thing.box.y },
        width: thing.box.width,
        height: thing.box.height,
        data: { thing },
        ...told(thing.id),
        ...(thing.over ? { zIndex: OVER_THE_BLOCKS } : {}),
        ariaLabel:
          thing.thing.part === 'tests'
            ? `${thing.thing.entry}, used by the tests of ${thing.thing.owner}`
            : `${thing.thing.entry}, used by ${thing.thing.owner}`,
      })),
      ...drawn.absent.map((absent): MapNode => ({
        id: absent.id,
        type: 'absent',
        position: { x: absent.box.x, y: absent.box.y },
        width: absent.box.width,
        height: absent.box.height,
        data: { absent },
        ...told(absent.id),
        focusable: false,
        ariaLabel: `${absent.id}, missing from this platform`,
      })),
    ];
  }, [drawn, measured]);

  const edges = useMemo(
    (): MapEdge[] =>
      drawn.lines.map((line) => ({
        id: line.id,
        type: 'line',
        source: line.from,
        target: line.to,
        // The short line of an agent's tests runs from their side to the
        // agent's; every other line leaves a lower edge and reaches a top.
        sourceHandle: line.kind === 'tie' ? 'out' : 'bottom',
        targetHandle: line.kind === 'tie' ? 'tests' : 'top',
        // Which line is drawn over which is its level, counted from
        // under the blocks: its element keeps its place among the others.
        zIndex: line.level - UNDER_THE_BLOCKS,
        data: { line },
      })),
    [drawn],
  );

  // HOW IT OPENS: fitted to the window, never larger than full size and
  // never smaller than half. A Map that does not fit at half size opens
  // at half size on the agent that holds the most calls now. An address
  // that names something chosen opens on that thing and what it touches,
  // so a link opens the same view.
  const opened = useRef(false);
  const fitEdges = edgesOf(size, room, corner, EDGE);
  const fits = fitsAtHalf(size, room, corner);
  // The picture is drawn for something else, other prefixes or the other
  // form, and its blocks stand elsewhere: it opens again.
  const openedFor = useRef(again);
  useEffect(() => {
    if (openedFor.current === again) return;
    openedFor.current = again;
    opened.current = false;
  }, [again]);
  useEffect(() => {
    const made = flow.current;
    if (!ready || made === null || opened.current || nodes.length === 0 || room.width === 0) return;
    opened.current = true;
    if (openOn !== undefined && openOn.length > 0) {
      void made.fitView({
        minZoom: HALF,
        maxZoom: 1,
        padding: framed ? '38px' : '80px',
        nodes: openOn.map((id) => ({ id })),
      });
      return;
    }
    if (embedded) {
      void made.fitView({ minZoom: 0.1, maxZoom: 1, padding: '26px' });
      return;
    }
    if (fits) {
      void made.fitView({ minZoom: HALF, maxZoom: 1, padding: padded(fitEdges) });
      return;
    }
    const first = drawn.blocks.find((block) => block.id === opening) ?? tabOrder(drawn.blocks)[0];
    const box =
      typeof first === 'string'
        ? drawn.blocks.find((block) => block.id === first)?.box
        : first?.box;
    if (box === undefined) return;
    // That agent stands in the middle, with what uses it over it and
    // what it uses under it.
    void made.setCenter(box.x + box.width / 2, box.y + box.height / 2, { zoom: HALF });
    // It opens once, on what stood when the picture was first drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, nodes.length, room.width, room.height, again]);

  // A fit that was asked for: the whole Map, or what is chosen and what it touches.
  const fitted = useRef(0);
  useEffect(() => {
    const made = flow.current;
    if (!ready || made === null || fit.stamp === fitted.current) return;
    fitted.current = fit.stamp;
    void made.fitView({
      maxZoom: 1,
      duration: 220,
      padding: fit.nodes === undefined ? padded(edgesOf(size, room, corner, ASKED)) : '80px',
      ...(fit.nodes === undefined ? {} : { nodes: fit.nodes.map((id) => ({ id })) }),
    });
    onFitted();
    // It is made once for each asking, whatever else changed since: the stamp says so.
  }, [ready, fit, onFitted, size, room, corner]);

  // NOTHING MOVES AT A CLICK. The column takes room from the Map, and
  // an act may move the blocks: the Map moves only as far as it takes
  // to keep what is chosen in sight, clear of what stands over the
  // canvas's corners. What stands wholly out of sight when it is
  // chosen was pressed nowhere on the picture, and is brought to the
  // middle.
  const sightKey =
    inSight === undefined
      ? ''
      : `${String(inSight.x)} ${String(inSight.y)} ${String(inSight.width)} ${String(inSight.height)}`;
  const lastSight = useRef('');
  useEffect(() => {
    // Whether the box is another than before, or the room alone changed.
    const fresh = lastSight.current !== sightKey;
    lastSight.current = sightKey;
    const made = flow.current;
    if (!ready || made === null || inSight === undefined || !opened.current) return;
    const { x, y, zoom } = made.getViewport();
    // The small map stands only while the Map is larger than the window.
    const smallMap =
      !framed && (size.width * zoom > room.width + 1 || size.height * zoom > room.height + 1);
    const { dx, dy } = intoSight(
      {
        x: inSight.x * zoom + x,
        y: inSight.y * zoom + y,
        width: inSight.width * zoom,
        height: inSight.height * zoom,
      },
      room,
      { topLeft: corner, bottomRight: smallMap ? SMALL_MAP : undefined },
      fresh,
    );
    if (dx === 0 && dy === 0) return;
    void made.setViewport({ x: x + dx, y: y + dy, zoom }, { duration: 200 });
    // The box is read by its figures: its own identity changes at every drawing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, sightKey, room.width, room.height]);

  // The blocks go to their new places in one short movement, once the
  // Map has opened: a change of the agents or the lines, never of what
  // is chosen.
  const places = useMemo(
    () =>
      drawn.blocks
        .map((block) => `${block.id}:${String(block.box.x)},${String(block.box.y)}`)
        .join('|'),
    [drawn.blocks],
  );
  const [settling, setSettling] = useState(false);
  const placed = useRef(places);
  useEffect(() => {
    if (placed.current === places) return undefined;
    placed.current = places;
    if (!opened.current) return undefined;
    setSettling(true);
    const timer = window.setTimeout(() => {
      setSettling(false);
    }, 260);
    return () => {
      window.clearTimeout(timer);
    };
  }, [places]);

  const pointOf = useCallback((event: { clientX: number; clientY: number }) => {
    return flow.current?.screenToFlowPosition({ x: event.clientX, y: event.clientY });
  }, []);

  // THE PICTURE'S KEYS ACT ONLY WHILE THE PICTURE HAS THE FOCUS, which a
  // press on it gives and a press in the column takes. A key pressed in
  // a field is that field's.
  const onKey = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement;
    const typing =
      target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
    if (typing) return;
    if (event.key === 'Escape') {
      if (view.adding !== undefined) onAdding(undefined);
      else onLetGo();
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      // A block that Tab reached is chosen. WHAT STANDS ON A BLOCK IS
      // PRESSED BY ITS OWN KEYS: with the focus on a block's button, its
      // bin, the mark of its tests, the two keys are that button's, and
      // the picture takes them only where a block itself has the focus.
      const node = target.closest<HTMLElement>('.react-flow__node');
      if (node === null || target !== node) return;
      const id = node.dataset['id'];
      const found = id === undefined ? undefined : nodes.find((one) => one.id === id);
      if (found === undefined) return;
      event.preventDefault();
      if (found.type === 'agent') view.chooseAgent(found.id);
      else if (found.type === 'tests') view.chooseTests(found.data.tests.agent.id);
      else if (found.type === 'thing') view.chooseThing(found.data.thing.thing);
      return;
    }
    const chosen = view.chosen;
    if (chosen === undefined) return;
    if (
      chosen.kind === 'agent' &&
      (event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight')
    ) {
      // The arrows walk the Map from the chosen block.
      event.preventDefault();
      const next = walk(chosen.id, event.key, drawn);
      if (next !== undefined) view.chooseAgent(next);
      return;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && view.writes) {
      event.preventDefault();
      if (chosen.kind === 'line') {
        // A line of the picture, or a small thing that has none: what an
        // agent's tests name, the document it implements.
        const line = drawn.lines.find((one) => one.chosen);
        if (line !== undefined) {
          if (line.state !== 'gone') view.removeLine(line);
          return;
        }
        const thing = thingOfChoice(view.picture, chosen.id);
        if (thing !== undefined) view.removeThing(thing);
      } else if (chosen.kind === 'agent') {
        const agent = view.picture.byId.get(chosen.id);
        if (agent !== undefined && !agent.discarded) view.removeAgent(chosen.id);
      }
    }
  };

  // THE PICTURE KEEPS THE KEYS WHEN WHAT HELD THEM LEAVES IT. A press of
  // a block's own button may take that button away: a bin whose block
  // leaves, the mark that adds tests once the tests are drawn. The
  // focus would fall to the page, and the picture's keys would act no
  // more until a press gave them back. So the picture takes the focus
  // where the thing that last had it on the picture is gone and nothing
  // else took it. It is asked when the picture's own elements change,
  // whoever drew them again and in whatever order a browser tells that
  // a thing lost the focus and takes the thing away. A press of the
  // pointer outside the picture says that the reader went elsewhere,
  // whether or not what was pressed takes the focus, which is each
  // browser's own: the picture takes nothing back after it.
  const focused = useRef<Element | null>(null);
  useEffect(() => {
    const root = ground.current;
    if (root === null) return undefined;
    const watcher = new MutationObserver(() => {
      const was = focused.current;
      if (was === null || was.isConnected) return;
      focused.current = null;
      const now = document.activeElement;
      if (now === null || now === document.body) root.focus({ preventScroll: true });
    });
    watcher.observe(root, { childList: true, subtree: true });
    const elsewhere = (event: PointerEvent): void => {
      if (!(event.target instanceof Node) || !root.contains(event.target)) focused.current = null;
    };
    document.addEventListener('pointerdown', elsewhere, true);
    return () => {
      watcher.disconnect();
      document.removeEventListener('pointerdown', elsewhere, true);
    };
  }, []);

  const adding = view.adding;
  return (
    <div
      ref={ground}
      tabIndex={-1}
      aria-label="The Map"
      className={`relative h-full min-w-0 flex-1 outline-none${settling ? ' map-settling' : ''}`}
      onKeyDown={onKey}
      onFocusCapture={(event) => {
        focused.current = event.target;
      }}
      onPointerDownCapture={(event) => {
        // A press on the picture gives it the keys; a field on it keeps its own.
        const target = event.target as HTMLElement;
        const field = target.closest('input, textarea, [contenteditable="true"]');
        if (field === null && !ground.current?.contains(document.activeElement)) {
          ground.current?.focus({ preventScroll: true });
        }
      }}
    >
      <ReactFlow
        id={instance}
        proOptions={FLOW_OPTIONS}
        zoomOnScroll={!embedded && !framed}
        preventScrolling={!embedded && !framed}
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        forceColorMode={look}
        nodesDraggable={false}
        nodesConnectable={view.writes}
        nodesFocusable
        edgesFocusable={false}
        elementsSelectable={false}
        disableKeyboardA11y
        connectOnClick={false}
        deleteKeyCode={null}
        selectionKeyCode={null}
        multiSelectionKeyCode={null}
        zoomOnDoubleClick={false}
        connectionLineComponent={Pulled}
        minZoom={0.1}
        maxZoom={2}
        isValidConnection={(pulled) => view.refusal(pulled.source, pulled.target) === undefined}
        onInit={(instance) => {
          flow.current = instance;
          setReady(true);
        }}
        onConnectStart={(event) => {
          const at = 'clientX' in event ? event : event.touches[0];
          if (at !== undefined) pull.current = { x: at.clientX, y: at.clientY, ended: 0 };
        }}
        onConnect={(pulled) => {
          onConnect(pulled.source, pulled.target);
        }}
        onConnectEnd={(event, state: FinalConnectionState) => {
          const at = 'clientX' in event ? event : event.changedTouches[0];
          if (at === undefined) return;
          const far = Math.hypot(at.clientX - pull.current.x, at.clientY - pull.current.y);
          pull.current.ended = performance.now();
          // Let go over the ground: the field that adds opens where it was let go.
          if (far > PULL_FROM && state.toNode === null && state.fromNode !== null) {
            const box = ground.current?.getBoundingClientRect();
            if (box === undefined) return;
            onAdding({
              at: 'ground',
              id: state.fromNode.id,
              x: at.clientX - box.left,
              y: at.clientY - box.top,
              fromX: pull.current.x - box.left,
              fromY: pull.current.y - box.top,
            });
          }
        }}
        onNodeClick={(_, node) => {
          onAdding(undefined);
          if (node.type === 'agent') view.chooseAgent(node.id);
          else if (node.type === 'tests') view.chooseTests(node.data.tests.agent.id);
          else if (node.type === 'thing') view.chooseThing(node.data.thing.thing);
        }}
        onNodeDoubleClick={(_, node) => {
          // A double click fits the window to the agent and what it touches.
          if (node.type === 'agent') onFitTo(node.id);
        }}
        onEdgeClick={(event, edge) => {
          // A press takes the line nearest to it: two lines run nine
          // pixels apart, and the canvas by itself names the one it drew last.
          const point = pointOf(event);
          const line =
            (point === undefined ? undefined : nearestLine(point, drawn.routes)) ?? edge.id;
          onAdding(undefined);
          onChooseLine(line);
        }}
        onEdgeMouseMove={(event, edge) => {
          const point = pointOf(event);
          onHot((point === undefined ? undefined : nearestLine(point, drawn.routes)) ?? edge.id);
        }}
        onEdgeMouseLeave={() => {
          onHot(undefined);
        }}
        onPaneClick={() => {
          // The click that ends a pull over the ground is no click on the ground.
          if (performance.now() - pull.current.ended < 300) return;
          if (adding !== undefined) onAdding(undefined);
          else onLetGo();
        }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} />
        <Controls showInteractive={false} position="bottom-left" />
        {!framed && <SmallMap width={size.width} height={size.height} room={room} />}
        {/* What stands at the top left takes the presses on itself alone:
            the room between its parts is the picture's. */}
        <Panel position="top-left" style={{ pointerEvents: 'none' }}>
          {topLeft}
        </Panel>
        <Panel position="top-right">{topRight}</Panel>
        {notice !== undefined && notice !== null && notice !== false && (
          <Panel position="top-center">{notice}</Panel>
        )}
      </ReactFlow>
      {adding?.at === 'ground' && (
        <>
          {/* The line stays where it was let go, for as long as the field is open. */}
          <svg className="pointer-events-none absolute inset-0 z-30 size-full">
            <path
              d={
                getSmoothStepPath({
                  sourceX: adding.fromX,
                  sourceY: adding.fromY,
                  sourcePosition: Position.Bottom,
                  targetX: adding.x,
                  targetY: adding.y,
                  targetPosition: Position.Top,
                  borderRadius: TURN,
                })[0]
              }
              fill="none"
              stroke="var(--accent)"
              strokeWidth={1.75}
              strokeDasharray="6 4"
            />
            <circle cx={adding.x} cy={adding.y} r={3.5} fill="var(--accent)" />
          </svg>
          <div
            className="absolute z-40"
            style={{
              left: Math.max(8, Math.min(adding.x + 6, room.width - 356)),
              top: Math.max(8, Math.min(adding.y + 6, room.height - 330)),
            }}
          >
            <AddMenu owner={adding.id} />
          </div>
        </>
      )}
    </div>
  );
}
