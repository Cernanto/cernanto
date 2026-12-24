// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { CallsRead } from './calls.js';
import { lineState } from './calls.js';
import { tellsItsCalls } from './live.js';
import type { Live } from './live.js';
import { carriesTests, choiceOf, showsTests, thingOfChoice } from './picture.js';
import type { MapAgent, MapLine, MapThing, Mock, Picture } from './picture.js';
import {
  ASIDE,
  beadBoxOf,
  blockWidth,
  otherBoxOf,
  SIZES,
  TESTS_SIDE,
  testsBoxOf,
  testsId,
  thingLineId,
} from './placing.js';
import type { Box, PlaceInput, Placing, Point } from './placing.js';
import type { Route, RouteLine } from './route.js';
import type { Chosen } from './spotlight.js';

// WHAT THE MAP DRAWS. The picture says what there is, the placing where
// it stands and the calls what ran on it. This lays the three over each
// other into what each block and each line shows: its place, how it
// stands, whether it is lit, and the points where its lines leave. It
// is what the canvas is handed, and holds no drawing of its own.

/** What an agent does, as its block writes it: the marks of a code word left out. */
export function saysOf(agent: Pick<MapAgent, 'says'>): string {
  return agent.says.replace(/`/g, '');
}

/** Whether an agent's tests stand as a block beside it: where its
 * source has a Tests part and it is drawn in full. */
export function testsBlockOf(
  agent: Pick<MapAgent, 'type' | 'standaloneOf' | 'discarded' | 'testsSection'>,
  full: boolean,
): boolean {
  return full && showsTests(agent);
}

/**
 * THE CHOSEN AGENT IS DRAWN IN FULL, WHATEVER THE MAP'S FORM: with its
 * tests beside it, the lines from its tests to the agents they use,
 * and what it and its tests use that is no agent. It is the agent that
 * is chosen, the one whose tests are, and the one that a small thing
 * or a line of its tests that is chosen belongs to. In the compact
 * form this is where an agent's tests and small things are seen and
 * changed: they are laid over the picture, the lines of its tests were
 * led with every other line, and nothing moves for them.
 *
 * @param chosen - What is chosen on the Map.
 * @param picture - The namespace as it is drawn.
 * @returns The agent's id, or nothing where no agent is drawn so.
 */
export function shownInFull(
  chosen: Chosen | undefined,
  picture: Pick<Picture, 'byId' | 'lines'>,
): string | undefined {
  if (chosen === undefined || chosen.kind === 'call') return undefined;
  if (chosen.kind === 'agent' || chosen.kind === 'tests') {
    return picture.byId.has(chosen.id) ? chosen.id : undefined;
  }
  const line = picture.lines.find((one) => one.id === chosen.id);
  if (line !== undefined) return line.kind === 'tests' ? line.from : undefined;
  return thingOfChoice(picture, chosen.id)?.owner;
}

/**
 * How the tests of the package an agent runs stand, as the mark on its
 * block tells it: passed, not verified, or no mark at all. A worker and
 * an interface are published with no tests of their own, a loop
 * agent's tests are not run, a module started by itself is its module's
 * package in another form, and an agent never deployed has no package
 * yet.
 */
export function testsMarkOf(
  agent: Pick<MapAgent, 'type' | 'entry' | 'standaloneOf' | 'unborn'>,
): 'passed' | 'unverified' | 'none' {
  if (agent.unborn || agent.entry === undefined) return 'none';
  if (agent.type === 'worker' || agent.type === 'interface' || agent.type === 'loop') return 'none';
  if (agent.standaloneOf !== undefined) return 'none';
  return agent.entry.verified === undefined ? 'unverified' : 'passed';
}

/**
 * What the placing is made from, for a picture.
 *
 * @param picture - The namespace as it is drawn.
 * @param full - Whether the Map is drawn in full.
 * @param room - The room the Map is shown in.
 */
export function placeInputOf(
  picture: Picture,
  full: boolean,
  room: { width: number; height: number },
): PlaceInput {
  const faces = new Set(
    picture.agents.filter((agent) => agent.type === 'interface').map((agent) => agent.id),
  );
  // A line of an agent's tests leaves the tests, and takes none of its agent's own edge.
  const coming = new Map<string, number>();
  const going = new Map<string, number>();
  for (const line of picture.lines) {
    coming.set(line.to, (coming.get(line.to) ?? 0) + 1);
    if (line.kind !== 'tests') going.set(line.from, (going.get(line.from) ?? 0) + 1);
  }
  return {
    blocks: [
      ...picture.agents.map((agent) => {
        const things = full ? agent.things.map((thing) => thing.id) : [];
        const tests = testsBlockOf(agent, full);
        return {
          id: agent.id,
          width: blockWidth(
            full ? SIZES.block.wide : SIZES.block.width,
            coming.get(agent.id) ?? 0,
            (going.get(agent.id) ?? 0) + things.length,
          ),
          height: full && saysOf(agent) !== '' ? SIZES.block.tall : SIZES.block.height,
          things,
          tests,
          testsThings: tests ? agent.testsThings.map((thing) => thing.id) : [],
          aside: tests ? ASIDE : 0,
        };
      }),
      ...picture.absent.map((absent) => ({
        id: absent.id,
        width: blockWidth(SIZES.absent.width, coming.get(absent.id) ?? 0, 0),
        height: SIZES.absent.height,
        things: [],
        tests: false,
        testsThings: [],
        aside: 0,
      })),
    ],
    lines: picture.lines.map((line) => ({
      id: line.id,
      from: line.from,
      to: line.to,
      kind: line.kind,
      // The line to an interface, and from one to what implements it,
      // is the line that is long where a line has to be.
      hub: line.kind === 'serves' || faces.has(line.to),
    })),
    full,
    room,
  };
}

/** How a line stands: by its calls, or by a draft. */
export type DrawnState = 'quiet' | 'lately' | 'now' | 'failed' | 'draft' | 'gone';

/** The tone a line and its point are drawn in. */
export type Tone = 'quiet' | 'muted' | 'accent' | 'red' | 'ink';

/** Where one line leaves a block, or an agent's tests. */
export interface DrawnOut {
  line: string;
  /** How far from the middle of the lower edge. */
  dx: number;
  /** A diamond, where an interface's line to an implementor leaves; else a ring. */
  serves: boolean;
  /** The default's diamond is filled. */
  filled: boolean;
  tone: Tone;
  faded: boolean;
}

/** An agent's block. */
export interface DrawnBlock {
  id: string;
  box: Box;
  /** The name it goes by on the Map: the end of its id that no other id ends with. */
  name: string;
  agent: MapAgent;
  chosen: boolean;
  faded: boolean;
  /** Whether a stream tells that it holds a call now: only then its edge breathes. */
  live: boolean;
  /** How many calls a stream tells it holds now; none where no stream tells of it. */
  holding: number;
  /** Whether the stream knows its calls one by one: its traces are kept
   * and its own calls were read after the stream opened. Its count is
   * then the stream's, and no longer what the listing told. */
  known: boolean;
  /** Whether it says what its agent does. */
  tall: boolean;
  /** Whether calls reach it from outside the namespace. */
  outside: boolean;
  /** How the tests of its package stand, where its source has a Tests
   * part: the mark its block carries where they are no block beside it. */
  tests: 'passed' | 'unverified' | 'none';
  /** Whether its tests stand as a block beside it. */
  testsBlock: boolean;
  /** Whether it carries tests and its source says nothing of them: its
   * block offers to write some. */
  addsTests: boolean;
  compiling: boolean;
  outs: DrawnOut[];
}

/** The small block of a thing that is no agent of the picture's own. */
export interface DrawnThing {
  id: string;
  box: Box;
  thing: MapThing;
  /** The default implementor outside the selected prefixes. */
  serving: boolean;
  chosen: boolean;
  faded: boolean;
  /** Where it stands in its agent's own row, beside its agent's block: the
   * short line that joins it to what stands before it, towards the
   * block, by the side it runs to and its length. A thing that hangs
   * under its agent has a line of the picture, and none of these. */
  joined: { to: 'left' | 'right'; length: number } | undefined;
  /** Whether it is laid over the picture: a thing of the chosen agent, in the compact form. */
  over: boolean;
}

/** An agent's tests, as a block beside it. */
export interface DrawnTests {
  id: string;
  box: Box;
  agent: MapAgent;
  passed: boolean;
  chosen: boolean;
  faded: boolean;
  /** Whether it is laid over the picture: the chosen agent's, in the
   * compact form, and tests that are chosen to be written. */
  over: boolean;
  /** Where its lines leave its lower edge: to the agents the tests use, and to what hangs under it. */
  outs: DrawnOut[];
}

/** An agent a source names that the namespace does not hold. */
export interface DrawnAbsent {
  id: string;
  box: Box;
  /** Whether a draft of this browser stands under the id, not deployed yet. */
  faded: boolean;
}

/** A line as it is drawn. */
export interface DrawnLine {
  id: string;
  /** What it leaves: an agent's block, or for a line of an agent's tests the block of those tests. */
  from: string;
  to: string;
  /** `tests`: a use of an agent's tests; `thing`: the line to a small
   * thing; `tie`: the short line that joins an agent's tests to it. */
  kind: 'uses' | 'serves' | 'tests' | 'thing' | 'tie';
  /** The original connection, including one now drawn to a filtered agent's circle. */
  line: MapLine | undefined;
  /** Whether the tests of the agent that uses replace the agent used with a mock. */
  mock: Mock | undefined;
  corners: Point[];
  state: DrawnState;
  /** The line to the interface's default. */
  serving: boolean;
  /** Whether a stream tells that a call runs on it now: only then its dots move. */
  live: boolean;
  chosen: boolean;
  faded: boolean;
  /** Whether it is led back up around its loop. */
  back: boolean;
  /** What the chosen call did on it. */
  route: RouteLine | undefined;
  /** Which lines it is drawn over: the quiet ones lowest, the chosen one highest. */
  level: number;
}

/** Everything the canvas draws. */
export interface Drawn {
  blocks: DrawnBlock[];
  things: DrawnThing[];
  tests: DrawnTests[];
  absent: DrawnAbsent[];
  /** The lines, in the order of their ids: an order that no choice and
   * no reading changes. Which is drawn over which is each line's level. */
  lines: DrawnLine[];
  /** Each line's corners, for whoever asks what a point of the picture
   * belongs to, and where a line that carries a mark carries it. */
  routes: Map<string, Point[]>;
}

/** What the drawing is made from. */
export interface DrawInput {
  picture: Picture;
  placing: Placing;
  names: ReadonlyMap<string, string>;
  full: boolean;
  /** What the reading's calls say of the lines; nothing while activity is not painted. */
  calls: CallsRead | undefined;
  sampledAt: string | undefined;
  /** Each interface's default, by the interface's id; nothing where its setting names none. */
  defaults: ReadonlyMap<string, string | undefined>;
  chosen: Chosen | undefined;
  /** What stays lit; nothing where everything does. */
  lit: ReadonlySet<string> | undefined;
  /** The route of the chosen call. */
  route: Route | undefined;
  /** What the streams of the agents that are followed tell runs now;
   * nothing while nothing is followed or activity is not painted. */
  live: Live | undefined;
  /** The agents a deploy compiles now. */
  compiling: ReadonlySet<string>;
}

function toneOf(line: DrawnLine): Tone {
  if (line.route !== undefined) return line.route.failed ? 'red' : 'ink';
  if (line.chosen) return 'ink';
  if (line.state === 'now' || line.state === 'draft') return 'accent';
  if (line.state === 'failed') return 'red';
  return 'muted';
}

/**
 * What the Map draws.
 *
 * @returns The blocks, the lines and their points, each with how it stands.
 */
export function drawMap(input: DrawInput): Drawn {
  const { picture, placing, names, full, calls, chosen, lit, route, live } = input;
  const fadedOf = (id: string): boolean => lit !== undefined && !lit.has(id);
  const boxOf = (id: string): Box | undefined => placing.boxes.get(id);
  const reached = new Set(picture.lines.map((line) => line.to));
  const inFull = shownInFull(chosen, picture);
  const picked = (thing: MapThing): boolean =>
    chosen?.kind === 'line' && chosen.id === choiceOf(thing);
  const isDefault = (line: MapLine | undefined): boolean =>
    line?.kind === 'serves' && input.defaults.get(line.from) === line.to;
  // A small thing in its agent's row is joined to what stands before
  // it by a short line of its own: from the edge of its circle, over
  // the gap, to the edge of the circle before it, of the tests or of
  // its agent's block.
  const { width: pitch, circle, gap } = SIZES.bead;
  const between = pitch - circle;
  const afterTests = { to: TESTS_SIDE === 'right' ? 'left' : 'right' } as const;
  const atOtherSide = { to: TESTS_SIDE === 'right' ? 'right' : 'left' } as const;
  /** The line to a small thing that hangs under its agent, or under its agent's tests. */
  const hangs = (thing: MapThing, from: string, chosenHere: boolean, faded: boolean): void => {
    const corners = placing.corners.get(thingLineId(thing.id));
    if (corners === undefined || corners.length < 2) return;
    // THE LINE TO A SMALL THING STANDS FOR A CONNECTION, AND IS PAINTED
    // AS THAT CONNECTION IS. The circle of an agent outside the ticked
    // prefixes stands for a line of the namespace, under that line's
    // own id: a call that runs on it moves this line, and what the
    // reading held of it stands on this line, as on the whole Map.
    const stood = choiceOf(thing);
    const moving = !thing.fresh && live?.lines.has(stood) === true;
    lines.push({
      id: thingLineId(thing.id),
      from,
      to: thing.id,
      kind: 'thing',
      line: thing.connection,
      mock: undefined,
      corners,
      state: thing.fresh
        ? 'draft'
        : moving
          ? 'now'
          : lineState(calls?.lines.get(stood), input.sampledAt),
      serving: isDefault(thing.connection),
      live: moving,
      chosen: chosenHere,
      faded,
      back: false,
      route: route?.lines.get(thingLineId(thing.id)),
      level: 0,
    });
  };

  const lines: DrawnLine[] = [];
  for (const line of picture.lines) {
    const corners = placing.corners.get(line.id);
    if (corners === undefined || corners.length < 2) continue;
    // A LINE OF AN AGENT'S TESTS is drawn where the tests are: always
    // in full, and in the compact form for the agent drawn in full.
    const ofTests = line.kind === 'tests';
    if (ofTests) {
      const user = picture.byId.get(line.from);
      if (user === undefined || !carriesTests(user)) continue;
      if (!full && inFull !== line.from) continue;
    }
    const facts = calls?.lines.get(line.id);
    // WHAT MOVES IS WHAT A STREAM TOLD: a line moves while a stream of
    // an agent that is followed tells that a call runs on it, and is
    // at work then whatever the reading held of it.
    const moving = line.standing === 'plane' && live?.lines.has(line.id) === true;
    const state: DrawnState =
      line.standing === 'draft'
        ? 'draft'
        : line.standing === 'gone' || line.standing === 'discarded'
          ? 'gone'
          : moving
            ? 'now'
            : lineState(facts, input.sampledAt);
    lines.push({
      id: line.id,
      from: ofTests ? testsId(line.from) : line.from,
      to: line.to,
      kind: line.kind,
      line,
      mock: line.mock,
      corners,
      state,
      serving: isDefault(line),
      live: moving,
      chosen: chosen?.kind === 'line' && chosen.id === line.id,
      faded: fadedOf(line.id),
      back: placing.back.has(line.id),
      route: route?.lines.get(line.id),
      level: 0,
    });
  }

  const blocks: DrawnBlock[] = [];
  const things: DrawnThing[] = [];
  const tests: DrawnTests[] = [];
  for (const agent of picture.agents) {
    const box = boxOf(agent.id);
    if (box === undefined) continue;
    // In full, the tests stand where the placing kept their room; the
    // chosen agent of the compact form has its own laid over the picture.
    // TESTS THAT NOBODY WROTE YET ARE DRAWN ONLY WHILE THEY ARE CHOSEN:
    // the reader asked to write some, and their block is laid over the
    // picture beside its agent, so nothing moves for a press.
    const over = !full && inFull === agent.id;
    const written = showsTests(agent);
    const asked =
      !written && chosen?.kind === 'tests' && chosen.id === agent.id && carriesTests(agent);
    const testsBox =
      full && written
        ? boxOf(testsId(agent.id))
        : (over && written) || asked
          ? testsBoxOf(box)
          : undefined;
    const hasTestsBlock = testsBox !== undefined;
    blocks.push({
      id: agent.id,
      box,
      name: names.get(agent.id) ?? agent.id,
      agent,
      chosen: chosen?.kind === 'agent' && chosen.id === agent.id,
      faded: fadedOf(agent.id),
      live: (live?.held.get(agent.id) ?? 0) > 0,
      holding: live?.held.get(agent.id) ?? 0,
      known: live?.whole.has(agent.id) === true && tellsItsCalls(agent.ls?.traces),
      tall: box.height > SIZES.block.height,
      outside:
        agent.type !== 'interface' &&
        (calls?.fromOutside.has(agent.id) === true ||
          (calls === undefined && (agent.ls?.incomingTotal ?? 0) > 0 && !reached.has(agent.id))),
      tests: written ? testsMarkOf(agent) : 'none',
      testsBlock: hasTestsBlock,
      addsTests: carriesTests(agent) && !written,
      compiling: input.compiling.has(agent.id),
      outs: [],
    });
    if (testsBox !== undefined) {
      const id = testsId(agent.id);
      const faded = fadedOf(id) && fadedOf(agent.id);
      const middle = testsBox.y + testsBox.height / 2;
      tests.push({
        id,
        box: testsBox,
        agent,
        passed: agent.entry?.verified !== undefined,
        chosen: chosen?.kind === 'tests' && chosen.id === agent.id,
        faded,
        over: over || asked,
        outs: [],
      });
      lines.push({
        id: `${id} line`,
        from: id,
        to: agent.id,
        kind: 'tie',
        line: undefined,
        mock: undefined,
        corners:
          TESTS_SIDE === 'right'
            ? [
                { x: testsBox.x, y: middle },
                { x: box.x + box.width, y: middle },
              ]
            : [
                { x: testsBox.x + testsBox.width, y: middle },
                { x: box.x, y: middle },
              ],
        state: 'quiet',
        serving: false,
        live: false,
        chosen: false,
        faded,
        back: false,
        route: undefined,
        level: 0,
      });
      // WHAT THE TESTS USE THAT IS NO AGENT hangs under them in full, as
      // what the agent uses hangs under the agent. In the compact form
      // the chosen agent's stands after its tests, in its own row.
      agent.testsThings.forEach((thing, nth) => {
        const chosenHere = picked(thing);
        const dim = !chosenHere && (fadedOf(thing.id) || fadedOf(agent.id));
        if (over) {
          things.push({
            id: thing.id,
            box: beadBoxOf(box, nth),
            thing,
            serving: false,
            chosen: chosenHere,
            faded: dim,
            joined: { ...afterTests, length: nth === 0 ? gap + between / 2 : between },
            over,
          });
          return;
        }
        const thingBox = boxOf(thing.id);
        if (thingBox === undefined) return;
        things.push({
          id: thing.id,
          box: thingBox,
          thing,
          serving: false,
          chosen: chosenHere,
          faded: dim,
          joined: undefined,
          over: false,
        });
        hangs(thing, id, chosenHere, dim);
      });
    }
    // WHAT THE AGENT USES THAT IS NO AGENT hangs under it in full. In
    // the compact form the chosen agent's stands in its row, at the
    // side its tests do not stand at.
    (full || over ? agent.things : []).forEach((thing, nth) => {
      const chosenHere = picked(thing);
      const faded = !chosenHere && (fadedOf(thing.id) || fadedOf(agent.id));
      if (over) {
        things.push({
          id: thing.id,
          box: otherBoxOf(box, nth),
          thing,
          serving: isDefault(thing.connection),
          chosen: chosenHere,
          faded,
          joined: { ...atOtherSide, length: nth === 0 ? gap + between / 2 : between },
          over,
        });
        return;
      }
      const thingBox = boxOf(thing.id);
      if (thingBox === undefined) return;
      things.push({
        id: thing.id,
        box: thingBox,
        thing,
        serving: isDefault(thing.connection),
        chosen: chosenHere,
        faded,
        joined: undefined,
        over: false,
      });
      hangs(thing, agent.id, chosenHere, faded);
    });
  }
  const absent: DrawnAbsent[] = [];
  for (const one of picture.absent) {
    const box = boxOf(one.id);
    if (box !== undefined) absent.push({ id: one.id, box, faded: fadedOf(one.id) });
  }

  // Every line is drawn under the blocks. Among themselves the quiet
  // ones are the lowest and the chosen one the highest, which is told
  // by a level: THE LINES STAND IN ONE ORDER, the order of their ids,
  // whatever is chosen and whatever a reading brought. A page moves an
  // element whose place in an order changed, and a press that is down
  // on a line while its element is moved chooses nothing.
  for (const line of lines) {
    line.level =
      line.chosen || line.route !== undefined
        ? 4
        : line.state === 'now'
          ? 3
          : lit?.has(line.id) === true
            ? 2
            : line.state === 'quiet'
              ? 0
              : 1;
  }
  lines.sort((a, b) => a.id.localeCompare(b.id));
  const routes = new Map(
    lines.filter((line) => line.kind !== 'tie').map((line) => [line.id, line.corners]),
  );
  // Where each line leaves its block, or an agent's tests: what it
  // leaves draws the point, over the line's first pixels.
  const outsOf = (id: string, box: Box): DrawnOut[] => {
    const middle = box.x + box.width / 2;
    return lines
      .filter((line) => line.from === id && line.kind !== 'tie')
      .map((line) => ({
        line: line.id,
        dx: (line.corners[0]?.x ?? middle) - middle,
        serves: line.line?.kind === 'serves',
        filled: line.serving,
        tone: toneOf(line),
        faded: line.faded,
      }))
      .sort((a, b) => a.dx - b.dx);
  };
  for (const block of blocks) block.outs = outsOf(block.id, block.box);
  for (const one of tests) one.outs = outsOf(one.id, one.box);
  return { blocks, things, tests, absent, lines, routes };
}

/**
 * Where an arrow key leads from the chosen block: Down to the first
 * agent it uses, the one on the leftmost point of its lower edge, and
 * from an interface to the first that implements it; Up to the first
 * that uses it; Left and Right to the next block of its row.
 *
 * @param from - The chosen agent.
 * @param key - The arrow that was pressed.
 * @param drawn - What the Map draws.
 * @returns The agent the arrow leads to, or nothing where it leads nowhere.
 */
export function walk(
  from: string,
  key: 'ArrowDown' | 'ArrowUp' | 'ArrowLeft' | 'ArrowRight',
  drawn: Pick<Drawn, 'blocks' | 'lines'>,
): string | undefined {
  const agents = new Set(drawn.blocks.map((block) => block.id));
  const between = drawn.lines.filter(
    (line) => (line.kind === 'uses' || line.kind === 'serves') && line.corners.length > 1,
  );
  if (key === 'ArrowDown') {
    return between
      .filter((line) => line.from === from && agents.has(line.to))
      .sort(
        (a, b) => (a.corners[0]?.x ?? 0) - (b.corners[0]?.x ?? 0) || a.id.localeCompare(b.id),
      )[0]?.to;
  }
  if (key === 'ArrowUp') {
    return between
      .filter((line) => line.to === from && agents.has(line.from))
      .sort(
        (a, b) =>
          (a.corners.at(-1)?.x ?? 0) - (b.corners.at(-1)?.x ?? 0) || a.id.localeCompare(b.id),
      )[0]?.from;
  }
  const here = drawn.blocks.find((block) => block.id === from);
  if (here === undefined) return undefined;
  const row = drawn.blocks
    .filter((block) => block.id !== from && Math.abs(block.box.y - here.box.y) < 4)
    .sort((a, b) => a.box.x - b.box.x);
  return key === 'ArrowRight'
    ? row.find((block) => block.box.x > here.box.x)?.id
    : row.findLast((block) => block.box.x < here.box.x)?.id;
}

/** The blocks in the order Tab goes through them: row by row, each from its left. */
export function tabOrder(blocks: readonly Pick<DrawnBlock, 'id' | 'box'>[]): string[] {
  return [...blocks]
    .sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x || a.id.localeCompare(b.id))
    .map((block) => block.id);
}
