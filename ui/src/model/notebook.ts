// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  actsOnThePlatform,
  bringsARepository,
  commandOfLine,
  notebookParts,
  onlyReads,
} from '@cernanto/package-format/browser';
import type { NotebookCell, NotebookCommand, NotebookPart } from '@cernanto/package-format/browser';

// A NOTEBOOK ON THE PAGE. A notebook is a markdown text of commands
// that the plane keeps, and a cell is a `cernanto` command the page
// runs itself, by the operations the screens already use. What a cell
// asks, whether this page runs it, what one run of a notebook holds and
// how Run all goes down a notebook are said here with no browser, so
// each is proven as it is written.

/** Where a notebook comes from. */
export type Origin = 'release' | 'namespace';

/** One notebook of a namespace's list. */
export interface ListedNotebook {
  origin: Origin;
  name: string;
  title: string;
  description?: string | undefined;
  revision: string;
  writtenAt?: string | undefined;
}

/** One notebook at one revision. */
export interface ReadNotebook extends ListedNotebook {
  text: string;
}

/**
 * The place of a notebook after the `#`: the screen, then where the
 * notebook comes from, then its name.
 *
 * @example notebookPlace('release', 'solutions/returns'); // '/notebooks/release/solutions/returns'
 */
export function notebookPlace(origin: Origin, name: string): string {
  return `/notebooks/${origin}/${name}`;
}

/**
 * The notebook a place names after `/notebooks/`: its origin and its
 * name, or nothing where the place names none.
 *
 * @example notebookOfPlace('release/sandbox'); // { origin: 'release', name: 'sandbox' }
 */
export function notebookOfPlace(
  rest: string | undefined,
): { origin: Origin; name: string } | undefined {
  if (rest === undefined) return undefined;
  const cut = rest.indexOf('/');
  if (cut <= 0 || cut === rest.length - 1) return undefined;
  const origin = rest.slice(0, cut);
  if (origin !== 'release' && origin !== 'namespace') return undefined;
  return { origin, name: rest.slice(cut + 1) };
}

/** Only notebooks/index.md introduces a collection. A nested index is an ordinary notebook. */
export const NOTEBOOK_INDEX = 'index';

/** The release's index introduces a newcomer to a first reply. */
export const WELCOME = { origin: 'release', name: NOTEBOOK_INDEX } as const;

/**
 * Whether a namespace holds the welcome notebook. It came with the
 * release, and the release's notebooks are the namespace `default`'s.
 *
 * @param namespace - The namespace a page stands in.
 * @example holdsWelcome('default'); // true
 * @example holdsWelcome('staging'); // false
 */
export function holdsWelcome(namespace: string): boolean {
  return namespace === 'default';
}

/**
 * The notebook that an address opens. An address that was kept, a
 * bookmark or a step back, may name an original whose copy stands in
 * its place since: the copy opens. One with an edit that is not saved
 * opens as it is named, so that the edit is always reached.
 *
 * @param named - The notebook the address names.
 * @param listed - The namespace's notebooks.
 * @param edited - Whether this browser keeps an edit of the one that is named.
 * @example notebookAt(WELCOME, [copiedWelcome], false); // { origin: 'namespace', name: 'index' }
 */
export function notebookAt(
  named: { origin: Origin; name: string },
  listed: readonly { origin: Origin; name: string; title?: string }[],
  edited: boolean,
): { origin: Origin; name: string } {
  if (edited) return named;
  const match = listed.find((one) => one.name === named.name && one.origin === 'namespace');
  if (match !== undefined) return { origin: match.origin, name: match.name };

  // Keep bookmarks to the three original introductions. A real notebook
  // under the old name always wins, including in a user's own repository.
  if (named.origin === 'release' && named.name === 'welcome') {
    if (listed.some((one) => one.name === named.name)) return named;
    const index = listed.find((one) => one.name === NOTEBOOK_INDEX);
    if (index !== undefined) return { origin: index.origin, name: index.name };
  }
  if (named.origin === 'namespace' && (named.name === 'examples' || named.name === 'solutions')) {
    const index = listed.find((one) => one.origin === 'namespace' && one.name === NOTEBOOK_INDEX);
    if (index?.title?.toLowerCase() === named.name) {
      return { origin: index.origin, name: index.name };
    }
  }
  return named;
}

/** Put the root index first, retaining the order of every other notebook. */
export function indexFirst<T extends { name: string }>(entries: T[]): T[] {
  const index = entries.find((one) => one.name === NOTEBOOK_INDEX);
  if (index === undefined || index === entries[0]) return entries;
  return [index, ...entries.filter((one) => one !== index)];
}

/**
 * The notebooks of a namespace as their list shows them: the root
 * index first, where the namespace has it, the others as the plane
 * lists them, and ONE UNDER EACH NAME. A notebook that came with
 * Cernanto is never written over: an edit of it is saved as a copy in
 * the namespace, and a copy that keeps the name stands in the
 * original's place. Once the copy is removed, the original stands there
 * again. A list opened with nothing chosen opens on its first.
 *
 * @param listed - The namespace's notebooks, as the plane lists them.
 * @example listShown([counter, welcome]); // [welcome, counter]
 * @example listShown([counter, welcome, copiedWelcome]); // [copiedWelcome, counter]
 */
export function listShown<T extends { origin: Origin; name: string }>(listed: readonly T[]): T[] {
  const shown = new Map<string, T>();
  for (const one of listed) {
    if (one.origin === 'namespace' || !shown.has(one.name)) shown.set(one.name, one);
  }
  return indexFirst([...shown.values()]);
}

/**
 * The notebook that opens where an address names none: the one that
 * stands under the name its reader left in this namespace, or else the
 * first of the list. None in a namespace that holds none.
 *
 * @param listed - The namespace's notebooks, as the plane lists them.
 * @param last - What the browser kept of the notebook open last there, as `origin/name`.
 * @example notebookToOpen([welcome, counter], 'release/counter'); // { origin: 'release', name: 'counter' }
 */
export function notebookToOpen(
  listed: readonly { origin: Origin; name: string }[],
  last: string | null | undefined,
): { origin: Origin; name: string } | undefined {
  const shown = listShown(listed);
  const left = notebookOfPlace(last ?? undefined);
  const open = shown.find((one) => one.name === left?.name) ?? shown[0];
  return open === undefined ? undefined : { origin: open.origin, name: open.name };
}

/** The page a notebook is open on. */
export interface NotebookPage {
  namespace: string;
  /** The page shows every namespace at once, and acts in none. */
  all: boolean;
}

/** A cell as this page reads it. */
export interface CellReading {
  command: NotebookCommand;
  /** Why this page does not run the cell, where it does not. */
  refusal?: string;
  /** It acts on the platform, for the whole plane. */
  platform: boolean;
  /** It brings a repository into a namespace, which it may make. */
  clones: boolean;
  /** Nothing it asks changes the plane. */
  reads: boolean;
}

/**
 * Reads a cell for the page it is on: what it asks of the plane, and
 * why the page does not run it where it does not. A cell acts in the
 * namespace the page stands in, so a line that names another is not
 * run, and the page of every namespace runs none. A CLONE IS THE ONE
 * COMMAND THAT MAY NAME ANOTHER NAMESPACE: it brings a repository into
 * the namespace it names, and makes that namespace where the plane has
 * none of the name.
 *
 * @example readCell({ command: 'cernanto source desk/router' }, { namespace: 'default', all: false }).reads; // true
 */
export function readCell(cell: Pick<NotebookCell, 'command'>, page: NotebookPage): CellReading {
  const command = commandOfLine(cell.command);
  const reading = {
    command,
    platform: actsOnThePlatform(command),
    clones: bringsARepository(command),
    reads: onlyReads(command),
  };
  if (command.kind === 'refused') return { ...reading, refusal: command.why };
  if (page.all) {
    return {
      ...reading,
      refusal: 'This page shows every namespace and acts in none: choose a namespace in the bar.',
    };
  }
  if (
    command.kind !== 'clone' &&
    command.namespace !== undefined &&
    command.namespace !== page.namespace
  ) {
    return {
      ...reading,
      refusal: `This line acts in the namespace ${command.namespace}, and the page stands in ${page.namespace}: choose that namespace in the bar to run it.`,
    };
  }
  return reading;
}

/** How one start of a cell stands. */
export type AttemptState =
  /** The page sent the request, and no copy was heard to take the call. */
  | 'sending'
  /** A copy took the call, or the plane is at work on the request. */
  | 'running'
  /** A cancel was asked, and the call's own records do not tell its end. */
  | 'stopping'
  | 'stopped'
  | 'done'
  | 'failed'
  /** Nothing was started: the page or the gateway refused the request. */
  | 'refused'
  /** The request went out and its outcome was not seen. */
  | 'unknown';

/** One start of one cell. */
export interface Attempt {
  id: string;
  /** The cell, by its place in the revision's text. */
  place: number;
  kind: NotebookCommand['kind'];
  state: AttemptState;
  at: string;
  endedAt?: string | undefined;
  /** The call's id, once a copy took the call. */
  callId?: string | undefined;
  /** A failure's words. Never kept for a cell that is the reader's own. */
  error?: string | undefined;
  /** The reader counted an attempt whose outcome was not seen as made. */
  counted?: boolean | undefined;
  /** The cell only read: what it showed is read again at a press. */
  reads?: boolean | undefined;
  /** Its number among the attempts of its run, counted from 1 in the
   * order they were started: the number that stands at the cell's left. */
  n?: number | undefined;
}

/**
 * The number the next attempt of a run takes: one more than the
 * largest that stands.
 *
 * @example nextNumber(run); // 3 where the run's attempts are numbered 1 and 2
 */
export function nextNumber(run: Run): number {
  return Object.values(run.attempts).reduce((most, one) => Math.max(most, one.n ?? 0), 0) + 1;
}

/** What one window did with one revision of a notebook in one
 * namespace: for each cell, its latest attempt. */
export interface Run {
  id: string;
  origin: Origin;
  name: string;
  revision: string;
  namespace: string;
  attempts: Record<string, Attempt>;
  /** Unsettled operations whose cell an edit removed or made ambiguous.
   * Keys are command digests. Never store the reader's typed command. */
  displaced?: Record<string, Attempt[]>;
  /** A previous revision has unresolved work that could not be mapped. */
  recoveryBlocked?: boolean;
}

/** Whether an attempt is still open: its end was not seen yet. */
export function isOpen(attempt: Attempt | undefined): boolean {
  return (
    attempt !== undefined &&
    (attempt.state === 'sending' || attempt.state === 'running' || attempt.state === 'stopping')
  );
}

/** Whether an attempt stands as made: it ended well, or its reader
 * counted it as made. */
export function standsAsDone(attempt: Attempt | undefined): boolean {
  return attempt !== undefined && (attempt.state === 'done' || attempt.counted === true);
}

/**
 * A run with one attempt in the place of its cell's attempt before.
 *
 * @example withAttempt(run, { id: 'a1', place: 0, kind: 'call', state: 'sending', at: '2026-01-01T00:00:00.000Z' });
 */
export function withAttempt(run: Run, attempt: Attempt): Run {
  return { ...run, attempts: { ...run.attempts, [String(attempt.place)]: attempt } };
}

/**
 * An attempt as the browser keeps it. What a failure says of a cell
 * that is the reader's own is not kept: the reader's own words can
 * stand in it, in a refusal that repeats a malformed argument or in an
 * agent's failure.
 *
 * @example keptAttempt({ id: 'a', place: 0, kind: 'call', state: 'failed', at: '', error: 'token abc' }, true).error; // undefined
 */
export function keptAttempt(attempt: Attempt, own: boolean): Attempt {
  if (!own || attempt.error === undefined) return attempt;
  const kept = { ...attempt };
  delete kept.error;
  return kept;
}

/**
 * A run as a page that was loaded anew finds it. A request that was
 * sent and has no call's id is of an outcome nobody saw. A call that
 * has its id is followed again by it, and one that had ended keeps its
 * end. A clone that was still running is of an outcome nobody saw too:
 * its lines were this window's alone, and the namespace's Git screen
 * says what became of it. A cell that only read is not run: Run reads
 * again. Nothing is sent again.
 *
 * @example afterReload(run).attempts['0']?.state; // 'unknown' where it was 'sending'
 */
export function afterReload(run: Run): Run {
  const attempts: Record<string, Attempt> = {};
  for (const [place, attempt] of Object.entries(run.attempts)) {
    if (attempt.reads === true) continue;
    attempts[place] =
      isOpen(attempt) && (attempt.callId === undefined || attempt.kind !== 'call')
        ? { ...attempt, state: 'unknown' }
        : attempt;
  }
  return { ...run, attempts };
}

/** How many calls a window follows at once. A call that is followed
 * holds a connection to the plane for as long as it runs, and a
 * browser keeps a handful of connections to one address, which the
 * page needs for everything else it asks as well. */
export const OPEN_CALLS_MOST = 3;

/** How many of a run's attempts are calls that are still open. */
export function openCalls(run: Run): number {
  return Object.values(run.attempts).filter((attempt) => attempt.kind === 'call' && isOpen(attempt))
    .length;
}

/** The cells and the places where a waiting cell's answer is due, in
 * the order of the file: what Run all goes down. */
export type RunItem =
  { kind: 'cell'; cell: NotebookCell } | { kind: 'due'; of: number | undefined; shown: boolean };

/**
 * The list Run all goes down: the cells of a notebook from one cell on,
 * with the places where a waiting cell's answer is due.
 *
 * @param parts - The notebook's parts.
 * @param from - The place of the cell it starts at.
 * @example runItems(notebookParts(text), 0);
 */
export function runItems(parts: readonly NotebookPart[], from: number): RunItem[] {
  const items: RunItem[] = [];
  let begun = false;
  for (const part of parts) {
    if (part.kind === 'cell') {
      if (part.place >= from) begun = true;
      if (begun) items.push({ kind: 'cell', cell: part });
    } else if (part.kind === 'due' && begun) {
      items.push({ kind: 'due', of: part.of, shown: part.shown !== undefined });
    }
  }
  return items;
}

/** Why Run all stands still. */
export type Halt =
  /** A call that waits was sent: only its reader sees that it reached its wait. */
  | 'waits'
  | 'manual-done'
  | 'ambiguous'
  /** The cell is the reader's own to run. */
  | 'own'
  /** The cell acts on the platform, for the whole plane. */
  | 'platform'
  /** The cell brings a repository into a namespace. */
  | 'clone'
  /** Only a direct press can interrupt a process. */
  | 'crash'
  /** The page does not run the cell. */
  | 'not-run'
  | 'failed'
  | 'refused'
  /** The outcome of the cell was not seen: it is its reader's to settle. */
  | 'unknown'
  /** A call that Run all started to wait has ended before the cells after it ran. */
  | 'wait-ended'
  /** The answer that was due is nothing, where the file shows one. */
  | 'empty-answer'
  /** Preparation was stopped before the operation was dispatched. */
  | 'stopped'
  /** Three calls of the window are open already. */
  | 'calls-open';

/** One Run all, from its press to its end. */
export interface RunAll {
  /** The revision it was started on. */
  revision: string;
  /** When it was started: an attempt begun since counts for it. */
  since: string;
  items: RunItem[];
  /** How far down its list it stands. */
  at: number;
  /** The stops its reader went on from, each by its mark: a cell
   * (`cell:<place>`), a place where an answer is due (`due:<its place in
   * the list>`), a wait that ended early (`wait:<place>`). */
  passed: string[];
  /** The cells that wait which it sent, and whose answer is still due. */
  waits: number[];
  /** Identical commands whose earlier attempt could belong to several cells. */
  ambiguous?: ReadonlySet<number>;
}

/** What Run all does next. */
export type Step =
  | { do: 'run'; place: number; at: number }
  /** A cell is at work: Run all goes on when it ends. */
  | { do: 'wait'; place: number; at: number }
  | { do: 'halt'; why: Halt; place: number; at: number }
  | { do: 'done'; at: number };

/** What Run all needs to know of the notebook as it stands. */
export interface RunAllView {
  run: Run;
  readings: ReadonlyMap<number, CellReading>;
  /** Whether a call that ended well answered nothing: null, or an empty text. */
  answeredNothing: (place: number) => boolean;
}

/** A fresh run ignores previous results, except for an unresolved
 * operation that would otherwise be repeated without a decision. */
function attemptOf(all: RunAll, view: RunAllView, place: number): Attempt | undefined {
  const attempt = view.run.attempts[String(place)];
  if (attempt?.state === 'unknown' && !attempt.counted) return attempt;
  return attempt !== undefined && attempt.at >= all.since ? attempt : undefined;
}

/**
 * What Run all does next, from where it stands. It goes down its list a
 * cell at a time and never back; it sends a call that waits and stands
 * still, since only a reader sees that the call reached its wait; it
 * stands still at a cell that is the reader's own, at one that acts on
 * the platform, at one the page does not run, and at the first cell
 * that failed, was refused or whose outcome was not seen; a cell its
 * reader ran while it stood is not sent twice; and where a waiting
 * cell's answer is due it waits for that call, and stands still on an
 * answer of nothing where the file shows one.
 *
 * @example nextStep(all, view); // { do: 'run', place: 0, at: 0 }
 */
export function nextStep(all: RunAll, view: RunAllView): Step {
  let at = all.at;
  for (; at < all.items.length; at += 1) {
    const item = all.items[at];
    if (item === undefined) break;
    if (item.kind === 'due') {
      if (item.of === undefined) continue;
      const waited = attemptOf(all, view, item.of);
      if (waited === undefined) continue;
      if (isOpen(waited)) return { do: 'wait', place: item.of, at };
      if (waited.state === 'unknown' && waited.counted !== true) {
        return { do: 'halt', why: 'unknown', place: item.of, at };
      }
      if (all.passed.includes(`due:${String(at)}`)) continue;
      if (waited.state === 'failed' || waited.state === 'refused' || waited.state === 'stopped') {
        return { do: 'halt', why: waited.state, place: item.of, at };
      }
      if (item.shown && view.answeredNothing(item.of)) {
        return { do: 'halt', why: 'empty-answer', place: item.of, at };
      }
      continue;
    }
    const place = item.cell.place;
    const attempt = attemptOf(all, view, place);
    const reading = view.readings.get(place);
    const passed = all.passed.includes(`cell:${String(place)}`);
    if (attempt !== undefined) {
      if (isOpen(attempt)) {
        // A call that waits stays open while the cells after it run:
        // Run all stands still once, for its reader's own look.
        if (item.cell.waits && attempt.state === 'running' && attempt.callId) {
          if (passed) continue;
          return { do: 'halt', why: 'waits', place, at };
        }
        return { do: 'wait', place, at };
      }
      if (attempt.state === 'unknown' && !attempt.counted)
        return { do: 'halt', why: 'unknown', place, at };
      if (passed) continue;
      if (standsAsDone(attempt)) {
        if (item.cell.own !== undefined || (reading?.platform && !reading.reads) || reading?.clones)
          return { do: 'halt', why: 'manual-done', place, at };
        continue;
      }
      if (attempt.state === 'stopped') return { do: 'halt', why: 'stopped', place, at };
      return { do: 'halt', why: attempt.state === 'refused' ? 'refused' : 'failed', place, at };
    }
    if (passed) continue;
    if (all.ambiguous?.has(place)) return { do: 'halt', why: 'ambiguous', place, at };
    if (reading === undefined || reading.refusal !== undefined) {
      return { do: 'halt', why: 'not-run', place, at };
    }
    if (item.cell.own !== undefined) return { do: 'halt', why: 'own', place, at };
    if (reading.platform && !reading.reads) return { do: 'halt', why: 'platform', place, at };
    if (reading.clones) return { do: 'halt', why: 'clone', place, at };
    // A wait that Run all started and that ended before any cell after
    // it ran gave up, or was answered by something else: the cell after
    // it would act for a wait that is no longer there. Once a cell after
    // a wait ran, the wait's end is what that cell was for.
    const fresh: number[] = [];
    for (let back = at - 1; back >= 0; back -= 1) {
      const before = all.items[back];
      if (before === undefined || before.kind !== 'cell') continue;
      if (!before.cell.waits) break;
      fresh.push(before.cell.place);
    }
    const ended = fresh.find((waiting) => {
      const waited = attemptOf(all, view, waiting);
      return (
        all.waits.includes(waiting) &&
        waited !== undefined &&
        !isOpen(waited) &&
        !all.passed.includes(`wait:${String(waiting)}`)
      );
    });
    if (ended !== undefined) return { do: 'halt', why: 'wait-ended', place: ended, at };
    if (reading.command.kind === 'crash') return { do: 'halt', why: 'crash', place, at };
    if (reading.command.kind === 'call' && openCalls(view.run) >= OPEN_CALLS_MOST) {
      return { do: 'halt', why: 'calls-open', place, at };
    }
    return { do: 'run', place, at };
  }
  return { do: 'done', at };
}

/**
 * Run all after its reader pressed Continue at a stop: it goes on from
 * the cell after the one it stood at, and a cell that was passed is not
 * come back to. A stop on an outcome nobody saw is not gone on from:
 * that cell is its reader's to settle first. A stop on the calls that
 * are open passes nothing: the cell it stood at is tried again.
 *
 * @example continued(all, { do: 'halt', why: 'own', place: 2, at: 4 });
 */
export function continued(all: RunAll, halt: Extract<Step, { do: 'halt' }>): RunAll {
  if (halt.why === 'unknown') return all;
  if (halt.why === 'calls-open') return { ...all, at: halt.at };
  const mark =
    halt.why === 'wait-ended'
      ? `wait:${String(halt.place)}`
      : all.items[halt.at]?.kind === 'due'
        ? `due:${String(halt.at)}`
        : `cell:${String(halt.place)}`;
  return { ...all, at: halt.at, passed: [...all.passed, mark] };
}

/** The words a stop of Run all is told in. */
export function haltWords(why: Halt): string {
  switch (why) {
    case 'manual-done':
      return 'This cell finished. Continue when you are ready.';
    case 'ambiguous':
      return 'An earlier attempt of this command has an unknown outcome. Check it before running by hand, or skip this copy.';
    case 'waits':
      return 'This call waits. Look that it has reached its wait, then go on.';
    case 'own':
      return 'This cell is yours to run. Run it or pass it, then go on.';
    case 'platform':
      return 'This cell acts on the platform, for the whole plane. Run it yourself or pass it, then go on.';
    case 'clone':
      return 'This cell brings a repository into a namespace. Run it yourself or pass it, then go on.';
    case 'crash':
      return 'This cell ends a process without warning. Run the cell yourself or pass it to go on.';
    case 'not-run':
      return 'A notebook does not run this cell. Pass it to go on.';
    case 'stopped':
      return 'This cell was stopped before dispatch.';
    case 'failed':
      return 'This cell failed.';
    case 'refused':
      return 'This cell was refused.';
    case 'unknown':
      return 'The outcome of this cell was not seen. Settle it before Run all goes on.';
    case 'wait-ended':
      return 'This call ended before the cells after it ran: it gave up its wait, or something else answered it.';
    case 'empty-answer':
      return 'This call answered nothing, where the notebook shows an answer.';
    case 'calls-open':
      return `Three calls of this window are open, the most it follows at once. Stop one, then go on.`;
  }
}

/** The cells of a text, by their places. */
export function cellsByPlace(parts: readonly NotebookPart[]): Map<number, NotebookCell> {
  const cells = new Map<number, NotebookCell>();
  for (const part of parts) if (part.kind === 'cell') cells.set(part.place, part);
  return cells;
}

/**
 * The first cell that differs between two texts of one notebook, by
 * its place. Cells below it may still match after an edit.
 *
 * @returns The place, or undefined where every cell of both is the same.
 * @example firstChangedCell('```\n$ cernanto ls\n```', '```\n$ cernanto ls -q\n```'); // 0
 */
export function firstChangedCell(before: string, after: string): number | undefined {
  const one = notebookParts(before).filter((part) => part.kind === 'cell');
  const other = notebookParts(after).filter((part) => part.kind === 'cell');
  const length = Math.max(one.length, other.length);
  for (let place = 0; place < length; place += 1) {
    if (
      one[place]?.command !== other[place]?.command ||
      one[place]?.own !== other[place]?.own ||
      one[place]?.waits !== other[place]?.waits
    )
      return place;
  }
  return undefined;
}

/** Where a cell of a text stands in the text an edit made of it: its
 * place there, or nothing for a cell that is gone or whose command
 * changed. */
export type PlaceMap = (place: number) => number | undefined;

/** A cell was added at a place: the cells from there on stand one further. */
export function placesWithOneAdded(at: number): PlaceMap {
  return (place) => (place < at ? place : place + 1);
}

/** The cell at a place was taken out: the cells after it stand one nearer. */
export function placesWithOneRemoved(at: number): PlaceMap {
  return (place) => (place === at ? undefined : place < at ? place : place - 1);
}

/** The command of the cell at a place changed: what it showed is of another command. */
export function placesWithOneChanged(at: number): PlaceMap {
  return (place) => (place === at ? undefined : place);
}

/**
 * Match commands through a raw edit or undo. Repeated commands keep their
 * order only when the same number remain. Otherwise there is no safe way
 * to infer which copy was inserted or removed.
 *
 * @example placesAfterEdit(before, after)(0)
 */
export function placesAfterEdit(
  before: readonly NotebookPart[],
  after: readonly NotebookPart[],
): PlaceMap {
  function occurrences(parts: readonly NotebookPart[]): Map<string, number[]> {
    const byCommand = new Map<string, number[]>();
    for (const part of parts) {
      if (part.kind !== 'cell') continue;
      const key = JSON.stringify([part.command, part.own, part.waits]);
      const places = byCommand.get(key) ?? [];
      places.push(part.place);
      byCommand.set(key, places);
    }
    return byCommand;
  }
  const next = occurrences(after);
  const moves = new Map<number, number>();
  for (const [key, places] of occurrences(before)) {
    const matches = next.get(key);
    if (matches?.length !== places.length) continue;
    for (const [index, place] of places.entries()) {
      const to = matches[index];
      if (to !== undefined) moves.set(place, to);
    }
  }
  return (place) => moves.get(place);
}
