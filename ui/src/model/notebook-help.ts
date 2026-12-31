// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  CLI_COMMANDS,
  INLINE_FLAGS,
  NOTEBOOK_COMMANDS,
  quotedWord,
  SOURCE_TYPES,
  wordsOfLine,
  inlineFlag,
} from '@cernanto/package-format/browser';

import type { FunctionCard } from './contract.js';

// WHAT A CELL OFFERS WHILE ITS COMMAND IS TYPED: what can come next, in
// a list. After `cernanto`, the commands a notebook runs; after a
// command that takes an agent, the agents of the namespace; after an
// agent in a `call`, its functions; after a function, its arguments by
// their names and kinds. IT OFFERS AND DECIDES NOTHING: what stands in
// the cell is the command, and the reader refuses what is wrong in it.

/** One agent the help can offer. */
export interface HelpAgent {
  id: string;
  type?: string | undefined;
  description?: string | undefined;
}

/** One function the help can offer, with what it takes. */
export interface HelpFunction {
  card?: FunctionCard;
  name: string;
  description?: string | undefined;
  parameters: readonly {
    name: string;
    type: string;
    optional: boolean;
    /** How the argument takes a file, where it takes one. */
    items?: boolean | undefined;
    take?: 'bytes' | 'content' | 'attachment' | undefined;
    /** The record it is a field of, where a pair names a field of one of the function's records. */
    under?: string | undefined;
  }[];
}

/** One argument as a contract declares it, for the names a command's pairs can bear. */
export interface DeclaredArgument {
  name: string;
  type: string;
  optional: boolean;
  items?: boolean | undefined;
  take?: 'bytes' | 'content' | 'attachment' | undefined;
  /** The fields of a record, where the argument is one. */
  fields?: readonly DeclaredArgument[] | undefined;
}

/**
 * The names a call's pairs can bear, as the cli's reader lays pairs
 * into a function's arguments: an argument by its name, and a field of
 * a record by its own name where one record alone has a field of that
 * name. Where a name would stand for two things the records are left
 * whole, each given as JSON under its own name.
 *
 * @param declared - The function's arguments, a record with its fields.
 * @returns The names, each with its kind.
 * @example pairNames([{ name: 'filter', type: 'fields', optional: false, fields: [{ name: 'unread', type: 'yes or no', optional: true }] }])[0]?.name; // 'unread'
 */
export function pairNames(declared: readonly DeclaredArgument[]): HelpFunction['parameters'] {
  const whole = declared.map(({ name, type, optional, take, items }) => ({
    name,
    type,
    optional,
    take,
    items,
  }));
  const laid: HelpFunction['parameters'][number][] = [];
  for (const one of declared) {
    if (one.fields === undefined) {
      laid.push({
        name: one.name,
        type: one.type,
        optional: one.optional,
        take: one.take,
        items: one.items,
      });
      continue;
    }
    for (const field of one.fields) {
      laid.push({
        name: field.name,
        type: field.type,
        optional: field.optional || one.optional,
        take: field.take,
        items: field.items,
        under: one.name,
      });
    }
  }
  const names = laid.map((one) => one.name);
  return names.some((name, at) => names.indexOf(name) !== at) ? whole : laid;
}

/** What the help reads its offers from. */
export interface HelpSources {
  agents: readonly HelpAgent[];
  /** An agent's functions, once its contract was read; undefined before. */
  functionsOf: (agent: string) => readonly HelpFunction[] | undefined;
  /** The paths of the workspace files. */
  files: readonly string[];
}

/** One thing offered. */
export interface Offer {
  /** What the list shows. */
  label: string;
  /** What is written in the place of the word being typed. */
  insert: string;
  detail?: string | undefined;
  /** The agent whose picture stands before the offer. */
  agent?: string | undefined;
}

/** What is offered at a place of a command: the offers, and the part of the text they are written over. */
export interface Offers {
  from: number;
  to: number;
  offers: Offer[];
  /** The agent whose contract the offers wait for, where they do. */
  awaits?: string | undefined;
}

const GRANTS = ['--uses', '--implements', '--test-uses', '--mocks'];
const NONE: Offers = { from: 0, to: 0, offers: [] };

/** How many offers a list shows. */
const OFFERS_MOST = Math.max(12, NOTEBOOK_COMMANDS.length);

/** Whether a text matches what was typed: at its start first, anywhere after. */
function ranked<T>(items: readonly T[], typed: string, text: (item: T) => string): T[] {
  const needle = typed.toLowerCase();
  if (needle === '') return [...items];
  const starts = items.filter((item) => text(item).toLowerCase().startsWith(needle));
  const holds = items.filter((item) => {
    const said = text(item).toLowerCase();
    return !said.startsWith(needle) && said.includes(needle);
  });
  return [...starts, ...holds];
}

/**
 * What a cell offers at the caret of its command.
 *
 * @param text - The command as it stands.
 * @param caret - Where the caret is in it.
 * @param sources - What the offers are read from.
 * @returns The offers, and the part of the text one of them is written over.
 * @example offersAt('cernanto ca', 11, sources).offers[0]?.insert; // 'call '
 */
export function offersAt(text: string, caret: number, sources: HelpSources): Offers {
  const before = text.slice(0, caret);
  // Split the completed arguments just as execution will. An unclosed quote
  // means the caret is in a value, even after an apostrophe in another field.
  const from = Math.max(before.lastIndexOf(' '), before.lastIndexOf('\n')) + 1;
  const word = before.slice(from);
  const after = /^\S*/.exec(text.slice(caret))?.[0] ?? '';
  const to = caret + after.length;
  const split = wordsOfLine(before.slice(0, from));
  if (!('words' in split) || /['"]/.test(word)) return NONE;
  const prior = split.words;
  const at = (offers: Offer[], awaits?: string): Offers => ({
    from,
    to,
    offers: offers.slice(0, OFFERS_MOST),
    ...(awaits === undefined ? {} : { awaits }),
  });
  if (prior.length === 0) {
    return 'cernanto'.startsWith(word) && word !== 'cernanto'
      ? at([{ label: 'cernanto', insert: 'cernanto ' }])
      : NONE;
  }
  if (prior[0] !== 'cernanto') return NONE;
  if (prior.length === 1) {
    return at(
      ranked(NOTEBOOK_COMMANDS, word, (verb) => verb).map((verb) => ({
        label: verb,
        insert: `${verb} `,
        detail: CLI_COMMANDS[verb]?.description,
      })),
    );
  }
  const verb = prior[1] ?? '';
  const known = CLI_COMMANDS[verb]?.options ?? {};
  // The words after the verb that are no option's: the agent, the function, the pairs.
  const positional: string[] = [];
  let last: string | undefined;
  const sourceFlags = new Set<string>();
  for (let index = 2; index < prior.length; index += 1) {
    const one = prior[index] ?? '';
    last = one;
    if (one.startsWith('-') && one !== '-') {
      const flag = one.split('=', 1)[0] ?? '';
      if (inlineFlag(flag)) sourceFlags.add(flag);
      if (known[one] === true && !one.includes('=')) {
        index += 1;
        last = index < prior.length ? undefined : one;
      }
      continue;
    }
    positional.push(one);
  }
  // The value of an option that names a file is offered from the workspace.
  if (last !== undefined && verb === 'call' && (last === '--from' || last === '--file')) {
    const equals = last === '--from' ? -1 : word.indexOf('=');
    const lead = last === '--from' ? '' : equals === -1 ? undefined : word.slice(0, equals + 1);
    if (lead === undefined) return NONE;
    const typed = word.slice(lead.length);
    return at(
      ranked(sources.files, typed, (path) => path).map((path) => ({
        label: path.slice(path.lastIndexOf('/') + 1),
        insert: `${quotedWord(lead + path)} `,
        detail: path,
      })),
    );
  }
  const writes = verb === 'compile' || verb === 'deploy';
  const agentOffers = (taken: readonly string[], interfaces = false, prefix = ''): Offer[] =>
    ranked(
      sources.agents.filter(
        (agent) => !taken.includes(agent.id) && (!interfaces || agent.type === 'interface'),
      ),
      word.slice(prefix.length),
      (agent) => agent.id,
    ).map((agent) => ({
      label: agent.id,
      insert: prefix + agent.id + ' ',
      detail: agent.description,
      agent: agent.id,
    }));
  if (verb === 'map' || verb === 'ls') {
    if (word.startsWith('-') || positional.some((path) => !path.endsWith('/'))) return NONE;
    // A command can name any directory, even one shared by every agent or
    // containing a single agent. The full Map's filter skips those rows.
    const counts = new Map<string, number>();
    for (const { id } of sources.agents) {
      for (let end = id.indexOf('/'); end !== -1; end = id.indexOf('/', end + 1)) {
        const path = id.slice(0, end + 1);
        counts.set(path, (counts.get(path) ?? 0) + 1);
      }
    }
    const paths = [...counts.keys()].filter((path) => !positional.includes(path));
    const groups = ranked(paths, word, (path) => path).map((path) => ({
      label: path,
      insert: path + ' ',
      detail: counts.get(path) === 1 ? '1 agent' : String(counts.get(path)) + ' agents',
    }));
    const names = positional.length ? [] : agentOffers([]);
    return at([
      ...names.filter((offer) => offer.label === word),
      ...groups,
      ...names.filter((offer) => offer.label !== word),
    ]);
  }
  if (writes && (last === '--implements' || word.startsWith('--implements='))) {
    return at(
      agentOffers(positional, true, word.startsWith('--implements=') ? '--implements=' : ''),
    );
  }
  if (writes && last === '--type') {
    return at(
      ranked(SOURCE_TYPES, word, (kind) => kind).map((kind) => ({
        label: kind,
        insert: kind + ' ',
      })),
    );
  }
  const source = verb === 'compile' || sourceFlags.size > 0;
  if (
    writes &&
    positional.length === 1 &&
    (word.startsWith('-') || (source && word === '' && !last?.startsWith('-')))
  ) {
    const flags = [
      '--instructions',
      ...Object.keys(INLINE_FLAGS).filter((flag) => flag !== '--instructions'),
    ].filter(
      (flag) =>
        !sourceFlags.has('--source') &&
        (flag !== '--source' || sourceFlags.size === 0) &&
        (!sourceFlags.has(flag) || GRANTS.includes(flag)),
    );
    return at(
      ranked(flags, word, (flag) => flag).map((flag) => ({
        label: flag,
        insert: flag + (flag === '--instructions' || flag === '--source' ? " ''" : ' '),
      })),
    );
  }
  if (word.startsWith('-')) return NONE;
  if (writes && last && GRANTS.includes(last)) return at(agentOffers(positional));
  if (writes && source && positional.length) return NONE;
  if (verb === 'deploy') return at(agentOffers(positional));
  if (!NOTEBOOK_COMMANDS.includes(verb)) return NONE;
  if (positional.length === 0) return at(agentOffers([]));
  if (verb !== 'call') return NONE;
  const agent = positional[0] ?? '';
  const functions = sources.functionsOf(agent);
  if (functions === undefined) return at([], agent);
  if (positional.length === 1) {
    return at(
      ranked(functions, word, (fn) => fn.name).map((fn) => ({
        label: fn.name,
        insert: `${fn.name} `,
        detail: fn.description,
      })),
    );
  }
  const fn = functions.find((one) => one.name === positional[1]);
  if (fn === undefined || word.includes('=')) return NONE;
  const given = new Set(
    positional
      .slice(2)
      .map((pair) => pair.slice(0, pair.search(/:?=/) === -1 ? pair.length : pair.search(/:?=/))),
  );
  return at(
    ranked(
      fn.parameters.filter((parameter) => !given.has(parameter.name)),
      word,
      (parameter) => parameter.name,
    ).map((parameter) => ({
      label: parameter.name,
      insert: `${parameter.name}=`,
      detail: `${parameter.type}${parameter.optional ? ', optional' : ''}`,
    })),
  );
}

/**
 * A command with an offer written in the place of the word being typed.
 *
 * @returns The command, and where the caret stands after it.
 * @example withOffer('cernanto ca', { from: 9, to: 11, offers: [] }, { label: 'call', insert: 'call ' }); // { text: 'cernanto call ', caret: 14 }
 */
export function withOffer(
  text: string,
  at: Pick<Offers, 'from' | 'to'>,
  offer: Offer,
): { text: string; caret: number } {
  const rest = text.slice(at.to);
  // An offer ends with its own space: a space that follows already is not doubled.
  const insert =
    offer.insert.endsWith(' ') && rest.startsWith(' ') ? offer.insert.trimEnd() : offer.insert;
  return {
    text: text.slice(0, at.from) + insert + rest,
    caret: at.from + insert.length - (insert.endsWith(" ''") ? 1 : 0),
  };
}
