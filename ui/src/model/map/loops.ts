// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// TWO GRAPHS OVER THE SAME SOURCES. A compile reads what an agent
// depends on: the agents it uses, the interfaces it implements and the
// agents its tests use, and it refuses a set of sources in which that
// leads back to where it began. The Map draws another graph of the same
// sources: a use points down, and an interface stands OVER the agents
// that implement it, against the way that dependency points. So the
// picture may hold a loop where the compile reads none (an agent that
// implements an interface and uses something that leads back to it).
// What an agent's tests use is a line of the picture too, so a circle
// that only tests close is seen on it. Whether something may be
// deployed is asked of the first graph, and how it is drawn of the
// second.

/** A line of the picture, as far as its loops are read. */
export interface DrawnLine {
  id: string;
  from: string;
  to: string;
  /** `tests`: a use of the tests of `from`, which points down as a use does. */
  kind: 'uses' | 'serves' | 'tests';
}

/**
 * The circle one more dependency would close in what a compile reads.
 *
 * @param from - The agent that would depend: the one that would use, or implement.
 * @param to - The agent it would depend on.
 * @param needs - What a compile reads an agent as depending on, as its source stands now.
 * @returns The agents of the circle in the order they depend, from `from` round to `from` again; nothing where the dependency closes none.
 * @example circleOf('a', 'b', (id) => (id === 'b' ? ['a'] : [])); // ['a', 'b', 'a']
 */
export function circleOf(
  from: string,
  to: string,
  needs: (agentId: string) => readonly string[],
): string[] | undefined {
  if (from === to) return [from, from];
  const seen = new Set<string>();
  const reach = (at: string): string[] | undefined => {
    if (at === from) return [at];
    if (seen.has(at)) return undefined;
    seen.add(at);
    for (const next of [...needs(at)].sort()) {
      const way = reach(next);
      if (way !== undefined) return [at, ...way];
    }
    return undefined;
  };
  const way = reach(to);
  return way === undefined ? undefined : [from, ...way];
}

/**
 * The circle an agent stands on, in what a compile reads: from it round
 * to itself. An agent that only leads to a circle stands on none.
 *
 * @param id - The agent.
 * @param needs - What a compile reads an agent as depending on.
 * @returns The agents of the circle in the order they depend, the agent first and again at its end; nothing where it stands on none.
 * @example circleThrough('a', (id) => (id === 'a' ? ['b'] : id === 'b' ? ['a'] : [])); // ['a', 'b', 'a']
 */
export function circleThrough(
  id: string,
  needs: (agentId: string) => readonly string[],
): string[] | undefined {
  const seen = new Set<string>();
  const reach = (at: string): string[] | undefined => {
    for (const next of [...needs(at)].sort()) {
      if (next === id) return [at, id];
      if (seen.has(next)) continue;
      seen.add(next);
      const way = reach(next);
      if (way !== undefined) return [at, ...way];
    }
    return undefined;
  };
  return reach(id);
}

/**
 * A circle in the words a reader is told it by, in the form a compile
 * gives one: its agents joined by arrows.
 *
 * @param circle - The agents of the circle, the first again at its end.
 * @param name - The name an agent goes by where the words are shown.
 */
export function circleWords(circle: readonly string[], name: (agentId: string) => string): string {
  return `This would close a circle, and the compile refuses one: ${circle.map(name).join(' -> ')}.`;
}

/**
 * THE LINES THAT ARE LED BACK UP. Every line of the Map points down:
 * a use to what is used, an interface to what implements it. Where
 * the lines of the picture close a loop, one line of the loop cannot,
 * and it is led back up around the loop. It is the use that leaves an
 * agent which implements: so an interface still stands over its
 * implementors, and an agent that many use still stands under them. A
 * loop of uses alone is one no compile takes; a draft may still hold
 * it, and the use that closes it is led back the same way, so the
 * picture never breaks.
 *
 * @param lines - The lines of the picture.
 * @returns The ids of the lines led back up: taken out, the rest closes no loop.
 */
export function returnLines(lines: readonly DrawnLine[]): Set<string> {
  const back = new Set<string>();
  const ordered = [...lines].sort((a, b) => a.id.localeCompare(b.id));
  for (;;) {
    const out = new Map<string, DrawnLine[]>();
    for (const line of ordered) {
      if (back.has(line.id)) continue;
      const held = out.get(line.from);
      if (held === undefined) out.set(line.from, [line]);
      else held.push(line);
    }
    const loop = loopIn([...out.keys()].sort(), out);
    if (loop === undefined) return back;
    const leaving = loop.filter(
      (line, at) =>
        line.kind === 'uses' && loop[(at - 1 + loop.length) % loop.length]?.kind === 'serves',
    );
    const uses = loop.filter((line) => line.kind === 'uses');
    // A loop that a use of some tests closes is opened at that use: the
    // agents' own lines go on pointing down.
    const ofTests = loop.filter((line) => line.kind === 'tests');
    const among =
      ofTests.length > 0 ? ofTests : leaving.length > 0 ? leaving : uses.length > 0 ? uses : loop;
    const [led] = [...among].sort((a, b) => a.id.localeCompare(b.id));
    if (led === undefined) return back;
    back.add(led.id);
  }
}

/** The first loop the lines close, as the lines of it in their order. */
function loopIn(
  starts: readonly string[],
  out: ReadonlyMap<string, readonly DrawnLine[]>,
): DrawnLine[] | undefined {
  const done = new Set<string>();
  const open = new Set<string>();
  const path: DrawnLine[] = [];
  const walk = (at: string): DrawnLine[] | undefined => {
    open.add(at);
    for (const line of out.get(at) ?? []) {
      if (open.has(line.to)) {
        const from = path.findIndex((one) => one.from === line.to);
        return from < 0 ? [line] : [...path.slice(from), line];
      }
      if (done.has(line.to)) continue;
      path.push(line);
      const loop = walk(line.to);
      if (loop !== undefined) return loop;
      path.pop();
    }
    open.delete(at);
    done.add(at);
    return undefined;
  };
  for (const start of starts) {
    if (done.has(start)) continue;
    const loop = walk(start);
    if (loop !== undefined) return loop;
  }
  return undefined;
}
