// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// What narrows a screen rides in its address, after the `#`: the
// list's filter and its text, the view and the order of the Overview's
// table, an agent's tab, the call that is open. A link pasted into a
// ticket opens the same screen for a colleague.

export const LIST_FILTERS = ['active', 'failed', 'waiting', 'drafts'] as const;
export type ListFilter = (typeof LIST_FILTERS)[number];

export const TABLE_VIEWS = ['not-ready', 'not-verified', 'restarted', 'most-cost'] as const;
export type TableView = (typeof TABLE_VIEWS)[number];

// An agent's tabs in the order they stand: what it does, what a person
// gives it, what the compile made of it.
export const AGENT_TABS = ['trace', 'calls', 'source', 'settings', 'contract', 'code'] as const;
export type AgentTab = (typeof AGENT_TABS)[number];

/** The folder of a package's tests, as an address names it to open its first file. */
export const TESTS_FOLDER = 'tests/';

/** What narrows the list of agents, and the table of them on the
 * Overview: the two read one shape, each the words that are its own. */
export interface AgentsSearch {
  filter?: ListFilter;
  q?: string;
  view?: TableView;
  sort?: string;
  status?: string;
}

/** What an agent's screen shows. */
export interface AgentSearch extends AgentsSearch {
  tab?: AgentTab;
  call?: string;
  calls?: 'running' | 'failed';
  /** The file shown in the Compiled tab, or a folder ending in `/` for its first file. */
  file?: string;
  /** A line of the file shown, brought to the middle. */
  line?: number;
  /** The version shown, where it is not the one that serves. */
  version?: number;
  /** A text searched in the conversation that is open. */
  find?: string;
}

function oneOf<T extends string>(value: unknown, among: readonly T[]): T | undefined {
  return typeof value === 'string' && (among as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

function put<K extends string, V>(key: K, value: V | undefined): Partial<Record<K, V>> {
  return value === undefined ? {} : ({ [key]: value } as Record<K, V>);
}

/** Reads the list's part of an address, leaving out what it does not know. */
export function agentsSearch(said: object): AgentsSearch {
  const search = said as Record<string, unknown>;
  return {
    ...put('filter', oneOf(search['filter'], LIST_FILTERS)),
    ...put('q', text(search['q'])),
    ...put('view', oneOf(search['view'], TABLE_VIEWS)),
    ...put('sort', text(search['sort'])),
    ...put('status', text(search['status'])),
  };
}

/** What a notebook's address carries after its name. */
export interface NotebookSearch {
  /** The heading the notebook opens at, by its anchor. */
  at?: string;
}

/** The parts of the Settings screen, by the words an address names them
 * after the screen: `/settings/auth`. */
export const SETTINGS_PARTS = [
  'plane',
  'you',
  'assistant',
  'decisions',
  'tokens',
  'config',
  'auth',
  'repository',
  'export',
  'planes',
  'about',
] as const;
export type SettingsPart = (typeof SETTINGS_PARTS)[number];

/** A word of an address read as text, whatever the address's reader made of it: `2024` is a heading too. */
function word(value: unknown): string | undefined {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? text(String(value))
    : undefined;
}

/** Reads a notebook's part of an address. */
export function notebookSearch(said: object): NotebookSearch {
  return { ...put('at', word((said as Record<string, unknown>)['at'])) };
}

/** The part of the Settings screen that an address names after the screen, where it names one. */
export function settingsPart(said: unknown): SettingsPart | undefined {
  return oneOf(said, SETTINGS_PARTS);
}

/**
 * Reads an agent's part of an address. An address made while the
 * contract and the tests were readings of the Compiled tab still leads to
 * them: `reading=functions` opens the Contract tab, and `reading=tests`
 * the first file of the tests.
 */
export function agentSearch(said: object): AgentSearch {
  const search = said as Record<string, unknown>;
  const version = Number(search['version']);
  const line = Number(search['line']);
  const reading = oneOf(search['reading'], ['tests', 'functions'] as const);
  return {
    ...agentsSearch(search),
    ...put('tab', reading === 'functions' ? 'contract' : oneOf(search['tab'], AGENT_TABS)),
    ...put('call', text(search['call'])),
    ...put('calls', oneOf(search['calls'], ['running', 'failed'] as const)),
    ...put('file', text(search['file']) ?? (reading === 'tests' ? TESTS_FOLDER : undefined)),
    ...put('line', Number.isInteger(line) && line > 0 ? line : undefined),
    ...put('version', Number.isInteger(version) && version > 0 ? version : undefined),
    ...put('find', text(search['find'])),
  };
}

/**
 * What the Map shows: what is chosen on it. An agent is chosen by its
 * id; with `uses` beside it, the connection to what it uses; with
 * `servedBy`, an interface's line to an agent that implements it; with
 * `implements`, the document it implements; with `part`, its tests, and
 * beside that part `uses` names what its tests use, an agent or a small
 * thing. A call that is open is the call that is chosen, over what it
 * was opened from. The Map holds no tab of
 * an agent's own page: an agent is written in the Map's column, and
 * everything else of it is its page. `prefix` names the prefixes the
 * Map is narrowed to, joined by commas: it stands whatever is chosen,
 * as the filter does.
 */
export interface MapSearch {
  filter?: ListFilter;
  prefix?: string;
  call?: string;
  agent?: string;
  uses?: string;
  servedBy?: string;
  implements?: string;
  part?: 'tests';
}

/** Reads the Map's part of an address, leaving out what it does not know. */
export function mapSearch(said: object): MapSearch {
  const search = said as Record<string, unknown>;
  const agent = text(search['agent']);
  // The filter that is pressed stands whatever is chosen; a call may be
  // chosen by itself.
  const always = {
    ...put('filter', oneOf(search['filter'], LIST_FILTERS)),
    ...put('prefix', text(search['prefix'])),
    ...put('call', text(search['call'])),
  };
  if (agent === undefined) return always;
  const uses = text(search['uses']);
  if (oneOf(search['part'], ['tests'] as const) !== undefined) {
    return { ...always, agent, part: 'tests', ...put('uses', uses) };
  }
  const servedBy = uses === undefined ? text(search['servedBy']) : undefined;
  const whole = uses === undefined && servedBy === undefined;
  return {
    ...always,
    agent,
    ...put('uses', uses),
    ...put('servedBy', servedBy),
    ...put('implements', whole ? text(search['implements']) : undefined),
  };
}

/** A change of an address: a key set to `undefined` leaves the address. */
export type Patch<T> = { [K in keyof T]?: T[K] | undefined };

/** What an address holds once a change is laid over it. */
export function patched<T extends object>(previous: T, patch: Patch<T>): T {
  return Object.fromEntries(
    Object.entries({ ...previous, ...patch }).filter(([, value]) => value !== undefined),
  ) as T;
}

/**
 * Whether the reader still stands at the address they stood at when
 * this was asked. What a press asks of the plane may be answered a
 * while later, a call's record read, an install, a removal; an answer
 * that then takes the reader somewhere, or fills what they see, does
 * so only while they stand where they pressed: once they went
 * elsewhere, they are where they chose to be.
 *
 * @param read - Reads the address as it is now; the window's own where none is given.
 */
export function standingHere(read: () => string = () => window.location.href): () => boolean {
  const asked = read();
  return () => read() === asked;
}
