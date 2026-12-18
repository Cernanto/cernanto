// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { thingId } from './picture.js';
import type { MapAgent, MapLine, MapThing, Picture } from './picture.js';

// THE MAP NARROWED TO SOME PREFIXES. A namespace of many agents is one
// picture too large to read, and an id is a path: the agents of one
// part of a system begin alike. The reader ticks the prefixes they
// work on, and the Map draws the agents under them alone, as it draws
// any namespace. AN AGENT OUTSIDE THE TICKED PREFIXES THAT ONE OF THEM
// USES IS DRAWN AS A PLATFORM AGENT IS: a circle under the agent that
// uses it, one for each use, with nothing of its own under it. With
// nothing ticked the Map is the whole namespace.

/** One line of the list of prefixes. */
export interface PrefixRow {
  /** The prefix, whole: the leading parts of an id, joined by `/`. */
  prefix: string;
  /** Its own last part, which is what the list says. */
  name: string;
  /** How many agents stand under it, the agent of that very id among them. */
  count: number;
  /** How deep it stands in the list, from zero. */
  depth: number;
}

/** The parts of an id. */
function partsOf(id: string): string[] {
  return id.split('/');
}

/**
 * Whether an id stands under one of some prefixes: it is the prefix
 * itself, or begins with it and a `/`. A PREFIX IS WHOLE PARTS OF AN
 * ID, never letters: `git` holds `git` and `git/plane`, and not
 * `github`.
 *
 * @example covers(['git'], 'git/provider/ssh'); // true
 * @example covers(['git'], 'github'); // false
 */
export function covers(prefixes: readonly string[], id: string): boolean {
  return prefixes.some((prefix) => id === prefix || id.startsWith(`${prefix}/`));
}

/**
 * The list of prefixes a namespace's agents can be narrowed by, as a
 * small tree laid out line by line.
 *
 * THE PARTS THAT EVERY ID BEGINS WITH ARE LEFT OUT, since a prefix
 * that holds everything narrows nothing: the platform's own namespace
 * begins at `compile`, `controller` and `git`, and not at `cernanto`.
 * Under them A PREFIX IS A LINE WHERE TWO AGENTS OR MORE STAND UNDER
 * IT, at every depth, and at the first depth an agent that stands
 * alone is a line too, so every agent of the namespace stands under a
 * line. Lines of one depth go by how many agents they hold, the most
 * first, then by name, each with its own lines under it.
 *
 * @param ids - The ids of the namespace's agents.
 */
export function prefixRows(ids: readonly string[]): PrefixRow[] {
  const all = [...new Set(ids)].map(partsOf);
  if (all.length === 0) return [];
  // What every id begins with, never the whole of an id.
  let shared = 0;
  for (;;) {
    const part = all[0]?.[shared];
    if (part === undefined) break;
    if (!all.every((parts) => parts.length > shared + 1 && parts[shared] === part)) break;
    shared += 1;
  }
  const rows: PrefixRow[] = [];
  const lay = (under: string[][], depth: number): void => {
    const groups = new Map<string, string[][]>();
    for (const parts of under) {
      const part = parts[shared + depth];
      if (part === undefined) continue;
      const held = groups.get(part);
      if (held === undefined) groups.set(part, [parts]);
      else held.push(parts);
    }
    const lines = [...groups].filter(([, held]) => held.length > 1 || depth === 0);
    lines.sort(([a, heldA], [b, heldB]) => heldB.length - heldA.length || a.localeCompare(b));
    for (const [part, held] of lines) {
      const first = held[0] ?? [];
      rows.push({
        prefix: first.slice(0, shared + depth + 1).join('/'),
        name: part,
        count: held.length,
        depth,
      });
      if (held.length > 1) lay(held, depth + 1);
    }
  };
  lay(all, 0);
  return rows;
}

/**
 * Whether the list is worth showing: there is something to choose
 * between, and a choice would narrow the Map. A namespace whose agents
 * all stand alone, or all under one prefix, has no such list.
 */
export function narrows(rows: readonly PrefixRow[]): boolean {
  return rows.length > 1 && rows.some((row) => row.count > 1);
}

/**
 * Whether the list is shown. Where there is something to choose
 * between; and WHILE A PREFIX IS TICKED, WHATEVER THE NAMESPACE HAS
 * BECOME: a tick narrows the Map for as long as it stands, and the list
 * is the one place where it is taken off. A namespace that lost an
 * agent may be left with nothing to choose between and a tick that
 * still hides half of it.
 *
 * @param rows - The namespace's list of prefixes.
 * @param ticked - The prefixes that are ticked.
 */
export function offersPrefixes(rows: readonly PrefixRow[], ticked: readonly string[]): boolean {
  return narrows(rows) || ticked.length > 0;
}

/** How an address writes several prefixes: an id holds no comma. */
const BETWEEN = ',';

/**
 * The prefixes a text names, as an address or the browser kept them:
 * those the namespace still has a line for, each once, in the order of
 * the list. A prefix that left with its agents is dropped.
 *
 * @param said - The prefixes as written, joined by commas, or as a list.
 * @param rows - The namespace's list of prefixes.
 */
export function prefixesOf(
  said: string | readonly string[] | undefined | null,
  rows: readonly PrefixRow[],
): string[] {
  if (said === undefined || said === null) return [];
  const named = new Set(typeof said === 'string' ? said.split(BETWEEN) : said);
  return rows.filter((row) => named.has(row.prefix)).map((row) => row.prefix);
}

/** The prefixes as an address writes them; nothing for none. */
export function prefixesText(prefixes: readonly string[]): string | undefined {
  return prefixes.length === 0 ? undefined : prefixes.join(BETWEEN);
}

/**
 * The prefixes an address names, as it writes them, whatever the
 * namespace has: what the browser keeps of the Map as it was left.
 *
 * @param text - The address's own word of the prefixes; nothing where it names none.
 */
export function prefixesSaid(text: string | undefined): string[] {
  if (text === undefined) return [];
  return [...new Set(text.split(BETWEEN).filter((one) => one !== ''))];
}

/**
 * WHAT THE MAP'S ADDRESS SAYS OF THE PREFIXES WHERE THE PAGE ITSELF
 * LEADS TO THE MAP: the rail's button, a page opened with no place, and
 * another namespace chosen from the Map each open the Map AS IT WAS
 * LEFT, and say so in the address they lead to. THE ADDRESS ALONE SAYS
 * WHAT IS TICKED: one that names no prefix is the whole namespace, for
 * whoever opens it, so a link opens the same picture in every browser
 * and Back returns to what stood before a tick. What the browser keeps
 * is read here and nowhere else.
 *
 * @param kept - What the browser keeps of the prefixes the Map was left with; anything else than a list of texts is none.
 * @returns The address's part: the prefixes, or nothing for the whole namespace.
 */
export function asLeft(kept: unknown): { prefix?: string } {
  if (!Array.isArray(kept)) return {};
  const texts = (kept as unknown[]).filter(
    (one): one is string => typeof one === 'string' && one !== '' && !one.includes(BETWEEN),
  );
  const text = prefixesText([...new Set(texts)]);
  return text === undefined ? {} : { prefix: text };
}

/**
 * The ticked prefixes once one line's box is pressed. A line under a
 * ticked prefix is ticked with it and is not pressed by itself; a
 * prefix that is ticked takes the ticks of the lines under it, which
 * it holds anyway.
 *
 * @param ticked - The prefixes that are ticked.
 * @param prefix - The prefix whose box was pressed.
 */
export function toggled(ticked: readonly string[], prefix: string): string[] {
  if (ticked.includes(prefix)) return ticked.filter((one) => one !== prefix);
  return [...ticked.filter((one) => !covers([prefix], one)), prefix];
}

/** A namespace's picture, narrowed. */
export interface Narrowed {
  /** What the Map draws. */
  picture: Picture;
  /** For each agent that is drawn, the agents that are not drawn and
   * use it, implement it or name it in their tests, each once. */
  usedBy: ReadonlyMap<string, string[]>;
}

const NOBODY: ReadonlyMap<string, string[]> = new Map();

/**
 * A namespace's picture narrowed to some prefixes. The agents under
 * them are its agents, and a line between two of them is its line. A
 * LINE THAT LEAVES THEM BECOMES A SMALL THING OF THE AGENT IT LEAVES:
 * the agent used under the agent that uses it, the agent that
 * implements under its interface, and what an agent's tests use among
 * what those tests name. It stands for that line, under the line's
 * own id, so a press on it chooses the connection, as a press on the
 * line would. A line that comes in from outside is not drawn: the
 * agents it comes from are told beside the agent they reach.
 *
 * WHAT THE READER CHOSE IS ALWAYS ON THE MAP: an agent that is opened
 * from the bar's field, from a link or as a new agent stands among the
 * blocks whatever is ticked, for as long as it is chosen.
 *
 * @param whole - The namespace's picture.
 * @param prefixes - The ticked prefixes; none is the whole namespace.
 * @param also - Agents that are drawn whatever is ticked.
 */
export function narrowed(
  whole: Picture,
  prefixes: readonly string[],
  also: readonly string[] = [],
): Narrowed {
  if (prefixes.length === 0) return { picture: whole, usedBy: NOBODY };
  const held = new Set(whole.agents.map((agent) => agent.id));
  // A choice that holds none of the namespace's agents narrows to nothing: the whole stands.
  if (!whole.agents.some((agent) => covers(prefixes, agent.id))) {
    return { picture: whole, usedBy: NOBODY };
  }
  const inside = (id: string): boolean =>
    held.has(id) && (covers(prefixes, id) || also.includes(id));
  const agents: MapAgent[] = whole.agents
    .filter((agent) => inside(agent.id))
    .map((agent) => ({
      ...agent,
      things: [...agent.things],
      testsThings: [...agent.testsThings],
      needs: agent.needs.filter(inside),
    }));
  const byId = new Map(agents.map((agent) => [agent.id, agent]));
  const lines: MapLine[] = [];
  const usedBy = new Map<string, string[]>();
  const absent = new Set<string>();
  for (const line of whole.lines) {
    const from = inside(line.from);
    const to = inside(line.to);
    if (from && to) {
      lines.push(line);
    } else if (from && !held.has(line.to)) {
      // An agent the namespace does not hold: the line and its absent block stay.
      lines.push(line);
      absent.add(line.to);
    } else if (from) {
      // A use a draft took off, or one whose draft was discarded, is not drawn as a thing.
      if (line.standing === 'gone' || line.standing === 'discarded') continue;
      const owner = byId.get(line.from);
      if (owner === undefined) continue;
      const part = line.kind === 'tests' ? 'tests' : 'uses';
      const thing: MapThing = {
        id: thingId(line.from, part, line.to),
        owner: line.from,
        part,
        entry: line.to,
        kind: 'agent',
        connection: line,
        fresh: line.standing === 'draft',
        mock: line.mock,
      };
      (part === 'tests' ? owner.testsThings : owner.things).push(thing);
    } else if (to) {
      const users = usedBy.get(line.to);
      if (users === undefined) usedBy.set(line.to, [line.from]);
      else if (!users.includes(line.from)) users.push(line.from);
    }
  }
  return {
    picture: {
      agents,
      byId,
      lines,
      absent: whole.absent.filter((one) => absent.has(one.id)),
    },
    usedBy,
  };
}

/**
 * WHAT A BLOCK OF THE MAP STANDS FOR, TO AN ACT. Narrowed to some
 * prefixes, the Map draws an agent outside them as a small thing under
 * each agent that uses it. That thing stands for the agent: a line
 * pulled onto it is a use of that agent, as on its block, and is taken
 * or refused as its block would take or refuse it. Everything else
 * stands for itself, a block for its agent and a small thing that is
 * no agent of the namespace for the entry it names. So the acts go by
 * the namespace, and know nothing of how the Map draws it.
 *
 * @param block - The id of what the line was let go on.
 * @param thing - The small thing drawn under that id; nothing where it is a block.
 * @returns The id the act goes by.
 * @example standsFor('desk/router :: tools/mail', { kind: 'agent', entry: 'tools/mail' }); // 'tools/mail'
 */
export function standsFor(
  block: string,
  thing: Pick<MapThing, 'kind' | 'entry'> | undefined,
): string {
  return thing?.kind === 'agent' ? thing.entry : block;
}

/**
 * What is chosen once a connection was taken off. A line of the plane
 * that the Map draws stays, dotted, with the way to put it back, and
 * stays chosen. One that is drawn no more gives its place to what held
 * it, the agent whose source said it or that agent's tests: a line
 * that a draft added, and one that the narrowed Map draws as a small
 * thing, which leaves with the use.
 *
 * @param line - The connection, a line of the namespace's own picture, as it stood before it was taken off.
 * @param drawn - The picture the Map draws, narrowed or whole.
 * @returns What held the line, or nothing where the line stays.
 */
export function heldAfterRemoval(
  line: MapLine,
  drawn: Pick<Picture, 'lines'>,
): { kind: 'agent' | 'tests'; id: string } | undefined {
  const stays = line.standing !== 'draft' && drawn.lines.some((one) => one.id === line.id);
  if (stays) return undefined;
  return line.kind === 'tests'
    ? { kind: 'tests', id: line.from }
    : { kind: 'agent', id: line.owner };
}
