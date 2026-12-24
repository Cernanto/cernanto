// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import dagre from '@dagrejs/dagre';
import type { EdgeLabel, GraphLabel, NodeLabel } from '@dagrejs/dagre';

import { returnLines } from './loops.js';
import { testsId, thingLineId } from './picture.js';

export { testsId, thingLineId };

// WHO PLACES THE BLOCKS: the Map does, by one rule, and nobody else. A
// source has no place to keep a position, and a picture two people see
// differently would be a second truth beside the source. So the same
// agents and lines always make the same picture, on every machine.
//
// The rule, in the order it is applied. The agents are split into
// groups, agents that lines join. Inside a group the blocks are laid in
// rows, who uses over what it uses and an interface over what
// implements it, by a layered layout that is handed the agents and the
// lines in the order of their ids. Then the lines are led: each has a
// point of its own on the lower edge of what it leaves and on the
// top edge of what it reaches, goes straight down, and turns at
// right angles in the room between two rows, on a level of its own.
// The levels of a room are laid in the order that spares crossings.
// Last the groups are laid side by side on shelves, the tallest first.

/** A point of the picture. */
export interface Point {
  x: number;
  y: number;
}

/** A block's place: its top left corner and its size. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The measures of the picture, in pixels at full size. */
export const SIZES = {
  /** An agent's block, compact and in full. */
  block: { width: 184, wide: 216, height: 52, tall: 90 },
  /** The small block of a thing that is no agent: a circle with its name under it. */
  thing: { width: 116, height: 56 },
  /** An agent the namespace does not hold. */
  absent: { width: 168, height: 40 },
  /** An agent's tests, beside it, and the gap between the two. Their
   * lines leave their lower edge: `margin` of it at each end holds no
   * point, and where no room is kept for the tests, in the compact
   * form, the points stand within `near` of the end towards the agent,
   * over the room no block's own line leaves from. */
  tests: { width: 86, height: 30, gap: 22, margin: 14, near: 34 },
  /** A small thing that stands in a block's own row, beside it, in the
   * compact form: a smaller circle with its name under it. What the
   * chosen agent uses stands so at one side, and what its tests use
   * that is no agent after its tests. */
  bead: { width: 92, height: 46, circle: 28, gap: 10 },
  /** Between two points of one edge, the least they may stand apart, and
   * how much of an edge at each end holds none. */
  point: { gap: 18, least: 10, margin: 44 },
  /** Two lines that would run down side by side closer than this are
   * kept from it by the order of their levels. */
  near: 8,
  /** Between two levels of a room, and between a level and a block. */
  level: { gap: 9, edge: 13 },
  /** Between a loop's outermost block and the lane of a line led back up. */
  lane: 18,
  /** Between two groups on a shelf, and between two shelves. */
  shelf: 34,
} as const;

/** A block to place: an agent's, or an absent agent's. */
export interface PlaceBlock {
  id: string;
  /** The least it is wide: it grows where its lines need more of an edge. */
  width: number;
  height: number;
  /** The small blocks that hang under it, by their ids. */
  things: readonly string[];
  /** Whether its tests stand as a block beside it. */
  tests: boolean;
  /** The small blocks that hang under its tests, by their ids. */
  testsThings: readonly string[];
  /** The room kept beside it for its tests: nothing where no tests stand. */
  aside: number;
}

/** The side of an agent's block its tests stand at. Everything that
 * stands in a block's row is laid from this one word. */
export const TESTS_SIDE: 'left' | 'right' = 'right';

/** The place of an agent's tests, beside its block. */
export function testsBoxOf(block: Box): Box {
  const { width, height, gap } = SIZES.tests;
  return {
    x: TESTS_SIDE === 'right' ? block.x + block.width + gap : block.x - gap - width,
    y: block.y + (SIZES.block.height - height) / 2,
    width,
    height,
  };
}

/** A small thing's place in a block's row, by where its row begins and which way it runs. */
function beadBox(block: Box, from: number, away: 1 | -1, nth: number): Box {
  const { width, height, circle } = SIZES.bead;
  return {
    x: away === 1 ? from + nth * width : from - (nth + 1) * width,
    y: block.y + SIZES.block.height / 2 - circle / 2,
    width,
    height,
  };
}

/**
 * The place of a small thing that an agent's tests use, where it stands
 * in its agent's row: after the tests, away from the agent.
 *
 * @param block - The agent's own block.
 * @param nth - Its place among them, from zero.
 */
export function beadBoxOf(block: Box, nth: number): Box {
  const tests = testsBoxOf(block);
  const { gap } = SIZES.bead;
  return TESTS_SIDE === 'right'
    ? beadBox(block, tests.x + tests.width + gap, 1, nth)
    : beadBox(block, tests.x - gap, -1, nth);
}

/**
 * The place of a small thing at the side of a block that its tests do
 * not stand at: what the chosen agent uses, in the compact form.
 *
 * @param block - The agent's own block.
 * @param nth - Its place among them, from zero, away from the agent.
 */
export function otherBoxOf(block: Box, nth: number): Box {
  const { gap } = SIZES.bead;
  return TESTS_SIDE === 'right'
    ? beadBox(block, block.x - gap, -1, nth)
    : beadBox(block, block.x + block.width + gap, 1, nth);
}

/** The room an agent's tests take beside its block: the gap, and the tests. */
export const ASIDE = SIZES.tests.gap + SIZES.tests.width;

/** A line to lead. */
export interface PlaceLine {
  id: string;
  from: string;
  to: string;
  /** `tests`: a use of the tests of `from`, which leaves the lower edge of those tests. */
  kind: 'uses' | 'serves' | 'tests';
  /** A line to an interface, or from one to what implements it: the
   * line that is long where a line has to be. */
  hub: boolean;
}

/** What a placing is made from. */
export interface PlaceInput {
  blocks: readonly PlaceBlock[];
  lines: readonly PlaceLine[];
  /** Whether the Map is drawn in full: more room between the blocks of a row, less between two rows. */
  full: boolean;
  /** The room the Map is shown in, which the shelves are laid for. */
  room: { width: number; height: number };
}

/** What the placing measured of the lines as they are led. */
export interface Measures {
  /** The most levels a room between two rows holds. */
  levels: number;
  /** How often one line crosses another. */
  crossings: number;
  /** How many of them no order of levels could spare: two lines that change sides in one room. */
  forced: number;
  /** The least distance between two lines that run side by side. */
  closest: number;
  /** How many pairs of lines lie on each other anywhere: none, by the rule. */
  shared: number;
}

/** Where everything stands. */
export interface Placing {
  /** Each block's place: an agent's own block, an absent agent's, a thing's, and an agent's tests under `tests of <id>`. */
  boxes: ReadonlyMap<string, Box>;
  /** Each line's corners from what it leaves to what it reaches; a
   * thing's line under `<thing id> line`. A line of an agent's tests
   * leaves the lower edge of the tests, where they stand or would. */
  corners: ReadonlyMap<string, Point[]>;
  /** The lines that are led back up. */
  back: ReadonlySet<string>;
  width: number;
  height: number;
  measures: Measures;
}

/** A value the placing made a moment before: it is there. */
function held<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('the placing read a place it did not make');
  return value;
}

interface Stops {
  stops: Point[];
  rows: number[];
}

interface Hop {
  line: string;
  /** The stretch's place among its line's stretches. */
  index: number;
  a: Point;
  b: Point;
  room: number;
  level: number;
}

interface Led {
  id: string;
  from: string;
  to: string;
  /** Whether it leaves the tests of what it is from, and not that agent's own block. */
  tests: boolean;
}

interface PlacedGroup {
  boxes: Map<string, Box>;
  corners: Map<string, Point[]>;
  width: number;
  height: number;
  levels: number;
  forced: number;
}

/**
 * How wide a block is: its own least width, and wider where the lines
 * that reach it, or the lines that leave it, need more of an edge than
 * that, since every line has a point of its own and two points keep
 * apart.
 */
export function blockWidth(least: number, coming: number, going: number): number {
  const { margin, least: apart } = SIZES.point;
  return Math.max(least, 2 * margin + (Math.max(coming, going) - 1) * apart);
}

/**
 * Places the blocks and leads the lines.
 */
export function placeMap(input: PlaceInput): Placing {
  const { blocks, full } = input;
  const ordered = [...input.lines].sort((a, b) => a.id.localeCompare(b.id));
  const back = returnLines(ordered);
  const blockOf = new Map(blocks.map((block) => [block.id, block]));
  const lines = ordered.filter((line) => blockOf.has(line.from) && blockOf.has(line.to));

  // A block is as wide as the lines on its own edges ask: a line of its
  // tests leaves the tests, and takes none of its lower edge.
  const coming = new Map<string, number>();
  const going = new Map<string, number>();
  for (const line of lines) {
    coming.set(line.to, (coming.get(line.to) ?? 0) + 1);
    if (line.kind !== 'tests') going.set(line.from, (going.get(line.from) ?? 0) + 1);
  }
  const widthOf = (id: string): number => {
    const block = blockOf.get(id);
    if (block === undefined) return SIZES.thing.width;
    return blockWidth(block.width, coming.get(id) ?? 0, (going.get(id) ?? 0) + block.things.length);
  };
  // What stands beside a block is a part of the room it takes, and no
  // part of that block: before it where the tests stand at its left.
  const leadOf = (block: PlaceBlock): number => (TESTS_SIDE === 'left' ? block.aside : 0);

  // The groups: blocks joined by lines, whichever way a line points.
  const groupOf = new Map(blocks.map((block) => [block.id, block.id]));
  const head = (id: string): string => {
    let at = id;
    for (;;) {
      const next = groupOf.get(at);
      if (next === undefined || next === at) return at;
      at = next;
    }
  };
  for (const line of lines) groupOf.set(head(line.from), head(line.to));
  const groups = new Map<string, PlaceBlock[]>();
  for (const block of [...blocks].sort((a, b) => a.id.localeCompare(b.id))) {
    const key = head(block.id);
    const members = groups.get(key);
    if (members === undefined) groups.set(key, [block]);
    else members.push(block);
  }

  const placed = [...groups.values()].map((members) =>
    placeGroup(members, lines, back, { full, widthOf, leadOf }),
  );
  placed.sort((a, b) => b.height - a.height || b.width - a.width);

  // Shelves: the row width that gives the largest picture in the room.
  const shelves = (
    limit: number,
  ): { at: { x: number; y: number }[]; width: number; height: number } => {
    const at: { x: number; y: number }[] = [];
    let x = 0;
    let y = 0;
    let tall = 0;
    let width = 0;
    for (const group of placed) {
      if (x > 0 && x + group.width > limit) {
        x = 0;
        y += tall + SIZES.shelf;
        tall = 0;
      }
      at.push({ x, y });
      x += group.width + SIZES.shelf;
      tall = Math.max(tall, group.height);
      width = Math.max(width, x - SIZES.shelf);
    }
    return { at, width, height: y + tall };
  };
  const zoomOf = (one: { width: number; height: number }): number =>
    Math.min(
      input.room.width / Math.max(1, one.width),
      input.room.height / Math.max(1, one.height),
    );
  let best = shelves(Number.MAX_SAFE_INTEGER);
  const widest = Math.max(0, ...placed.map((group) => group.width));
  for (let limit = widest; limit < 9000; limit += 60) {
    const tried = shelves(limit);
    if (zoomOf(tried) > zoomOf(best)) best = tried;
  }

  const boxes = new Map<string, Box>();
  const corners = new Map<string, Point[]>();
  placed.forEach((group, index) => {
    const { x, y } = held(best.at[index]);
    for (const [id, box] of group.boxes) boxes.set(id, { ...box, x: box.x + x, y: box.y + y });
    for (const [id, points] of group.corners) {
      corners.set(
        id,
        points.map((point) => ({ x: point.x + x, y: point.y + y })),
      );
    }
  });
  return {
    boxes,
    corners,
    back,
    width: best.width,
    height: best.height,
    measures: {
      levels: Math.max(0, ...placed.map((group) => group.levels)),
      forced: placed.reduce((sum, group) => sum + group.forced, 0),
      ...measureLines([...corners.values()]),
    },
  };
}

/** Places one group of blocks that lines join, and leads its lines. */
function placeGroup(
  members: readonly PlaceBlock[],
  lines: readonly PlaceLine[],
  back: ReadonlySet<string>,
  how: {
    full: boolean;
    widthOf: (id: string) => number;
    leadOf: (block: PlaceBlock) => number;
  },
): PlacedGroup {
  const { full, widthOf, leadOf } = how;
  const ids = new Map(members.map((block) => [block.id, block]));
  // Two lines may join the same two blocks, an agent's own use and a
  // use of its tests: each is laid with a room of its own.
  const graph = new dagre.graphlib.Graph<GraphLabel, NodeLabel, EdgeLabel>({ multigraph: true });
  graph.setGraph({
    rankdir: 'TB',
    ranker: 'network-simplex',
    nodesep: full ? 18 : 16,
    edgesep: 8,
    ranksep: full ? 46 : 58,
  });
  graph.setDefaultEdgeLabel(() => ({}));
  const led: Led[] = [];
  const thingLines: Led[] = [];
  for (const block of members) {
    graph.setNode(block.id, { width: widthOf(block.id) + block.aside, height: block.height });
    // What hangs under an agent's block, and then what hangs under its tests,
    // which stand at its side: the layout keeps them in that order
    // where nothing else asks otherwise.
    const own = [...block.things].sort().map((thing) => ({ thing, tests: false }));
    const ofTests = [...block.testsThings].sort().map((thing) => ({ thing, tests: true }));
    for (const { thing, tests } of TESTS_SIDE === 'right'
      ? [...own, ...ofTests]
      : [...ofTests, ...own]) {
      graph.setNode(thing, { width: SIZES.thing.width, height: SIZES.thing.height });
      graph.setEdge(block.id, thing, { weight: 4 }, thingLineId(thing));
      thingLines.push({ id: thingLineId(thing), from: block.id, to: thing, tests });
    }
  }
  // A line to an interface, and from it to what implements it, is the
  // long one where a line has to be long, and so is a line of an
  // agent's tests. The rows are laid by the lines that point down: one
  // that is led back up takes no part.
  for (const line of lines) {
    if (!ids.has(line.from)) continue;
    const tests = line.kind === 'tests';
    if (!back.has(line.id)) {
      graph.setEdge(line.from, line.to, { weight: line.hub || tests ? 1 : 3 }, line.id);
    }
    led.push({ id: line.id, from: line.from, to: line.to, tests });
  }
  const mine = [...led, ...thingLines];
  dagre.layout(graph);
  // WHAT HANGS UNDER A BLOCK STANDS UNDER WHAT IT HANGS FROM. The layout
  // lays a block's small things in one row and in an order of its own;
  // the places are kept, and the things take them so that what the
  // agent uses stands at its own side of the row and what its tests
  // use at the side its tests stand at, each in the order of its id.
  for (const block of members) {
    if (block.things.length === 0 || block.testsThings.length === 0) continue;
    const own = [...block.things].sort();
    const ofTests = [...block.testsThings].sort();
    const inOrder = TESTS_SIDE === 'right' ? [...own, ...ofTests] : [...ofTests, ...own];
    const places = inOrder
      .map((thing) => ({ x: graph.node(thing).x ?? 0, y: graph.node(thing).y ?? 0 }))
      .sort((a, b) => a.x - b.x);
    inOrder.forEach((thing, nth) => {
      const place = held(places[nth]);
      const label = graph.node(thing);
      label.x = place.x;
      label.y = place.y;
    });
  }

  // THE ROWS, and each line's stops: where it leaves, the room the
  // layout kept for it in every row it passes, where it arrives.
  const boxOf = (id: string): Box => {
    const label = graph.node(id);
    return { x: label.x ?? 0, y: label.y ?? 0, width: label.width, height: label.height };
  };
  const all = graph.nodes();
  const rowYs = [...new Set(all.map((id) => Math.round(boxOf(id).y)))].sort((a, b) => a - b);
  const rowY = (row: number): number => held(rowYs[row]);
  const rowOf = (y: number): number => {
    let best = 0;
    for (let row = 1; row < rowYs.length; row += 1) {
      if (Math.abs(rowY(row) - y) < Math.abs(rowY(best) - y)) best = row;
    }
    return best;
  };
  const half = rowYs.map((y) =>
    Math.max(
      ...all.filter((id) => Math.round(boxOf(id).y) === y).map((id) => boxOf(id).height / 2),
    ),
  );
  // The middle of a block's own edges: its tests, where it has a block
  // of them, stand beside it and are no part of it.
  const middleOf = (id: string): number => {
    const block = ids.get(id);
    const box = boxOf(id);
    return block === undefined ? box.x : box.x - box.width / 2 + leadOf(block) + widthOf(id) / 2;
  };
  // WHERE THE LINES OF AN AGENT'S TESTS LEAVE: the lower edge of the
  // tests, which stand beside their agent, in the room kept for them or,
  // where none is kept, where they would stand. Kept their room, the
  // whole edge holds points but its margins; with none kept, in the
  // compact form, the points stand at the end towards the agent, over
  // the part of the next block's edge that none of its own lines leaves.
  const testsEdgeOf = (id: string): { middle: number; reach: number; y: number } => {
    const block = ids.get(id);
    const box = boxOf(id);
    const tests = testsBoxOf({
      x: box.x - box.width / 2 + (block === undefined ? 0 : leadOf(block)),
      y: box.y - box.height / 2,
      width: widthOf(id),
      height: box.height,
    });
    const { margin, near, width } = SIZES.tests;
    const kept = (block?.aside ?? 0) > 0;
    const towardsAgent = TESTS_SIDE === 'right' ? tests.x : tests.x + width - near;
    const from = kept ? tests.x + margin : towardsAgent + 6;
    const to = kept ? tests.x + width - margin : towardsAgent + near - 6;
    return { middle: (from + to) / 2, reach: (to - from) / 2, y: tests.y + tests.height };
  };
  /** Where a line leaves what it is from: the middle of the edge it leaves, and that edge's height. */
  const leaves = (line: Led): Point => {
    if (line.tests) {
      const edge = testsEdgeOf(line.from);
      return { x: edge.middle, y: edge.y };
    }
    const from = boxOf(line.from);
    return { x: middleOf(line.from), y: from.y + from.height / 2 };
  };
  const stopsOf = new Map<string, Stops>();
  const laneOf = new Map<string, number>();
  for (const line of mine) {
    if (back.has(line.id)) continue;
    const from = boxOf(line.from);
    const to = boxOf(line.to);
    const first = rowOf(from.y);
    const last = rowOf(to.y);
    const points = graph.edge(line.from, line.to, line.id).points ?? [];
    const stops: Point[] = [leaves(line)];
    const rows = [first];
    for (let row = first + 1; row < last; row += 1) {
      const kept = points.find((point) => Math.abs(point.y - rowY(row)) < 4);
      if (kept !== undefined) {
        stops.push({ x: kept.x, y: rowY(row) });
        rows.push(row);
      }
    }
    stops.push({ x: middleOf(line.to), y: to.y - to.height / 2 });
    rows.push(last);
    stopsOf.set(line.id, { stops, rows });
  }

  // A LINE THAT IS LED BACK UP has a lane of its own beside its loop:
  // the nearest place to its two blocks, at either side, where no block
  // stands in any row it passes and no other line runs down. It goes
  // out of the lower edge of what it leaves, to its lane, up the
  // lane, and into the top edge of what it uses: it leaves and
  // arrives as every use does.
  const boxes = all.map((id) => ({ ...boxOf(id), row: rowOf(boxOf(id).y) }));
  const taken: { x: number; top: number; bottom: number }[] = [];
  const ofThings = new Set(thingLines.map((line) => line.id));
  for (const [id, { stops, rows }] of stopsOf) {
    if (ofThings.has(id)) continue;
    stops.forEach((stop, index) => {
      const row = held(rows[index]);
      taken.push({ x: stop.x, top: Math.max(0, row - 1), bottom: row });
    });
  }
  const freeAt = (x: number, top: number, bottom: number): boolean =>
    boxes.every(
      (box) =>
        box.row < top ||
        box.row > bottom ||
        x < box.x - box.width / 2 - 10 ||
        x > box.x + box.width / 2 + 10,
    ) &&
    taken.every((one) => one.bottom < top || one.top > bottom || Math.abs(one.x - x) >= SIZES.near);
  const span = (line: Led): number => Math.abs(rowOf(boxOf(line.from).y) - rowOf(boxOf(line.to).y));
  const backs = led
    .filter((line) => back.has(line.id))
    .sort((a, b) => span(a) - span(b) || a.id.localeCompare(b.id));
  for (const line of backs) {
    const from = boxOf(line.from);
    const to = boxOf(line.to);
    const first = rowOf(from.y);
    const last = rowOf(to.y);
    const top = Math.min(first, last);
    const bottom = Math.max(first, last);
    const reach = (x: number): number =>
      Math.abs(leaves(line).x - x) + Math.abs(middleOf(line.to) - x);
    let lane: number | undefined;
    for (const side of [-1, 1]) {
      const edge =
        side === -1
          ? Math.min(from.x - from.width / 2, to.x - to.width / 2)
          : Math.max(from.x + from.width / 2, to.x + to.width / 2);
      for (let x = edge + side * SIZES.lane, tries = 0; tries < 4000; x += side * 2, tries += 1) {
        if (!freeAt(x, top, bottom)) continue;
        if (lane === undefined || reach(x) < reach(lane)) lane = x;
        break;
      }
    }
    const at = lane ?? Math.min(from.x - from.width / 2, to.x - to.width / 2) - SIZES.lane;
    laneOf.set(line.id, at);
    taken.push({ x: at, top, bottom });
    stopsOf.set(line.id, {
      stops: [
        leaves(line),
        { x: at, y: from.y + from.height / 2 },
        { x: at, y: to.y - to.height / 2 },
        { x: middleOf(line.to), y: to.y - to.height / 2 },
      ],
      rows: [first, first, last, last],
    });
  }

  // A POINT OF ITS OWN for each line, on the lower edge of what it
  // leaves and on the top edge of what it reaches. The points of
  // an edge stand side by side around its middle, in the order of
  // where their lines go, or come from, so two lines of one block do
  // not cross at it. No two lines share a point, and so none shares a
  // stretch.
  const stopsFor = (line: Led): Point[] => held(stopsOf.get(line.id)).stops;
  const lastStop = (line: Led): Point => held(stopsFor(line).at(-1));
  const firstStop = (line: Led): Point => held(stopsFor(line)[0]);
  const edgeOf = (id: string): number => (ids.has(id) ? widthOf(id) : SIZES.thing.width);
  const spread = (count: number, index: number, width: number): number =>
    count <= 1
      ? 0
      : (index - (count - 1) / 2) *
        Math.min(SIZES.point.gap, (width - 2 * SIZES.point.margin) / (count - 1));
  // The lines of a block's tests leave an edge of their own, and are
  // spread along it apart from their agent's own.
  const comingTo = new Map<string, Led[]>();
  const goingFrom = new Map<string, Led[]>();
  const goingFromTests = new Map<string, Led[]>();
  for (const id of all) {
    // A line that is led back up stands outermost, at the side of its lane.
    const outer = (line: Led, middle: number): number | undefined => {
      const lane = laneOf.get(line.id);
      return lane === undefined ? undefined : lane < middle ? -Infinity : Infinity;
    };
    const from = (line: Led): number => outer(line, middleOf(id)) ?? held(stopsFor(line).at(-2)).x;
    const towards = (line: Led): number => outer(line, leaves(line).x) ?? held(stopsFor(line)[1]).x;
    const by =
      (where: (line: Led) => number) =>
      (a: Led, b: Led): number =>
        (where(a) === where(b) ? 0 : where(a) < where(b) ? -1 : 1) || a.id.localeCompare(b.id);
    const leaving = mine.filter((line) => line.from === id);
    comingTo.set(id, mine.filter((line) => line.to === id).sort(by(from)));
    goingFrom.set(id, leaving.filter((line) => !line.tests).sort(by(towards)));
    goingFromTests.set(id, leaving.filter((line) => line.tests).sort(by(towards)));
  }
  for (const id of all) {
    (comingTo.get(id) ?? []).forEach((line, index, among) => {
      lastStop(line).x += spread(among.length, index, edgeOf(id));
    });
    (goingFrom.get(id) ?? []).forEach((line, index, among) => {
      firstStop(line).x += spread(among.length, index, edgeOf(id));
    });
    const ofTests = goingFromTests.get(id) ?? [];
    if (ofTests.length > 1) {
      const step = Math.min(SIZES.point.gap, (2 * testsEdgeOf(id).reach) / (ofTests.length - 1));
      ofTests.forEach((line, index) => {
        firstStop(line).x += (index - (ofTests.length - 1) / 2) * step;
      });
    }
  }
  // AN END THAT IS ALONE ON ITS EDGE MOVES TO KEEP ITS LINE STRAIGHT, as
  // far along the edge as points may stand: first where a line arrives,
  // then where it leaves. A thing is reached at the middle of its top,
  // and nowhere else.
  const reachOf = (id: string): number =>
    ids.has(id) ? (widthOf(id) - 2 * SIZES.point.margin) / 2 : 0;
  const outgoingEdge = (line: Led) =>
    line.tests
      ? testsEdgeOf(line.from)
      : { middle: middleOf(line.from), reach: reachOf(line.from) };
  for (const line of mine) {
    if ((comingTo.get(line.to) ?? []).length !== 1 || laneOf.has(line.id)) continue;
    const before = held(stopsFor(line).at(-2));
    if (Math.abs(before.x - middleOf(line.to)) <= reachOf(line.to)) lastStop(line).x = before.x;
  }
  for (const line of mine) {
    const among = line.tests ? goingFromTests : goingFrom;
    if ((among.get(line.from) ?? []).length !== 1 || laneOf.has(line.id)) continue;
    const after = held(stopsFor(line)[1]);
    const edge = outgoingEdge(line);
    if (Math.abs(after.x - edge.middle) <= edge.reach) firstStop(line).x = after.x;
  }
  // A LINE IS UPRIGHT OR LEVEL, AND NOTHING BETWEEN. Two stops that
  // stand a pixel apart would make a stretch that leans: the later one
  // takes the earlier one's place, so the line goes straight down.
  for (const line of mine) {
    const stops = stopsFor(line);
    for (let index = 1; index < stops.length; index += 1) {
      const before = held(stops[index - 1]);
      const stop = held(stops[index]);
      if (Math.abs(stop.x - before.x) <= 1) stop.x = before.x;
    }
  }

  const hops: Hop[] = [];
  for (const line of mine) {
    const { stops, rows } = held(stopsOf.get(line.id));
    if (laneOf.has(line.id)) {
      // Two stretches across a room: under what it leaves, out to
      // its lane, and over what it reaches, in from the lane.
      hops.push({
        line: line.id,
        index: 0,
        a: held(stops[0]),
        b: held(stops[1]),
        room: held(rows[0]),
        level: 0,
      });
      hops.push({
        line: line.id,
        index: 1,
        a: held(stops[2]),
        b: held(stops[3]),
        room: held(rows[3]) - 1,
        level: 0,
      });
      continue;
    }
    for (let index = 0; index < stops.length - 1; index += 1) {
      hops.push({
        line: line.id,
        index,
        a: held(stops[index]),
        b: held(stops[index + 1]),
        room: held(rows[index]),
        level: 0,
      });
    }
  }

  // THE LEVELS of each room between two rows. A line that turns in a
  // room has one stretch across it, and two stretches that would lie
  // over each other get a level each. Which of the two lies higher is
  // chosen to spare crossings: a line crosses another where it goes
  // down, or comes down, through the other's stretch.
  const levelsOf: number[] = rowYs.map(() => 0);
  const leftOf = (hop: Hop): number => Math.min(hop.a.x, hop.b.x);
  const rightOf = (hop: Hop): number => Math.max(hop.a.x, hop.b.x);
  const lapping = (p: Hop, q: Hop): boolean =>
    leftOf(p) < rightOf(q) + 12 && leftOf(q) < rightOf(p) + 12;
  const within = (x: number, hop: Hop): boolean => x > leftOf(hop) + 0.5 && x < rightOf(hop) - 0.5;
  // What it costs to lay the stretch of `p` over the stretch of `q`: a
  // crossing where `p` goes down through `q`, one where `q` comes down
  // through `p`, and, heavier than every crossing a room can hold, the
  // two going down side by side closer than lines may run. A stretch
  // crosses each other one twice at the most, so no sum of crossings
  // in a room outweighs one such pair, however many lines turn there.
  const over = (p: Hop, q: Hop): number =>
    (within(p.b.x, q) ? 1 : 0) +
    (within(q.a.x, p) ? 1 : 0) +
    (Math.abs(p.b.x - q.a.x) < SIZES.near ? 2 * hops.length + 1 : 0);
  for (let room = 0; room < rowYs.length - 1; room += 1) {
    const inRoom = hops.filter((hop) => hop.room === room);
    const turning = inRoom.filter((hop) => rightOf(hop) - leftOf(hop) > 1 && !laneOf.has(hop.line));
    // First the stretches that most want to lie over the others. Then
    // each is moved to the place in the order that spares the most,
    // until no move spares anything.
    const wish = new Map(
      turning.map((hop) => [
        hop,
        turning.reduce(
          (sum, other) => (other === hop ? sum : sum + over(other, hop) - over(hop, other)),
          0,
        ),
      ]),
    );
    const order = [...turning].sort(
      (p, q) =>
        (wish.get(q) ?? 0) - (wish.get(p) ?? 0) ||
        leftOf(p) - leftOf(q) ||
        rightOf(p) - rightOf(q) ||
        p.line.localeCompare(q.line),
    );
    for (let changed = true; changed;) {
      changed = false;
      for (let at = 0; at < order.length; at += 1) {
        const hop = held(order[at]);
        let best = at;
        let least = 0;
        // Up the order: the stretch comes to lie over each one it passes.
        let spared = 0;
        for (let to = at - 1; to >= 0; to -= 1) {
          const other = held(order[to]);
          spared += over(hop, other) - over(other, hop);
          if (spared < least) {
            least = spared;
            best = to;
          }
        }
        // Down the order: each one it passes comes to lie over it.
        spared = 0;
        for (let to = at + 1; to < order.length; to += 1) {
          const other = held(order[to]);
          spared += over(other, hop) - over(hop, other);
          if (spared < least) {
            least = spared;
            best = to;
          }
        }
        if (best !== at) {
          order.splice(at, 1);
          order.splice(best, 0, hop);
          changed = true;
        }
      }
    }
    // Each stretch takes, among the levels that are free where it runs,
    // the one that costs least, and the highest of those.
    const laid: Hop[] = [];
    let levels = 0;
    for (const hop of order) {
      const around = laid.filter((other) => lapping(other, hop));
      const lowest = Math.max(-1, ...around.map((other) => other.level)) + 1;
      let best = lowest;
      let least = Infinity;
      for (let level = 0; level <= lowest; level += 1) {
        if (around.some((other) => other.level === level)) continue;
        const cost = around.reduce(
          (sum, other) => sum + (other.level < level ? over(other, hop) : over(hop, other)),
          0,
        );
        if (cost < least) {
          least = cost;
          best = level;
        }
      }
      hop.level = best;
      laid.push(hop);
      levels = Math.max(levels, best + 1);
    }
    // When two lines trade columns, either order of their turns can
    // leave a departure on top of an arrival. Slide the departure
    // along its own edge, keeping both ends clear of every other line.
    for (const hop of laid) {
      if (
        hop.index !== 0 ||
        !laid.some((other) => other.level < hop.level && Math.abs(other.b.x - hop.a.x) < 1)
      )
        continue;
      const edge = outgoingEdge(held(mine.find((line) => line.id === hop.line)));
      const step = Math.sign(hop.b.x - hop.a.x) * SIZES.near;
      for (const x of [hop.a.x + step, hop.a.x - step]) {
        if (Math.abs(x - edge.middle) > edge.reach) continue;
        if (
          inRoom.some(
            (other) =>
              (other !== hop && Math.abs(other.a.x - x) < SIZES.point.least) ||
              Math.abs(other.b.x - x) < SIZES.near,
          )
        )
          continue;
        hop.a.x = x;
        break;
      }
    }
    // THE STRETCHES OF THE LINES THAT ARE LED BACK UP lie where they
    // cross nothing of their room. Under what such a line leaves,
    // its lane goes up from its stretch, so the stretch is the room's
    // first level. Over what it reaches, its lane comes up to its
    // stretch, so the stretch is the room's last.
    const down = inRoom.filter((hop) => laneOf.has(hop.line) && hop.index === 0);
    const up = inRoom.filter((hop) => laneOf.has(hop.line) && hop.index === 1);
    for (const hop of laid) hop.level += down.length;
    down.forEach((hop, index) => {
      hop.level = index;
    });
    up.forEach((hop, index) => {
      hop.level = down.length + levels + index;
    });
    levelsOf[room] = down.length + levels + up.length;
  }
  // What no order of the levels can spare: two lines that change sides
  // in a room cross there once, however they are led.
  let forced = 0;
  for (let first = 0; first < hops.length; first += 1) {
    for (let second = first + 1; second < hops.length; second += 1) {
      const p = held(hops[first]);
      const q = held(hops[second]);
      if (p.room === q.room && (p.a.x - q.a.x) * (p.b.x - q.b.x) < -0.25) forced += 1;
    }
  }
  // A ROOM GROWS where its levels need more than it has: the rows under
  // it move down.
  const shift: number[] = rowYs.map(() => 0);
  for (let room = 0; room < rowYs.length - 1; room += 1) {
    const has = rowY(room + 1) - held(half[room + 1]) - (rowY(room) + held(half[room]));
    const levels = held(levelsOf[room]);
    const needs = levels === 0 ? 0 : 2 * SIZES.level.edge + (levels - 1) * SIZES.level.gap;
    shift[room + 1] = held(shift[room]) + Math.max(0, needs - has);
  }
  const levelY = (hop: Hop): number => {
    const top = rowY(hop.room) + held(shift[hop.room]) + held(half[hop.room]);
    const bottom = rowY(hop.room + 1) + held(shift[hop.room + 1]) - held(half[hop.room + 1]);
    const levels = held(levelsOf[hop.room]);
    if (levels <= 1) return (top + bottom) / 2;
    return (
      top + SIZES.level.edge + (hop.level * (bottom - top - 2 * SIZES.level.edge)) / (levels - 1)
    );
  };
  const moved = (point: Point, row: number): Point => ({
    x: point.x,
    y: point.y + held(shift[row]),
  });
  const lanes = [...laneOf.keys()];
  const routes = mine.map((line): { id: string; corners: Point[] } => {
    const { stops, rows } = held(stopsOf.get(line.id));
    const start = moved(held(stops[0]), held(rows[0]));
    const own = hops.filter((hop) => hop.line === line.id).sort((p, q) => p.index - q.index);
    if (laneOf.has(line.id)) {
      const down = held(own[0]);
      const up = held(own[1]);
      const nth = lanes.indexOf(line.id);
      const end = moved(held(stops[3]), held(rows[3]));
      // Where no room is, under the last row or over the first, the
      // stretch keeps a little way off the blocks.
      const under =
        down.room < rowYs.length - 1
          ? levelY(down)
          : start.y + SIZES.level.edge + nth * SIZES.level.gap;
      const above = up.room >= 0 ? levelY(up) : end.y - SIZES.level.edge - nth * SIZES.level.gap;
      return {
        id: line.id,
        corners: [
          start,
          { x: start.x, y: under },
          { x: down.b.x, y: under },
          { x: up.a.x, y: above },
          { x: end.x, y: above },
          end,
        ],
      };
    }
    const corners: Point[] = [start];
    for (const hop of own) {
      const end = moved(hop.b, held(rows[hop.index + 1]));
      if (Math.abs(hop.a.x - hop.b.x) > 1) {
        corners.push({ x: hop.a.x, y: levelY(hop) }, { x: hop.b.x, y: levelY(hop) });
      }
      corners.push(end);
    }
    // What lies on one straight line is one stretch of it.
    return {
      id: line.id,
      corners: corners.filter((point, index) => {
        const before = corners[index - 1];
        const after = corners[index + 1];
        if (before === undefined || after === undefined) return true;
        return !(
          (Math.abs(before.x - point.x) < 0.5 && Math.abs(point.x - after.x) < 0.5) ||
          (Math.abs(before.y - point.y) < 0.5 && Math.abs(point.y - after.y) < 0.5)
        );
      }),
    };
  });

  const at = all.map((id) => {
    const box = boxOf(id);
    return {
      id,
      x: box.x - box.width / 2,
      y: box.y - box.height / 2 + held(shift[rowOf(box.y)]),
      width: box.width,
      height: box.height,
    };
  });
  // The group is as large as its blocks and its lines: a lane lies
  // outside the blocks.
  const xs = [
    ...at.flatMap((one) => [one.x, one.x + one.width]),
    ...routes.flatMap((route) => route.corners.map((point) => point.x)),
  ];
  const ys = [
    ...at.flatMap((one) => [one.y, one.y + one.height]),
    ...routes.flatMap((route) => route.corners.map((point) => point.y)),
  ];
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const placedBoxes = new Map<string, Box>();
  for (const one of at) {
    const block = ids.get(one.id);
    const own = {
      x: one.x - left + (block === undefined ? 0 : leadOf(block)),
      y: one.y - top,
      width: one.width - (block?.aside ?? 0),
      height: one.height,
    };
    placedBoxes.set(one.id, own);
    if (block?.tests === true) placedBoxes.set(testsId(one.id), testsBoxOf(own));
  }
  return {
    boxes: placedBoxes,
    corners: new Map(
      routes.map((route) => [
        route.id,
        route.corners.map((point) => ({ x: point.x - left, y: point.y - top })),
      ]),
    ),
    width: Math.max(...xs) - left,
    height: Math.max(...ys) - top,
    levels: Math.max(0, ...levelsOf),
    forced,
  };
}

/**
 * Counted over the lines as they are led: the crossings of one line's
 * upright stretch with another's level stretch, the least distance
 * between two stretches of different lines that run side by side, and
 * how many pairs of lines lie on each other anywhere.
 *
 * @param routes - Each line's corners.
 */
export function measureLines(
  routes: readonly (readonly Point[])[],
): Pick<Measures, 'crossings' | 'closest' | 'shared'> {
  interface Stretch {
    line: number;
    upright: boolean;
    at: number;
    from: number;
    to: number;
  }
  const stretches: Stretch[] = [];
  routes.forEach((corners, line) => {
    for (let index = 1; index < corners.length; index += 1) {
      const a = held(corners[index - 1]);
      const b = held(corners[index]);
      if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 0.5) {
        stretches.push({
          line,
          upright: true,
          at: a.x,
          from: Math.min(a.y, b.y),
          to: Math.max(a.y, b.y),
        });
      } else if (Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) > 0.5) {
        stretches.push({
          line,
          upright: false,
          at: a.y,
          from: Math.min(a.x, b.x),
          to: Math.max(a.x, b.x),
        });
      }
    }
  });
  let crossings = 0;
  let closest = Infinity;
  const shared = new Set<string>();
  for (let first = 0; first < stretches.length; first += 1) {
    for (let second = first + 1; second < stretches.length; second += 1) {
      const p = held(stretches[first]);
      const q = held(stretches[second]);
      if (p.line === q.line) continue;
      if (p.upright !== q.upright) {
        const up = p.upright ? p : q;
        const level = p.upright ? q : p;
        if (
          up.at > level.from + 0.5 &&
          up.at < level.to - 0.5 &&
          level.at > up.from + 0.5 &&
          level.at < up.to - 0.5
        ) {
          crossings += 1;
        }
        continue;
      }
      // Two stretches that run side by side for more than a few pixels.
      if (Math.min(p.to, q.to) - Math.max(p.from, q.from) <= 4) continue;
      const apart = Math.abs(p.at - q.at);
      closest = Math.min(closest, apart);
      if (apart < 1)
        shared.add(`${String(Math.min(p.line, q.line))} ${String(Math.max(p.line, q.line))}`);
    }
  }
  return {
    crossings,
    closest: Number.isFinite(closest) ? Math.round(closest * 10) / 10 : 0,
    shared: shared.size,
  };
}
