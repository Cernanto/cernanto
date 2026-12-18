// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type {
  GitCloneResult,
  GitDiffResult,
  GitLogCommit,
  GitNotebookLine,
  GitPlanLine,
  GitPlanResult,
  GitRemote,
  GitStatus,
} from '../gateway/types.gen.js';

// What the Git screen says, read off the plane's answers. Every
// function here turns an answer into words or into a drawing's parts,
// and asks nothing: the screens ask, and these say.

/** A commit as a line shows it: its first seven signs. */
export function shortCommit(commit: string | undefined): string {
  return (commit ?? '').slice(0, 7);
}

/** A repository's own name: the last part of its place. A place that
 * is a folder is written as the plane's own system writes a path, so
 * its parts are told at either sign. */
export function repositoryName(place: string | undefined): string {
  const parts = (place ?? '').split(/[\\/]/).filter((part) => part !== '');
  return (parts[parts.length - 1] ?? '').replace(/\.git$/, '');
}

/** The branch, the tag or the commit a namespace is at, in a word. */
export function standsOn(of: Pick<GitStatus, 'branch' | 'stands'>): string {
  if (of.branch !== undefined) return of.branch;
  if (of.stands !== undefined) return of.stands.tag ?? shortCommit(of.stands.commit);
  return '';
}

/** Whether a namespace has a repository, by its status. */
export function isConnected(status: GitStatus | undefined): boolean {
  return status?.connected === true;
}

/**
 * What the namespace's control in the bar says under the namespace's
 * name: the branch, or the tag or the commit it stands at, and how many
 * agents and notebooks wait to be pulled. Nothing for a namespace with
 * no repository.
 * @param status - The namespace's status.
 * @returns The two parts of the line, or nothing.
 * @example barLine(status); // { on: 'main', toPull: 3 }
 */
export function barLine(status: GitStatus | undefined): { on: string; toPull: number } | undefined {
  if (status === undefined || status.connected !== true) return undefined;
  return { on: standsOn(status), toPull: toPullCount(status) };
}

// A NOTEBOOK IS COUNTED AS AN AGENT IS. Every figure the screens show of
// what is not committed and of what waits to be pulled is one of these
// two, so the bar, the rail, the Pull button and the Changes view never
// say two numbers of one namespace.

/** How many things are not committed: the agents and the notebooks. */
export function notCommittedCount(status: GitStatus | undefined): number {
  return (status?.notCommitted?.length ?? 0) + (status?.notebooks?.notCommitted.length ?? 0);
}

/** How many things wait to be pulled: the agents and the notebooks. */
export function toPullCount(status: GitStatus | undefined): number {
  return (status?.toPull?.length ?? 0) + (status?.notebooks?.toPull.length ?? 0);
}

/**
 * Which of the two readings of changes the Changes view asks for: what
 * was changed here, and what the repository holds. One that is changed
 * in both places is read in both, and a notebook is read as an agent is,
 * so a namespace where a notebook alone waits to be pulled still shows
 * what the pull would bring.
 * @param status - The namespace's status.
 * @returns Whether each reading is asked for.
 * @example changesToRead(status); // { here: false, there: true }
 */
export function changesToRead(status: GitStatus): { here: boolean; there: boolean } {
  const both = (status.inBoth?.length ?? 0) + (status.notebooks?.inBoth.length ?? 0);
  return {
    here: notCommittedCount(status) + both > 0,
    there: toPullCount(status) + both > 0,
  };
}

/**
 * How many things of a repository a clone did not bring into the
 * namespace: the agents that still wait to be pulled once it ended, each
 * of which the act's own lines told with its reason, and the notebooks
 * whose line was not made.
 * @param result - The clone's answer.
 * @returns The count, 0 for a clone that brought everything.
 * @example cloneLeft(result); // 1
 */
export function cloneLeft(result: GitCloneResult): number {
  return (
    (result.status.toPull?.length ?? 0) +
    result.notebooks.filter((line) => line.done !== true).length
  );
}

/** The count on the rail's button: what is not committed, the agents
 * and the notebooks. */
export function railCount(status: GitStatus | undefined): number {
  return status?.connected === true ? notCommittedCount(status) : 0;
}

// A NAMESPACE'S NOTEBOOKS ARE CARRIED WITH ITS AGENTS. A status tells
// where each one stands, by the agents' own words, and the Changes view
// lists them in a group of their own under the agents'.

/** One notebook of the Changes view: its name and where it stands. */
export interface NotebookStanding {
  name: string;
  /** Not committed, to pull, or changed both here and in the repository. */
  group: 'notCommitted' | 'toPull' | 'inBoth';
  /** `new`, `changed` or `removed`, where the group says one. */
  change?: string;
}

/**
 * The notebooks a status lists: the ones that are not committed, then
 * the ones to pull, then the ones in both.
 * @param status - The namespace's status.
 * @returns The notebooks, in the order the list has them.
 * @example notebooksOf(status)[0]; // { name: 'refunds', group: 'notCommitted', change: 'changed' }
 */
export function notebooksOf(status: GitStatus | undefined): NotebookStanding[] {
  const standing = status?.notebooks;
  if (standing === undefined) return [];
  return [
    ...standing.notCommitted.map((one) => ({
      name: one.name,
      group: 'notCommitted' as const,
      change: one.change,
    })),
    ...standing.toPull.map((one) => ({
      name: one.name,
      group: 'toPull' as const,
      change: one.change,
    })),
    ...standing.inBoth.map((name) => ({ name, group: 'inBoth' as const })),
  ];
}

/** The name of a notebook's block among the blocks: its group and its
 * name, told apart from an agent of the same words. */
export function notebookKey(group: NotebookStanding['group'], name: string): string {
  return `notebook:${group}:${name}`;
}

/**
 * Whether an agent is not committed: changed, added or removed here
 * since the commit the namespace is level with, an agent that is
 * changed in the repository too among them. The one word the agents
 * list says of git.
 * @param status - The namespace's status.
 * @param agentId - The agent, as the namespace writes it.
 * @returns True where the agent is not committed.
 * @example notCommitted(status, 'payments/recovery'); // true
 */
export function notCommitted(status: GitStatus | undefined, agentId: string): boolean {
  if (status?.connected !== true) return false;
  return (
    (status.notCommitted ?? []).some((one) => one.agentId === agentId) ||
    (status.inBoth ?? []).includes(agentId)
  );
}

/**
 * Where one agent stands against the repository, as the line at the
 * head of its Source tab says it. Nothing for a namespace with no
 * repository, and nothing before a commit was reached.
 * @param status - The namespace's status.
 * @param agentId - The agent, as the namespace writes it.
 * @returns The line, or nothing.
 * @example standingOf(status, 'payments/recovery'); // 'level with 2d8101e'
 */
export function standingOf(status: GitStatus | undefined, agentId: string): string | undefined {
  if (status?.connected !== true) return undefined;
  if ((status.inBoth ?? []).includes(agentId)) return 'changed here and in the repository';
  if ((status.notCommitted ?? []).some((one) => one.agentId === agentId)) return 'not committed';
  if ((status.toPull ?? []).some((one) => one.agentId === agentId)) return 'to pull';
  const level = shortCommit(status.level?.commit);
  return level === '' ? undefined : `level with ${level}`;
}

/**
 * THE THREE ANSWERS of a namespace: the commit it is level with,
 * whether anything was changed here, and whether what was landed has
 * started.
 * @param status - The status.
 * @returns The three, as a screen says them.
 * @example threeAnswers(status).commit; // 'at 57f7c69'
 */
export function threeAnswers(status: GitStatus): {
  commit: string;
  changed: string;
  started: string;
  starting: boolean;
} {
  const changed = status.notCommitted?.length ?? 0;
  const starting = status.ready === false && (status.starting?.length ?? 0) > 0;
  return {
    commit:
      status.level === undefined
        ? 'at no commit'
        : status.clean === true
          ? `level with ${shortCommit(status.level.commit)}`
          : `at ${shortCommit(status.level.commit)}`,
    changed: `${String(changed)} not committed`,
    started: starting ? `starting: ${(status.starting ?? []).join(', ')}` : 'ready',
    starting,
  };
}

/** How the namespace stands to its branch, in the head's first words. */
export function standingWords(status: GitStatus): string {
  if (status.stands !== undefined) return `stands at ${standsOn(status)}`;
  return `${status.writes === false ? 'follows ' : ''}${standsOn(status)}`;
}

/**
 * When the repository last answered the plane: the later of the last
 * act that asked it, a fetch among them, and of the last look of a
 * namespace that is kept in sync. What the screen shows of the
 * repository is as fresh as that moment.
 * @param status - The namespace's status.
 * @returns The moment, an ISO date and time, or nothing where it was never asked.
 * @example fetchedAt(status); // '2026-12-06T20:13:00.000Z'
 */
export function fetchedAt(status: GitStatus): string | undefined {
  const moments = [status.fetched?.at, status.sync?.heard].filter(
    (moment): moment is string => moment !== undefined,
  );
  if (moments.length === 0) return undefined;
  return moments.reduce((latest, moment) =>
    Date.parse(moment) > Date.parse(latest) ? moment : latest,
  );
}

/** How often the plane looks, as a person says it. */
export function intervalWords(seconds: number): string {
  if (seconds === 0) return 'no timer';
  if (seconds % 3600 === 0) return `a look every ${String(seconds / 3600)} h`;
  if (seconds % 60 === 0) return `a look every ${String(seconds / 60)} min`;
  return `a look every ${String(seconds)} s`;
}

/** What a plan would do, counted in words. */
export function planCount(
  lines: readonly GitPlanLine[],
  notebooks: readonly GitNotebookLine[] = [],
): string {
  const writes = notebooks.filter((line) => line.does === 'write').length;
  const skips = notebooks.filter((line) => line.does === 'leave').length;
  const land = lines.filter((line) => line.does === 'land').length;
  const remove = [...lines, ...notebooks].filter((line) => line.does === 'remove').length;
  const left = lines.filter((line) => line.does === 'leave').length;
  const parts = [
    ...(land > 0 ? [`${String(land)} to deploy`] : []),
    ...(writes ? [`${String(writes)} to write`] : []),
    ...(remove > 0 ? [`${String(remove)} to remove`] : []),
    ...(skips ? [`${String(skips)} left unchanged`] : []),
    ...(left > 0 ? [`${String(left)} left as ${left === 1 ? 'it runs' : 'they run'}`] : []),
  ];
  return parts.length === 0 ? 'Nothing changes' : parts.join(', ');
}

/** The removals of a plan: each needs a tick of its own. */
export function removalsOf(plan: GitPlanResult | undefined): string[] {
  return (plan?.lines ?? []).filter((line) => line.does === 'remove').map((line) => line.agentId);
}

/** Whether a namespace commits: it writes its repository and is on a branch. */
export function commits(status: GitStatus): boolean {
  return status.writes !== false && status.branch !== undefined;
}

/** The repository's commit that `Ours` and `Theirs` name for an agent:
 * the one its line among the agents apart offers, else the newest the
 * repository answered. */
export function offeredFor(status: GitStatus, agentId: string): string | undefined {
  return (
    (status.apart ?? []).find((one) => one.agentId === agentId)?.offered ?? status.fetched?.commit
  );
}

/**
 * Whether an act has left an agent as it runs: a pull, or a merge. The
 * plane settles an agent that is in both, by `Ours` or by `Theirs`, and
 * compiles one that is not fit to land, only once that happened: until
 * then the status tells of the commit that waits to be pulled.
 * @param status - The namespace's status.
 * @param agentId - The agent, as the namespace writes it.
 * @returns True where an act has left the agent apart.
 * @example leftApart(status, 'payments/reconcile'); // true
 */
export function leftApart(status: GitStatus, agentId: string): boolean {
  return (status.apart ?? []).some((one) => one.agentId === agentId);
}

/** The address of a repository's page at its provider, where its place is a host's. */
export function providerPage(remote: GitRemote | undefined): string | undefined {
  const place = remote?.place;
  if (
    place === undefined ||
    place.startsWith('/') ||
    !/^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?\//i.test(place)
  ) {
    return undefined;
  }
  return `https://${place}`;
}

/** Whether an address carries a login before its host: such an address is never sent. */
export function addressCarriesLogin(address: string): boolean {
  try {
    const url = new URL(address.trim());
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      (url.username !== '' || url.password !== '')
    );
  } catch {
    return false;
  }
}

/**
 * The call an id is of, whatever stands after it: a request's id
 * carries its own part last, and an ask that was raised inside a linked
 * call carries that call's mark after a `~`. An ask is an act's own
 * where the two have the same root.
 * @param id - The id of a call, of a request of it, or of a call linked inside it.
 * @returns The id of the call itself.
 * @example callRoot('cernanto/git:20746:k-0e6c:4d8c~6cc9:4'); // 'cernanto/git:20746:k-0e6c'
 */
export function callRoot(id: string): string {
  const mark = id.indexOf('~');
  const head = mark === -1 ? id : id.slice(0, mark);
  const parts = head.split(':');
  return parts.length === 4 ? parts.slice(0, 3).join(':') : head;
}

/** The words of the login a clone may be given with, by the address:
 * an https address takes a token, or the sign-in of its host; any
 * other server may be a company's own GitHub or GitLab, which run at a
 * host of its own, while Bitbucket's sign-in is `bitbucket.org`'s
 * alone; an ssh address and a folder take none to choose. */
export function loginWays(address: string): { word: string; label: string }[] {
  let host: string;
  try {
    const url = new URL(address.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return [];
    host = url.hostname.toLowerCase();
  } catch {
    return [];
  }
  const token = { word: 'token', label: 'Token' };
  const signIns = [
    { word: 'github', label: 'Sign in with GitHub', host: 'github.com', elsewhere: true },
    { word: 'gitlab', label: 'Sign in with GitLab', host: 'gitlab.com', elsewhere: true },
    { word: 'bitbucket', label: 'Sign in with Bitbucket', host: 'bitbucket.org', elsewhere: false },
  ];
  const own = signIns.find((one) => one.host === host);
  const offered = own !== undefined ? [own] : signIns.filter((one) => one.elsewhere);
  return [token, ...offered.map(({ word, label }) => ({ word, label }))];
}

// THE GRAPH OF THE HISTORY. Each commit names the commits it was made
// on, and the page lists them newest first, a commit before the commits
// it was made on. The drawing is a narrow column of lanes: a dot for
// each commit in its lane, and a line from it to each commit it was
// made on, so where a branch parts and where two join is seen.

/** One row of the drawing: the commit's lane, the lanes that end at its
 * dot from above, the lanes that pass it by, and the lanes its lines
 * leave by below it. */
export interface GraphRow {
  commit: string;
  /** The lane the commit's dot stands in. */
  lane: number;
  /** The lanes that come down from above and end at the dot. */
  into: number[];
  /** The lanes that pass the row, from above to below, each in its place. */
  through: number[];
  /** The lanes that the lines to the commits it was made on leave by, below the dot. */
  out: number[];
  /** How many lanes the row is wide. */
  width: number;
}

/**
 * Lays the commits of a page into lanes.
 * @param commits - The page's commits, newest first, a commit before the commits it was made on.
 * @returns A row for each commit, in the same order.
 * @example graphRows(log.commits)[0]?.lane; // 0
 */
export function graphRows(
  commits: readonly Pick<GitLogCommit, 'commit' | 'parents'>[],
): GraphRow[] {
  // Each lane waits for one commit: the next it will show.
  let lanes: (string | undefined)[] = [];
  const rows: GraphRow[] = [];
  for (const one of commits) {
    const into: number[] = [];
    const through: number[] = [];
    lanes.forEach((waits, at) => {
      if (waits === one.commit) into.push(at);
      else if (waits !== undefined) through.push(at);
    });
    // The commit stands in the first lane that waited for it, and a
    // commit nobody waited for, a branch's newest, in the first free one.
    let lane = into[0] ?? lanes.indexOf(undefined);
    if (lane === -1) lane = lanes.length;
    const next: (string | undefined)[] = lanes.map((waits) =>
      waits === one.commit ? undefined : waits,
    );
    while (next.length <= lane) next.push(undefined);
    const out: number[] = [];
    one.parents.forEach((parent, index) => {
      // A commit that a lane already waits for is joined there.
      let to = next.indexOf(parent);
      if (to === -1) {
        to = index === 0 ? lane : next.indexOf(undefined);
        if (to === -1) to = next.length;
        while (next.length <= to) next.push(undefined);
        next[to] = parent;
      }
      if (!out.includes(to)) out.push(to);
    });
    while (next.length > 0 && next[next.length - 1] === undefined) next.pop();
    rows.push({
      commit: one.commit,
      lane,
      into,
      through,
      out,
      width: Math.max(lanes.length, next.length, lane + 1),
    });
    lanes = next;
  }
  return rows;
}

// A DIFF, AS LINES. The plane answers a diff as git prints one. The
// screen draws it a line at a time, each with its number before and
// after, and leaves out what git prints above the first part of a file:
// the names of the two sides stand in the head of each block.

/** One line of a diff, as the screen draws it. */
export interface DiffRow {
  /** `part`, the line that opens a part of the file; a line that is the
   * same, added or removed; or `note`, a remark of git's own. */
  kind: 'part' | 'same' | 'added' | 'removed' | 'note';
  /** The line's number before the change, where it has one. */
  before?: number;
  /** The line's number after the change, where it has one. */
  after?: number;
  /** The line's text, without the sign git puts before it. */
  text: string;
}

/**
 * Reads a diff into its lines.
 * @param diff - The diff, as git prints it.
 * @returns The lines of its parts, in order.
 * @example diffRows(diff)[1]; // { kind: 'removed', before: 7, text: 'the old line' }
 */
export function diffRows(diff: string): DiffRow[] {
  const rows: DiffRow[] = [];
  let before = 0;
  let after = 0;
  let inPart = false;
  const lines = diff.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  for (const line of lines) {
    const part = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (part !== null) {
      before = Number(part[1]);
      after = Number(part[2]);
      inPart = true;
      rows.push({ kind: 'part', text: line });
      continue;
    }
    if (line.startsWith('diff ')) {
      inPart = false;
      continue;
    }
    if (!inPart) {
      if (line.startsWith('Binary files ')) rows.push({ kind: 'note', text: line });
      continue;
    }
    if (line.startsWith('+')) {
      rows.push({ kind: 'added', after, text: line.slice(1) });
      after += 1;
    } else if (line.startsWith('-')) {
      rows.push({ kind: 'removed', before, text: line.slice(1) });
      before += 1;
    } else if (line.startsWith('\\')) {
      rows.push({ kind: 'note', text: line.slice(1).trim() });
    } else {
      rows.push({ kind: 'same', before, after, text: line.slice(1) });
      before += 1;
      after += 1;
    }
  }
  return rows;
}

/** How many lines a diff adds and removes. */
export function diffCounts(rows: readonly DiffRow[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const row of rows) {
    if (row.kind === 'added') added += 1;
    else if (row.kind === 'removed') removed += 1;
  }
  return { added, removed };
}

// WHAT THE CHANGES VIEW SHOWS, IN ONE LIST. The list column has the four
// groups the cli prints; the main area shows the same agents in the
// same order, each as a block with its change, so nothing is chosen to
// see anything.

/** The groups of the Changes view, in their order. */
export const CHANGE_GROUPS = ['notCommitted', 'toPull', 'inBoth', 'notFit'] as const;
export type ChangeGroup = (typeof CHANGE_GROUPS)[number];

/** A group's name, as the cli prints it. */
export const GROUP_WORDS: Record<ChangeGroup, string> = {
  notCommitted: 'Not committed',
  toPull: 'To pull',
  inBoth: 'In both',
  notFit: 'Not fit to land',
};

/** One side of an agent's change: its diff and the files it names. */
export interface ChangePart {
  /** What the part is of, where a block has two. */
  title?: string;
  diff: string;
  files: { path: string; change: string }[];
}

/** One agent of a group, with what the main area shows of it. */
export interface ChangeBlock {
  /** A block's name among the blocks: its group and its agent. */
  key: string;
  group: ChangeGroup | 'commit';
  /** The agent's id; for a notebook's block, the notebook's name. */
  agentId: string;
  /** A notebook's block: its diff is of the notebook's text. */
  notebook?: true;
  /** `new`, `changed` or `removed`, where the group says one. */
  word?: string;
  /** Why an agent is not fit to land. */
  why?: string;
  parts: ChangePart[];
}

/** The name of a block: its group and its agent. */
export function blockKey(group: ChangeGroup | 'commit', agentId: string): string {
  return `${group}:${agentId}`;
}

function partOf(
  answer: GitDiffResult | undefined,
  agentId: string,
  title?: string,
): ChangePart | undefined {
  const one = answer?.diffs.find((entry) => entry.agentId === agentId);
  if (one === undefined || (one.diff === '' && one.files.length === 0)) return undefined;
  return { ...(title === undefined ? {} : { title }), diff: one.diff, files: one.files };
}

/**
 * The blocks of the Changes view: every agent of the four groups, in
 * the groups' order, each with the diff of its side. An agent that is
 * in both has two parts, what was changed here and what was changed in
 * the repository.
 * @param status - The namespace's status.
 * @param here - What was changed here, as the plane answered it.
 * @param toPull - What waits to be pulled, as the plane answered it.
 * @returns The blocks, in the order the list column has them.
 * @example changeBlocks(status, here, toPull)[0]?.key; // 'notCommitted:payments/recovery'
 */
export function changeBlocks(
  status: GitStatus,
  here: GitDiffResult | undefined,
  toPull: GitDiffResult | undefined,
): ChangeBlock[] {
  const blocks: ChangeBlock[] = [];
  for (const one of status.notCommitted ?? []) {
    const part = partOf(here, one.agentId);
    blocks.push({
      key: blockKey('notCommitted', one.agentId),
      group: 'notCommitted',
      agentId: one.agentId,
      word: one.change,
      parts: part === undefined ? [] : [part],
    });
  }
  for (const one of status.toPull ?? []) {
    const part = partOf(toPull, one.agentId);
    blocks.push({
      key: blockKey('toPull', one.agentId),
      group: 'toPull',
      agentId: one.agentId,
      word: one.change,
      parts: part === undefined ? [] : [part],
    });
  }
  for (const agentId of status.inBoth ?? []) {
    const parts = [
      partOf(here, agentId, 'Changed here'),
      partOf(toPull, agentId, 'Changed in the repository'),
    ].filter((part): part is ChangePart => part !== undefined);
    blocks.push({ key: blockKey('inBoth', agentId), group: 'inBoth', agentId, parts });
  }
  for (const one of status.notFit ?? []) {
    blocks.push({
      key: blockKey('notFit', one.agentId),
      group: 'notFit',
      agentId: one.agentId,
      why: one.why,
      parts: [],
    });
  }
  // The notebooks after the agents, each in the group it stands in.
  const bookPart = (
    answer: GitDiffResult | undefined,
    name: string,
    title?: string,
  ): ChangePart | undefined => {
    const one = answer?.notebooks.find((entry) => entry.name === name);
    if (one === undefined || (one.diff === '' && one.files.length === 0)) return undefined;
    return { ...(title === undefined ? {} : { title }), diff: one.diff, files: one.files };
  };
  for (const book of notebooksOf(status)) {
    const parts =
      book.group === 'inBoth'
        ? [
            bookPart(here, book.name, 'Changed here'),
            bookPart(toPull, book.name, 'Changed in the repository'),
          ]
        : [bookPart(book.group === 'toPull' ? toPull : here, book.name)];
    blocks.push({
      key: notebookKey(book.group, book.name),
      group: book.group,
      agentId: book.name,
      notebook: true,
      ...(book.change === undefined ? {} : { word: book.change }),
      parts: parts.filter((part): part is ChangePart => part !== undefined),
    });
  }
  return blocks;
}

/**
 * The changed agents, notebooks and input files in a commit, each with its diff.
 * @param answer - What the commit changed, as the plane answered it.
 * @returns The blocks, in the answer's order.
 * @example commitBlocks(answer)[0]?.word; // 'changed'
 */
export function commitBlocks(answer: GitDiffResult | undefined): ChangeBlock[] {
  const agents: ChangeBlock[] = (answer?.diffs ?? []).map((one) => ({
    key: blockKey('commit', one.agentId),
    group: 'commit' as const,
    agentId: one.agentId,
    ...(one.change === undefined ? {} : { word: one.change }),
    parts: one.diff === '' && one.files.length === 0 ? [] : [{ diff: one.diff, files: one.files }],
  }));
  for (const entry of answer?.notebooks ?? []) {
    agents.push({
      key: `notebook:commit:${entry.name}`,
      group: 'commit',
      notebook: true,
      agentId: entry.name,
      word: entry.change,
      parts: [{ diff: entry.diff, files: entry.files }],
    });
  }
  return agents;
}

/** How many lines one agent's change adds and removes, over its parts. */
export function blockCounts(block: ChangeBlock): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const part of block.parts) {
    const counts = diffCounts(diffRows(part.diff));
    added += counts.added;
    removed += counts.removed;
  }
  return { added, removed };
}

/** How many agents and notebooks differ between the namespace and its
 * repository: the count on the Changes tab. One that two groups list
 * is one. */
export function changedAgents(status: GitStatus): number {
  return new Set([
    ...(status.notCommitted ?? []).map((one) => one.agentId),
    ...(status.toPull ?? []).map((one) => one.agentId),
    ...(status.inBoth ?? []),
    ...(status.notFit ?? []).map((one) => one.agentId),
    // A notebook counts as an agent does: once, whatever groups list it.
    ...notebooksOf(status).map((one) => `notebook:${one.name}`),
  ]).size;
}

/**
 * Whether the repository's branch is at another commit than the one
 * the namespace is level with, by the last answer of the repository.
 * A commit that changed no agent leaves nothing to pull and the
 * namespace behind all the same: the plane takes no commit of the
 * namespace until a pull has brought it there.
 */
export function behind(status: GitStatus): boolean {
  const fetched = status.fetched?.commit;
  return fetched !== undefined && fetched !== status.level?.commit;
}

/**
 * What the button beside the branch does at a press: it pulls where
 * the namespace is behind its branch or agents wait to be pulled, and
 * the screen can pull; and else it fetches, which asks the repository
 * what is new. An agent that is in both is settled only once a pull
 * has left it as it runs, so the pull is there for it too, with no
 * agent to pull.
 * @param status - The namespace's status.
 * @param canPull - Whether the screen it stands on can make the pull.
 * @returns `pull`, `sync` for a namespace that is kept in sync, or `fetch`.
 * @example remoteAct(status, true); // 'pull'
 */
export function remoteAct(status: GitStatus, canPull: boolean): 'pull' | 'sync' | 'fetch' {
  if (!canPull || status.merging !== undefined) return 'fetch';
  if (toPullCount(status) === 0 && !behind(status)) return 'fetch';
  return status.sync?.policy === 'automated' ? 'sync' : 'pull';
}

/**
 * What a commit of the screen asks for. AN ORDINARY COMMIT NAMES THE
 * AGENTS THAT WERE SHOWN AND TICKED, every one of them and with every
 * line ticked too: an agent that came to be not committed after the
 * list was shown is no part of a commit that its reader never saw it
 * in. The commit of a merge names none: it takes the merge's own.
 * @param message - The commit's message.
 * @param ticked - The ids of the lines that are ticked.
 * @param of - Whether a merge waits, and whether the files that no agent names any more go.
 * @returns The body of the commit's request.
 * @example commitBody('wait ten minutes', ['payments/recovery'], {}); // { message: 'wait ten minutes', agents: ['payments/recovery'] }
 */
export function commitBody(
  message: string,
  ticked: readonly string[],
  of: { merging?: boolean; prune?: boolean; notebooks?: readonly string[] },
): { message: string; agents?: string[]; notebooks?: string[]; prune?: true } {
  return {
    message: message.trim(),
    // The notebooks that were shown and ticked go with the agents that
    // were. The commit of a merge takes none of either by a list.
    ...(of.merging === true ? {} : { agents: [...ticked], notebooks: [...(of.notebooks ?? [])] }),
    ...(of.prune === true ? { prune: true as const } : {}),
  };
}

/** What the Changes view says of a namespace with nothing in its four
 * groups. */
export function calmWords(status: GitStatus): string {
  if (status.level === undefined) return 'The repository holds no commit yet.';
  return `Level with ${shortCommit(status.level.commit)}: nothing is changed here, and nothing waits to be pulled.`;
}

/** What the four groups hold, counted in words: what the Changes view
 * says at its head. Nothing for a namespace where all four are empty. */
export function changesCount(status: GitStatus): string {
  const counts: [number, string][] = [
    [notCommittedCount(status), 'not committed'],
    [toPullCount(status), 'to pull'],
    [(status.inBoth?.length ?? 0) + (status.notebooks?.inBoth.length ?? 0), 'in both'],
    [status.notFit?.length ?? 0, 'not fit to land'],
  ];
  return counts
    .filter(([count]) => count > 0)
    .map(([count, word]) => `${String(count)} ${word}`)
    .join(' · ');
}

/** What the diffs are asked again by: the commits the namespace stands
 * between, and the agents the groups list. */
export function changesStamp(status: GitStatus): string {
  return [
    status.level?.commit ?? '',
    status.fetched?.commit ?? '',
    (status.notCommitted ?? []).map((one) => `${one.agentId}=${one.change}`).join(','),
    (status.toPull ?? []).map((one) => `${one.agentId}=${one.change}`).join(','),
    (status.inBoth ?? []).join(','),
    (status.apart ?? []).map((one) => `${one.agentId}@${one.offered ?? ''}`).join(','),
    notebooksOf(status)
      .map((one) => `${one.group}:${one.name}=${one.change ?? ''}`)
      .join(','),
  ].join('|');
}
