// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { LineFacts } from './calls.js';
import { testsId, thingLineId, thingOfChoice } from './picture.js';
import type { Picture } from './picture.js';

// THE SPOTLIGHT. What is chosen stays lit together with what it
// touches, and everything else is drawn at a quarter of its strength:
// the picture stays whole, so a reader sees where the chosen thing
// stands and who uses it. A filter is a spotlight on the agents it
// counts.

/** What a reader chose on the Map. */
export type Chosen =
  | { kind: 'agent'; id: string }
  /** A connection: a line between two agents, by its id. */
  | { kind: 'line'; id: string }
  /** An agent's tests. */
  | { kind: 'tests'; id: string }
  | { kind: 'call'; id: string };

/** The filters of the Map, which are the list's own. */
export const MAP_FILTERS = ['active', 'failed', 'waiting', 'drafts'] as const;
export type MapFilter = (typeof MAP_FILTERS)[number];

/**
 * What stays lit for what is chosen: the ids of the agents, the lines,
 * the things and the tests that keep their strength.
 *
 * @param chosen - An agent, a connection or an agent's tests.
 * @param picture - The namespace as it is drawn.
 * @param facts - What the sample holds of each line: a connection to an interface lights whoever answered it.
 */
export function litBy(
  chosen: Exclude<Chosen, { kind: 'call' }>,
  picture: Picture,
  facts: ReadonlyMap<string, LineFacts>,
): Set<string> {
  const lit = new Set<string>();
  /** An agent's tests with what they reach: what hangs under them, and the agents their lines lead to. */
  const tests = (agentId: string): void => {
    lit.add(testsId(agentId));
    for (const thing of picture.byId.get(agentId)?.testsThings ?? []) {
      lit.add(thing.id).add(thingLineId(thing.id));
    }
    for (const line of picture.lines) {
      if (line.kind === 'tests' && line.from === agentId) lit.add(line.id).add(line.to);
    }
  };
  if (chosen.kind === 'tests') {
    lit.add(chosen.id);
    tests(chosen.id);
    return lit;
  }
  if (chosen.kind === 'line') {
    const line = picture.lines.find((one) => one.id === chosen.id);
    if (line === undefined) {
      // A small thing of an agent: the agent, the thing and the line
      // between the two, and the tests where it is theirs.
      const thing = thingOfChoice(picture, chosen.id);
      if (thing === undefined) return lit;
      lit.add(thing.owner).add(thing.id).add(thingLineId(thing.id));
      if (thing.part === 'tests') lit.add(testsId(thing.owner));
      return lit;
    }
    lit.add(line.id).add(line.from).add(line.to);
    // A line of an agent's tests leaves those tests.
    if (line.kind === 'tests') lit.add(testsId(line.from));
    // Where the agent used is an interface: every agent that answered
    // a call of this connection, with its line from the interface.
    for (const answerer of facts.get(line.id)?.answerers.keys() ?? []) {
      const onward = picture.lines.find((one) => one.from === line.to && one.to === answerer);
      if (onward !== undefined) lit.add(onward.id).add(answerer);
    }
    return lit;
  }
  // An agent: its lines and the agents at their other ends, the tests
  // that use it among them, what hangs on it, and its own tests with
  // what they reach.
  lit.add(chosen.id);
  for (const line of picture.lines) {
    if (line.from !== chosen.id && line.to !== chosen.id) continue;
    lit.add(line.id).add(line.from).add(line.to);
    if (line.kind === 'tests') lit.add(testsId(line.from));
  }
  for (const thing of picture.byId.get(chosen.id)?.things ?? []) {
    lit.add(thing.id).add(thingLineId(thing.id));
  }
  tests(chosen.id);
  return lit;
}

/** The kinds of agent in the order a namespace is told in, each with the word for several of it. */
const KIND_WORDS: readonly [string, string, string][] = [
  ['service', 'service', 'services'],
  ['task', 'task', 'tasks'],
  ['loop', 'loop', 'loops'],
  ['job', 'job', 'jobs'],
  ['worker', 'worker', 'workers'],
  ['module', 'module', 'modules'],
  ['interface', 'interface', 'interfaces'],
];

/** A namespace in a few figures. */
export interface Figures {
  /** Its agents, the drafts never deployed among them; a discarded one is none. */
  agents: number;
  /** The lines between them that stand, on the plane or added by a
   * draft: what an agent uses and what implements an interface. What
   * an agent's tests use is the tests' own, and is not counted. */
  connections: number;
  /** The agents changed here and not deployed. */
  drafts: number;
  /** How many agents of each kind it holds, in the kinds' own order, each with its word. */
  kinds: [string, number][];
}

/**
 * A namespace in a few figures, as its panel tells it.
 *
 * @param picture - The namespace as it is drawn.
 */
export function figuresOf(picture: Pick<Picture, 'agents' | 'lines'>): Figures {
  const agents = picture.agents.filter((agent) => !agent.discarded);
  const kinds: [string, number][] = [];
  for (const [kind, one, several] of KIND_WORDS) {
    const count = agents.filter((agent) => agent.type === kind).length;
    if (count > 0) kinds.push([count === 1 ? one : several, count]);
  }
  return {
    agents: agents.length,
    connections: picture.lines.filter(
      (line) => line.kind !== 'tests' && (line.standing === 'plane' || line.standing === 'draft'),
    ).length,
    drafts: agents.filter((agent) => agent.draft).length,
    kinds,
  };
}
