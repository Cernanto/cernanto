// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { describeSource, isPlatformAgent, parsePackageRef } from '@cernanto/package-format/browser';

import type { AgentEntry, LsLine } from '../../gateway/types.gen.js';
import type { Draft, TakenEntry } from '../../state/drafts.js';
import { shownTypeOf } from '../agent.js';
import type { PlaneAgent } from '../plane-agents.js';
import { scanSource, typeOf } from '../source.js';
import type { Scope, SourceLabels } from '../source.js';

// THE PICTURE OF A NAMESPACE. One page draws one namespace: every agent
// of it, a line for every grant between two of them, and under each
// agent what it uses that is no agent of the namespace. The picture is
// read off the sources as they stand in this browser: an agent with a
// draft is drawn from its draft, an agent never deployed is a draft
// alone, and a line says how it stands against the plane, on it, added
// by a draft or taken off by one. An agent whose source was not read is
// drawn from the plane's own entry of it, which names the agents it
// uses and implements and nothing else.
//
// WHAT AN AGENT'S TESTS USE IS DRAWN AS WHAT THE AGENT USES IS: a line
// from its tests to an agent they use, and under its tests what they
// use that is no agent. AN AGENT THE TESTS REPLACE WITH A MOCK is one
// the agent itself uses, so a mock is no thing of its own: it is a
// mark on the agent's own connection, its line to an agent or the
// small thing of a platform agent under it. A document an agent
// implements is a thing of the agent too, told by a mark on its block.
//
// A line keeps the entry it was drawn from: the text as its source
// writes it, the label it stands on and its place among that label's
// entries. An id is not that text, since an entry may ask for a version
// of an agent after an `@`, and an edit made on the picture goes to the
// entry and never to the id.

/** How a line stands against the plane: the plane has it, a draft added
 * it, a draft took it off and the plane still has it, or it is of a
 * draft that was discarded and can still be put back. */
export type Standing = 'plane' | 'draft' | 'gone' | 'discarded';

/** The kinds of thing an agent or its tests use that is no agent the
 * Map draws as a block: what is no agent of the namespace, a platform
 * agent, and `agent`, an agent of the namespace that stands outside
 * the prefixes the Map is narrowed to. */
export type ThingKind = 'mcp' | 'openapi' | 'npm' | 'file' | 'platform' | 'agent';

/** Whose a small thing is: the agent's own use, a use of its tests, or
 * a document it implements. */
export type ThingPart = 'uses' | 'tests' | 'serves';

/** How a mock stands: the tests the plane runs replace the agent, or a
 * draft has them do so. */
export type Mock = 'plane' | 'draft';

/** An entry of a label, as a source writes it, with where it stands. */
export interface MapEntry {
  scope: Scope;
  label: 'Uses' | 'Implements';
  /** The entry as written: an id, or an id with the version asked for. */
  text: string;
  /** Its place among its label's entries, from zero. */
  place: number;
}

/** A line between two agents of the Map. */
export interface MapLine {
  /** `<from> > <to>`, and for a use of an agent's tests `tests of <from> > <to>`. */
  id: string;
  /** The agent that uses, the interface that is implemented, or the agent whose tests use. */
  from: string;
  /** The agent used, or the agent that implements. */
  to: string;
  /** `tests`: the tests of `from` use `to`. */
  kind: 'uses' | 'serves' | 'tests';
  standing: Standing;
  /** The agent whose source holds the entry: the user of a use, the implementor of an interface. */
  owner: string;
  /** The entry the line was drawn from; none where no source said it. */
  entry: MapEntry | undefined;
  /** Whether the tests of the agent that uses replace the agent used with a mock, and how that stands. */
  mock: Mock | undefined;
}

/** A small thing of an agent: what it or its tests use that is no
 * agent of the namespace, a document it implements. It is drawn with
 * that agent alone, never shared between two. */
export interface MapThing {
  /** `<holder> :: <entry>`, the holder being the agent, its tests or its document. */
  id: string;
  owner: string;
  part: ThingPart;
  /** The entry as written, or a platform agent's id. */
  entry: string;
  kind: ThingKind;
  /** The original connection when filtering replaces its target with a circle. */
  connection?: MapLine;
  /** A draft added it: it is not on the plane yet. */
  fresh: boolean;
  /** For a platform agent the agent uses: whether its tests replace it with a mock. */
  mock: Mock | undefined;
}

/** An agent as the Map draws it. */
export interface MapAgent {
  id: string;
  type: string;
  /** Its line of the listing; none for an agent never deployed. */
  ls: LsLine | undefined;
  /** Its entry as shipped; none for an agent never deployed, or not read yet. */
  entry: AgentEntry | undefined;
  /** What it does, in one sentence: its draft's, or its package's. */
  says: string;
  /** It was changed here and not deployed. */
  draft: boolean;
  /** It was never deployed: a draft alone. */
  unborn: boolean;
  /** Its draft was discarded and can still be put back. */
  discarded: boolean;
  /** The module it is, started by itself. */
  standaloneOf: string | undefined;
  /** Whether its source has a Tests section; unknown while no source of it was read. */
  testsSection: boolean | undefined;
  /** The documents it implements; none while no source of it was read. */
  documents: MapThing[];
  things: MapThing[];
  /** What its tests use that is no agent of the namespace, in the order its source names them. */
  testsThings: MapThing[];
  /** The agents its tests replace with a mock that it does not use:
   * a mock is of a connection, and these have none to be told on. */
  strayMocks: string[];
  /** What a compile reads it as depending on, among the Map's agents:
   * the agents it uses, the interfaces it implements and the agents
   * its tests use; and itself, where its own lines name it, which a
   * compile refuses and the picture draws no line of. */
  needs: string[];
}

/** An agent a source names that the namespace does not hold. */
export interface MapAbsent {
  id: string;
}

/** One namespace, as the Map draws it. */
export interface Picture {
  agents: MapAgent[];
  byId: ReadonlyMap<string, MapAgent>;
  lines: MapLine[];
  absent: MapAbsent[];
}

/** What a picture is read from. */
export interface PictureInput {
  /** The page's agents as the screens read them. */
  agents: readonly Pick<PlaneAgent, 'id' | 'ls' | 'entry' | 'platform' | 'pair' | 'standaloneOf'>[];
  /** The source each agent runs, for the agents whose source was read. */
  sources: ReadonlyMap<string, string>;
  /** This browser's drafts, the discarded ones that can be put back among them. */
  drafts: Readonly<Record<string, Draft>>;
  /** Whether the page stands in the platform's own namespace, where the
   * platform's agents are the page's own. */
  platformPage: boolean;
}

/** The id an entry names: an entry may ask for a version after an `@`. */
export function idOfEntry(entry: string): string {
  return parsePackageRef(entry)?.name ?? entry;
}

/** The kind an entry says it is: an entry with no kind before it names an agent. */
export function kindOfEntry(entry: string): Exclude<ThingKind, 'platform'> {
  if (entry.startsWith('mcp:')) return 'mcp';
  if (entry.startsWith('openapi:')) return 'openapi';
  if (entry.startsWith('npm:')) return 'npm';
  if (entry.startsWith('file:')) return 'file';
  return 'agent';
}

/** The id a line between two agents goes by. */
export function lineId(from: string, to: string): string {
  return `${from} > ${to}`;
}

/** The two agents a line's id names. */
export function endsOfLine(id: string): { from: string; to: string } {
  const at = id.indexOf(' > ');
  return at < 0 ? { from: id, to: '' } : { from: id.slice(0, at), to: id.slice(at + 3) };
}

/** The id an agent's tests go by, where they are drawn. */
export function testsId(agentId: string): string {
  return `tests of ${agentId}`;
}

/** The id the line to a thing goes by. */
export function thingLineId(thingId: string): string {
  return `${thingId} line`;
}

const TESTS_OF = 'tests of ';
const DOCUMENT_OF = 'document of ';

/** What holds a small thing, by the id it goes by: the agent itself for
 * what it uses, and a name of its own for its tests and for the
 * document it implements. No agent's id holds a blank, so none reads as
 * another's. */
export function holderOf(agentId: string, part: ThingPart): string {
  switch (part) {
    case 'uses':
      return agentId;
    case 'tests':
      return `${TESTS_OF}${agentId}`;
    case 'serves':
      return `${DOCUMENT_OF}${agentId}`;
  }
}

/** The agent and the part a holder's id names. */
export function partOfHolder(holder: string): { agentId: string; part: ThingPart } {
  if (holder.startsWith(TESTS_OF)) return { agentId: holder.slice(TESTS_OF.length), part: 'tests' };
  if (holder.startsWith(DOCUMENT_OF)) {
    return { agentId: holder.slice(DOCUMENT_OF.length), part: 'serves' };
  }
  return { agentId: holder, part: 'uses' };
}

/** The id a small thing goes by. */
export function thingId(agentId: string, part: ThingPart, entry: string): string {
  return `${holderOf(agentId, part)} :: ${entry}`;
}

/** The id a small thing is chosen by: a connection from what holds it to its entry. */
export function choiceOf(thing: Pick<MapThing, 'owner' | 'part' | 'entry'>): string {
  return lineId(holderOf(thing.owner, thing.part), thing.entry);
}

/**
 * The small thing a chosen connection names, where it names one: a
 * connection between two agents names none.
 *
 * @param picture - The namespace as it is drawn.
 * @param choice - The id of what is chosen, `<holder> > <entry>`.
 */
export function thingOfChoice(
  picture: Pick<Picture, 'byId'>,
  choice: string,
): MapThing | undefined {
  const { from, to } = endsOfLine(choice);
  const { agentId, part } = partOfHolder(from);
  const agent = picture.byId.get(agentId);
  if (agent === undefined) return undefined;
  const among =
    part === 'uses' ? agent.things : part === 'serves' ? agent.documents : agent.testsThings;
  return among.find((thing) => thing.entry === to);
}

/**
 * Whether an agent carries tests: a worker that never ends and an
 * interface carry none, a module started by itself is its module's
 * package in another form, and a draft that was discarded is no agent.
 */
export function carriesTests(
  agent: Pick<MapAgent, 'type' | 'standaloneOf' | 'discarded'>,
): boolean {
  return (
    agent.type !== 'worker' &&
    agent.type !== 'interface' &&
    agent.standaloneOf === undefined &&
    !agent.discarded
  );
}

/**
 * Whether an agent's tests are drawn: it carries tests, and its source
 * has a Tests part. A source that says nothing of its tests leaves
 * them to the compile, and the Map draws no block for what nobody
 * wrote: a mark on the agent's own block is the way to write some.
 */
export function showsTests(
  agent: Pick<MapAgent, 'type' | 'standaloneOf' | 'discarded' | 'testsSection'>,
): boolean {
  return carriesTests(agent) && agent.testsSection === true;
}

/** What one source grants, as the Map reads it. */
interface Granted {
  /** Whether a source said it; an entry of the plane says the agents alone. */
  read: boolean;
  type: string | undefined;
  uses: string[];
  implements: string[];
  testsUses: string[];
  testsMocks: string[];
  testsSection: boolean | undefined;
}

function grantedBy(labels: SourceLabels): Granted {
  return {
    read: true,
    type: typeOf(labels),
    uses: labels.head.uses,
    implements: labels.head.implements,
    testsUses: labels.tests?.uses ?? [],
    testsMocks: labels.tests?.mocks ?? [],
    testsSection: labels.tests !== undefined,
  };
}

function grantedByEntry(entry: AgentEntry | undefined): Granted {
  return {
    read: false,
    type: undefined,
    uses: entry?.uses ?? [],
    implements: (entry?.implements ?? []).map((one) => one.id),
    testsUses: [],
    testsMocks: [],
    testsSection: undefined,
  };
}

/** The place an entry stands at among a label's entries, by the id it names. */
function entryAt(
  entries: readonly string[],
  id: string,
): { text: string; place: number } | undefined {
  const place = entries.findIndex(
    (entry) => kindOfEntry(entry) === 'agent' && idOfEntry(entry) === id,
  );
  const text = entries[place];
  return text === undefined ? undefined : { text, place };
}

/**
 * The picture of a namespace.
 *
 * @returns Its agents, each with what it uses that is no agent, the lines between them and the agents a source names that the namespace does not hold. The agents stand in the order of their ids, and so do the lines, so the same sources always make the same picture.
 */
export function pictureOf(input: PictureInput): Picture {
  const { sources, drafts, platformPage } = input;
  const own = input.agents.filter((agent) => !agent.platform && !agent.pair);
  const deployed = new Map(own.map((agent) => [agent.id, agent]));
  const everyId = new Set(input.agents.map((agent) => agent.id));
  // A draft that no agent of the page stands under is an agent never deployed.
  const unborn = Object.values(drafts).filter((draft) => !everyId.has(draft.id));
  const onMap = new Set([...deployed.keys(), ...unborn.map((draft) => draft.id)]);
  const discardedIds = new Set(
    unborn.filter((draft) => draft.discarded !== undefined).map((draft) => draft.id),
  );

  const agents: MapAgent[] = [];
  const lines = new Map<string, MapLine>();
  const absent = new Set<string>();

  const add = (line: MapLine): void => {
    if (!lines.has(line.id)) lines.set(line.id, line);
  };
  /** Whether a line is one a compile will read: of a source as it stands now. */
  const stands = (standing: Standing): boolean => standing === 'plane' || standing === 'draft';

  /** Lays one agent's grants into the picture: `shown` is what its
   * source says now, `ran` what the plane runs of it, the same where no
   * draft stands and nothing where it was never deployed. */
  const lay = (
    id: string,
    shown: Granted,
    ran: Granted | undefined,
    gone: boolean,
  ): Pick<MapAgent, 'things' | 'testsThings' | 'documents' | 'strayMocks' | 'needs'> => {
    const things: MapThing[] = [];
    const needs = new Set<string>();
    // WHAT THE TESTS REPLACE WITH A MOCK, by the agent's id: told on the
    // agent's own connection with it. An agent never deployed is a
    // draft whole, and so is its mock.
    const mocked = new Set(gone ? [] : shown.testsMocks.map(idOfEntry));
    const mockedBefore = ran?.read === true ? new Set(ran.testsMocks.map(idOfEntry)) : undefined;
    const told = new Set<string>();
    const mockOf = (named: string): Mock | undefined => {
      if (!mocked.has(named)) return undefined;
      told.add(named);
      return ran === undefined || (mockedBefore !== undefined && !mockedBefore.has(named))
        ? 'draft'
        : 'plane';
    };
    const standingOf = (label: 'uses' | 'implements', named: string): Standing => {
      if (gone) return 'discarded';
      if (ran === undefined) return 'draft';
      const before = ran[label].some((entry) => idOfEntry(entry) === named);
      const now = shown[label].some((entry) => idOfEntry(entry) === named);
      return before && now ? 'plane' : now ? 'draft' : 'gone';
    };
    const entryOf = (label: 'Uses' | 'Implements', named: string): MapEntry | undefined => {
      const key = label === 'Uses' ? 'uses' : 'implements';
      // The entry that stands now, or the one the plane still runs where a draft took it off.
      const from = shown.read ? entryAt(shown[key], named) : undefined;
      const before = ran?.read === true ? entryAt(ran[key], named) : undefined;
      const found = from ?? before;
      return found === undefined ? undefined : { scope: 'source', label, ...found };
    };
    const used = [...shown.uses, ...(ran?.uses ?? [])];
    const seen = new Set<string>();
    for (const entry of used) {
      const kind = kindOfEntry(entry);
      if (kind !== 'agent') {
        if (seen.has(entry) || !shown.uses.includes(entry)) continue;
        seen.add(entry);
        things.push({
          id: thingId(id, 'uses', entry),
          owner: id,
          part: 'uses',
          entry,
          kind,
          fresh: ran?.read === true && !ran.uses.includes(entry),
          mock: undefined,
        });
        continue;
      }
      const named = idOfEntry(entry);
      if (seen.has(named)) continue;
      seen.add(named);
      if (named === id) {
        // AN AGENT THAT NAMES ITSELF NEEDS ITSELF, AND NO LINE IS DRAWN
        // OF IT: a compile refuses a source that uses or implements its
        // own agent, so what is asked before a deploy is told of it,
        // while the picture has no line from a block to itself.
        if (stands(standingOf('uses', named))) needs.add(named);
        continue;
      }
      const standing = standingOf('uses', named);
      // A mock is told on a connection that stands: one a draft took off carries none.
      if (onMap.has(named)) {
        if (stands(standing)) needs.add(named);
        add({
          id: lineId(id, named),
          from: id,
          to: named,
          kind: 'uses',
          standing: discardedIds.has(named) ? 'discarded' : standing,
          owner: id,
          entry: entryOf('Uses', named),
          mock: stands(standing) ? mockOf(named) : undefined,
        });
      } else if (isPlatformAgent(named) && !platformPage) {
        if (standing === 'gone') continue;
        things.push({
          id: thingId(id, 'uses', named),
          owner: id,
          part: 'uses',
          entry: named,
          kind: 'platform',
          fresh: standing === 'draft' && ran !== undefined,
          mock: mockOf(named),
        });
      } else if (standing !== 'gone') {
        absent.add(named);
        add({
          id: lineId(id, named),
          from: id,
          to: named,
          kind: 'uses',
          standing,
          owner: id,
          entry: entryOf('Uses', named),
          mock: mockOf(named),
        });
      }
    }
    const implemented = new Set<string>();
    for (const entry of [...shown.implements, ...(ran?.implements ?? [])]) {
      if (kindOfEntry(entry) !== 'agent') continue;
      const named = idOfEntry(entry);
      if (implemented.has(named) || !onMap.has(named)) continue;
      implemented.add(named);
      const standing = standingOf('implements', named);
      if (stands(standing)) needs.add(named);
      // An agent that implements itself needs itself, and is drawn under no interface.
      if (named === id) continue;
      add({
        id: lineId(named, id),
        from: named,
        to: id,
        kind: 'serves',
        standing,
        owner: id,
        entry: entryOf('Implements', named),
        mock: undefined,
      });
    }
    // WHAT THE TESTS USE, each once: a line from the tests to an agent
    // the Map draws, or to one the namespace does not hold, and a small
    // thing of the tests for what is no agent of the namespace. What a
    // draft took off the tests stays drawn as a line that is gone, as a
    // use of the agent's own does, for as long as the plane runs it.
    const testsThings: MapThing[] = [];
    const keyOf = (entry: string): string =>
      kindOfEntry(entry) === 'agent' ? idOfEntry(entry) : entry;
    const testsNow = new Set(shown.testsUses.map(keyOf));
    const testsBefore = ran?.read === true ? new Set(ran.testsUses.map(keyOf)) : undefined;
    const testsEntry = (named: string): MapEntry | undefined => {
      const from = entryAt(shown.testsUses, named);
      const before = ran?.read === true ? entryAt(ran.testsUses, named) : undefined;
      const found = from ?? before;
      return found === undefined ? undefined : { scope: 'tests', label: 'Uses', ...found };
    };
    const seenByTests = new Set<string>();
    for (const entry of gone ? [] : [...shown.testsUses, ...(ran?.testsUses ?? [])]) {
      const key = keyOf(entry);
      if (key === id || seenByTests.has(key)) continue;
      seenByTests.add(key);
      const now = testsNow.has(key);
      const before = testsBefore?.has(key) === true;
      const fresh = testsBefore !== undefined && !before;
      const kind = kindOfEntry(entry);
      if (kind !== 'agent' || (isPlatformAgent(key) && !platformPage)) {
        if (!now) continue;
        testsThings.push({
          id: thingId(id, 'tests', key),
          owner: id,
          part: 'tests',
          entry: key,
          kind: kind === 'agent' ? 'platform' : kind,
          fresh,
          mock: undefined,
        });
        continue;
      }
      // Where the source the plane runs was not read, nothing is told against it.
      const standing: Standing =
        ran === undefined
          ? 'draft'
          : testsBefore === undefined || (now && before)
            ? 'plane'
            : now
              ? 'draft'
              : 'gone';
      if (!onMap.has(key)) {
        if (standing === 'gone') continue;
        absent.add(key);
      } else if (stands(standing)) {
        needs.add(key);
      }
      add({
        id: lineId(holderOf(id, 'tests'), key),
        from: id,
        to: key,
        kind: 'tests',
        standing: discardedIds.has(key) ? 'discarded' : standing,
        owner: id,
        entry: testsEntry(key),
        mock: undefined,
      });
    }
    const documents: MapThing[] = shown.read
      ? shown.implements
          .filter((entry) => entry.startsWith('openapi:'))
          .map((entry) => ({
            id: thingId(id, 'serves', entry),
            owner: id,
            part: 'serves' as const,
            entry,
            kind: 'openapi' as const,
            fresh: ran?.read === true && !ran.implements.includes(entry),
            mock: undefined,
          }))
      : [];
    // A mock of an agent the agent does not use has no connection to be told on.
    const strayMocks = [...mocked].filter((named) => !told.has(named)).sort();
    return { things, testsThings, documents, strayMocks, needs: [...needs].sort() };
  };

  for (const agent of [...own].sort((a, b) => a.id.localeCompare(b.id))) {
    const draft = drafts[agent.id];
    const source = sources.get(agent.id);
    // What the plane runs: its source where it was read, the text a
    // draft was opened on where the draft still stands on that
    // package, and the plane's own entry otherwise.
    const ranText =
      source ??
      (draft?.baseText !== undefined && draft.base === agent.entry?.digest
        ? draft.baseText
        : undefined);
    const ran =
      ranText === undefined ? grantedByEntry(agent.entry) : grantedBy(scanSource(ranText));
    const shown = draft === undefined ? ran : grantedBy(scanSource(draft.text));
    const laid = lay(agent.id, shown, ran, false);
    agents.push({
      id: agent.id,
      type: draft === undefined ? shownTypeOf(agent) : (shown.type ?? shownTypeOf(agent)),
      ls: agent.ls,
      entry: agent.entry,
      says:
        draft === undefined ? (agent.entry?.description ?? '') : (describeSource(draft.text) ?? ''),
      draft: draft !== undefined,
      unborn: false,
      discarded: false,
      standaloneOf: agent.standaloneOf,
      testsSection: shown.testsSection,
      ...laid,
    });
  }

  for (const draft of [...unborn].sort((a, b) => a.id.localeCompare(b.id))) {
    const shown = grantedBy(scanSource(draft.text));
    const gone = draft.discarded !== undefined;
    const laid = lay(draft.id, shown, undefined, gone);
    agents.push({
      id: draft.id,
      type: shown.type ?? 'task',
      ls: undefined,
      entry: undefined,
      says: describeSource(draft.text) ?? '',
      draft: !gone,
      unborn: true,
      discarded: gone,
      standaloneOf: undefined,
      testsSection: shown.testsSection,
      ...laid,
    });
    // The entries a discard took out of the other drafts stay drawn,
    // as lines that are gone, for as long as the draft can be put back.
    for (const taken of draft.discarded?.took ?? []) {
      const line = takenLine(taken, draft.id);
      if (line !== undefined) lines.set(line.id, line);
    }
  }

  const byId = new Map(agents.map((agent) => [agent.id, agent]));
  return {
    agents: agents.sort((a, b) => a.id.localeCompare(b.id)),
    byId,
    lines: [...lines.values()].sort((a, b) => a.id.localeCompare(b.id)),
    absent: [...absent].sort().map((id) => ({ id })),
  };
}

/** The line an entry that a discard took stood for: a use, a use of
 * the tests, an interface implemented. A mock that was taken with it is
 * no line. */
function takenLine(taken: TakenEntry, discarded: string): MapLine | undefined {
  if (taken.label !== 'Uses' && taken.label !== 'Implements') return undefined;
  const serves = taken.label === 'Implements';
  const tests = !serves && taken.scope === 'tests';
  const from = serves ? discarded : taken.from;
  const to = serves ? taken.from : discarded;
  return {
    id: lineId(tests ? holderOf(from, 'tests') : from, to),
    from,
    to,
    kind: serves ? 'serves' : tests ? 'tests' : 'uses',
    standing: 'discarded',
    owner: taken.from,
    entry: { scope: taken.scope, label: taken.label, text: taken.entry, place: taken.place },
    mock: undefined,
  };
}

/** How many agents a namespace may hold and still be drawn in full. */
export const FULL_UP_TO = 12;

/**
 * Whether a namespace is drawn in full: with what each agent does on
 * its block, its tests at its left and under it everything it uses
 * that is no agent. A small namespace is, WHILE ITS FULL PICTURE FITS
 * THE SCREEN AT A SIZE THAT IS READ: a few agents that use many things
 * make a picture several screens wide, of which a reader would see a
 * part. Every other namespace is drawn compact, the agents and their
 * lines alone, and the reader's own choice stands over both.
 *
 * @param agents - How many agents the Map draws.
 * @param chosen - What the reader chose for the namespace; null before they chose.
 * @param fits - Whether the full picture fits the screen at the smallest size the Map opens at.
 */
export function drawnInFull(
  agents: number,
  chosen: 'full' | 'compact' | null,
  fits = true,
): boolean {
  if (chosen !== null) return chosen === 'full';
  return agents <= FULL_UP_TO && fits;
}
