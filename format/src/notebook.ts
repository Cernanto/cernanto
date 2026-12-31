// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// A NOTEBOOK IS A WALKTHROUGH THAT RUNS: a markdown file of text and
// commands under the folder `notebooks/` of a workspace, which the web
// UI shows as cells. What a notebook is called, where its files lie,
// what one exact state of it is, how a line of it is read into the
// command a page runs, and how its text falls into text and cells are
// one rule each, here, so that the cli, the web UI and the plane's
// keeper of notebooks say the same of the same file.

import { agentSelection } from './agent-selection.js';
import type { AgentSelection } from './agent-selection.js';
import type { ParameterReading } from './card-reader.js';
import { callFileSteps, givenFile } from './call-arguments.js';
import type { GivenFile } from './call-arguments.js';
import { CLI_COMMANDS, CLI_OPTIONS } from './cli-commands.gen.js';
import {
  AGENT_PATH_PATTERN,
  isPlatformAgent,
  NAMESPACE_FORM,
  NAMESPACE_PATTERN,
  PLATFORM_NAMESPACE,
} from './naming.js';
import { addInlineOption, inlineFlag, inlineSource } from './inline-source.js';
import type { InlineOptions, InlineSource } from './inline-source.js';
import { readWalkthrough } from './walkthrough.js';
import type { WalkthroughStep } from './walkthrough.js';

/** The folder of a workspace that holds its notebooks. */
export const NOTEBOOKS_FOLDER = 'notebooks';

/** Where a notebook comes from: the release's own, or the plane's. */
export type NotebookOrigin = 'release' | 'namespace';

/** What a notebook's name is, in the words every refusal of one that is
 * none ends with. */
export const NOTEBOOK_NAME_FORM =
  'lowercase letters and digits with single hyphens inside, in parts joined by /';

/**
 * The path of a notebook's text from its workspace's root.
 *
 * @param name - The notebook's name.
 * @returns The path.
 * @example notebookPath('team/returns'); // => 'notebooks/team/returns.md'
 */
export function notebookPath(name: string): string {
  return `${NOTEBOOKS_FOLDER}/${name}.md`;
}

/** Workspace folder beside this Markdown document, including the trailing slash. */
export function notebookFolder(name: string): string {
  const path = notebookPath(name);
  return path.slice(0, path.lastIndexOf('/') + 1);
}

/**
 * The words that refuse a text that is no notebook's name, or nothing
 * for one that is: an agent's id is written the same way.
 *
 * @param name - What was given as a name.
 * @returns The refusal, or undefined.
 * @example notebookNameTrouble('Sandbox'); // => '"Sandbox" is no notebook\'s name: ...'
 */
export function notebookNameTrouble(name: string): string | undefined {
  if (!AGENT_PATH_PATTERN.test(name)) {
    return `"${name}" is no notebook's name: ${NOTEBOOK_NAME_FORM}`;
  }
  return undefined;
}

/**
 * The notebook a path names, where it names one: a Markdown file with a valid
 * notebook name under `notebooks/`.
 *
 * @param path - A path from a workspace's root.
 * @returns The notebook's name, or undefined.
 * @example notebookOfPath('notebooks/team/returns.md'); // => 'team/returns'
 * @example notebookOfPath('notebooks/sandbox.files/notes.md'); // => undefined
 */
export function notebookOfPath(path: string): string | undefined {
  const under = `${NOTEBOOKS_FOLDER}/`;
  if (!path.startsWith(under) || !path.endsWith('.md') || path.endsWith('.cern.md')) {
    return undefined;
  }
  const name = path.slice(under.length, -'.md'.length);
  return AGENT_PATH_PATTERN.test(name) ? name : undefined;
}

/** An ordinary data file anywhere under notebooks/, independent of any notebook. */
export function workspaceFileTrouble(path: string): string | undefined {
  if (
    !path.startsWith('notebooks/') ||
    /[\\:\p{Cc}]/u.test(path) ||
    path.split('/').some((part) => !part || part.startsWith('.') || /[. ]$/.test(part))
  ) {
    return 'Choose a plain file path under notebooks/.';
  }
  if (/\.cern(?:\.md)?$/i.test(path) || notebookOfPath(path) !== undefined) {
    return 'This path is reserved for a notebook or an agent.';
  }
  return undefined;
}

/**
 * A notebook's title: the text of its first heading.
 *
 * @param text - The notebook's text.
 * @returns The title, or undefined for a text with no heading.
 * @example notebookTitle('# The sandbox\n\nA company to try things on.\n'); // => 'The sandbox'
 */
export function notebookTitle(text: string): string | undefined {
  for (const line of text.split('\n')) {
    const title = /^#{1,6}(\s[\s\S]*)$/.exec(line)?.[1]?.trim();
    if (title) return title;
  }
  return undefined;
}

/**
 * What a notebook shows: the first paragraph under its title, its lines
 * joined by one space, 240 characters at the most. The plane's keeper
 * of notebooks tells a notebook's description by the same rule.
 *
 * @param text - The notebook's text.
 * @returns The description, or undefined for a text with no such paragraph.
 * @example notebookDescription('# The sandbox\n\nA company to try\nthings on.\n\nMore.\n'); // => 'A company to try things on.'
 */
export function notebookDescription(text: string): string | undefined {
  const lines = text.split('\n');
  let at = lines.findIndex((line) => /^#{1,6}\s/.test(line));
  if (at === -1) return undefined;
  at += 1;
  while (at < lines.length && (lines[at] ?? '').trim() === '') at += 1;
  const paragraph: string[] = [];
  for (; at < lines.length; at += 1) {
    const line = lines[at] ?? '';
    if (line.trim() === '' || /^#{1,6}\s/.test(line) || /^(?:```|~~~)/.test(line)) break;
    paragraph.push(line.trim());
  }
  const joined = paragraph.join(' ');
  if (joined === '') return undefined;
  return joined.length <= 240 ? joined : `${joined.slice(0, 237)}...`;
}

/** The revision covers the document itself, independent of the inputs of its commands. */
export function notebookRevisionSubject(input: {
  origin: string;
  name: string;
  text: string;
}): string {
  return JSON.stringify({ origin: input.origin, name: input.name, text: input.text });
}

// THE WORDS OF A LINE. A command is split into words as a shell splits
// one, by the rule a README's commands are written under: words are
// parted by white space; a text between single quotes is taken whole; a
// text between double quotes is taken whole, a backslash before `"`,
// `\`, `$` or a back quote standing for that character; outside quotes a
// backslash takes the next character; a `#` where a word would begin
// ends the line. Anything else of a shell, a pipe, a redirection, a
// command in the place of a word, makes the line one that no page runs.

/** A line as its words, or why it has none. */
export type LineWords =
  | {
      words: string[];
      /** The names of the values the line uses, `$NAME` or `${NAME}`. */
      values: string[];
      /** Where each word stands in the line as it is written, its quotes among it. */
      spans: { start: number; end: number }[];
    }
  | {
      /** What the line holds that only a shell reads. */
      shell: string;
    }
  | { trouble: string };

/**
 * Splits a line into its words.
 *
 * @param line - The command as it is written.
 * @param values - The values a `$NAME` stands for; without them a name
 *   stays as it is written.
 * @returns The words, or what keeps the line from having any.
 * @example wordsOfLine('cernanto call desk next --args \'{"a":1}\''); // => { words: ['cernanto', 'call', 'desk', 'next', '--args', '{"a":1}'], values: [] }
 */
export function wordsOfLine(line: string, values?: Readonly<Record<string, string>>): LineWords {
  const words: string[] = [];
  const spans: { start: number; end: number }[] = [];
  const used: string[] = [];
  // The word being read, held where a function that adds to it can reach it.
  const now: { word: string | null; start: number } = { word: null, start: 0 };
  let i = 0;
  const put = (text: string): void => {
    now.word = (now.word ?? '') + text;
  };
  /** Reads a value's name at a `$`. */
  const value = (): void => {
    const named = /^\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))/.exec(
      line.slice(i),
    );
    if (named === null) {
      put('$');
      i += 1;
      return;
    }
    const name = named[1] ?? named[2] ?? '';
    if (!used.includes(name)) used.push(name);
    put(values === undefined ? named[0] : (values[name] ?? ''));
    i += named[0].length;
  };
  while (i < line.length) {
    const c = line.charAt(i);
    if (c === ' ' || c === '\t') {
      if (now.word !== null) {
        words.push(now.word);
        spans.push({ start: now.start, end: i });
        now.word = null;
      }
      i += 1;
      continue;
    }
    if (c === '#' && now.word === null) break;
    if (now.word === null) now.start = i;
    // A multi-line Markdown argument stays on one command line. Read the
    // literal escapes we write in shell dollar-single-quotes, never evaluate it.
    if (c === '$' && line.charAt(i + 1) === "'") {
      i += 2;
      put('');
      while (i < line.length && line.charAt(i) !== "'") {
        const letter = line.charAt(i++);
        if (letter !== '\\') {
          put(letter);
          continue;
        }
        const escaped = line.charAt(i++);
        if (escaped === 'n') put('\n');
        else if (escaped === 't') put('\t');
        else if (escaped === 'r') put('\r');
        else if (escaped === "'" || escaped === '\\') put(escaped);
        else return { trouble: 'unsupported escape inside a dollar-quoted string' };
      }
      if (i >= line.length) return { trouble: 'a dollar-quoted string is not closed' };
      i += 1;
      continue;
    }
    if (c === "'") {
      const end = line.indexOf("'", i + 1);
      if (end < 0) return { trouble: 'a single quote is not closed' };
      put(line.slice(i + 1, end));
      i = end + 1;
      continue;
    }
    if (c === '"') {
      i += 1;
      put('');
      while (i < line.length && line.charAt(i) !== '"') {
        const inside = line.charAt(i);
        if (inside === '\\' && '"\\$`'.includes(line.charAt(i + 1)) && i + 1 < line.length) {
          put(line.charAt(i + 1));
          i += 2;
          continue;
        }
        if (inside === '`') return { shell: 'a command between back quotes' };
        if (inside === '$' && line.charAt(i + 1) === '(') return { shell: 'a command inside $( )' };
        if (inside === '$') {
          value();
          continue;
        }
        put(inside);
        i += 1;
      }
      if (i >= line.length) return { trouble: 'a double quote is not closed' };
      i += 1;
      continue;
    }
    if (c === '\\') {
      put(line.charAt(i + 1));
      i += 2;
      continue;
    }
    if (c === '|') return { shell: 'a pipe' };
    if (c === '&') return { shell: '&' };
    if (c === ';') return { shell: 'a second command after ;' };
    if (c === '<' || c === '>') return { shell: 'a redirection' };
    if (c === '(' || c === ')') return { shell: 'a parenthesis' };
    if (c === '`') return { shell: 'a command between back quotes' };
    if (c === '$' && line.charAt(i + 1) === '(') return { shell: 'a command inside $( )' };
    if (c === '$') {
      value();
      continue;
    }
    put(c);
    i += 1;
  }
  if (now.word !== null) {
    words.push(now.word);
    spans.push({ start: now.start, end: line.length });
  }
  return { words, values: used, spans };
}

/**
 * A word as a line of a shell writes it: as it is where it holds
 * nothing a shell reads, and between single quotes otherwise.
 *
 * @param text - The word.
 * @returns The word, quoted where it must be.
 * @example quotedWord('billing'); // => 'billing'
 * @example quotedWord("it's 5"); // => "'it'\\''s 5'"
 */
export function quotedWord(text: string): string {
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(text)) return text;
  return `'${text.split("'").join("'\\''")}'`;
}

/** One argument of a call as one word of its command gives it. */
export interface CallPair {
  name: string;
  /** Written `name:=<json>`, its value read as JSON; else `name=<value>`. */
  json: boolean;
  /** The value as it is written, its quotes taken off. */
  value: string;
  /** Which word of the line it is. */
  word: number;
}

/** A call's command, read into what a form shows of it. */
export interface CallWords {
  /** The arguments that single words give, in the order of the line. */
  pairs: CallPair[];
  /** The arguments come as one document, by `--args` or `--from`. */
  document: boolean;
  /** The files the command gives, each at its place. */
  files: { place: string; path: string; flag: string }[];
}

/** The options of `call` that take a value, and so own the word after them. */
const CALL_VALUE_OPTIONS: ReadonlySet<string> = new Set(
  Object.entries(CLI_COMMANDS['call']?.options ?? {}).flatMap(([flag, takes]) =>
    takes ? [flag] : [],
  ),
);

/**
 * Reads a call's command into what a form shows of it: the arguments
 * that single words give, whether a document gives them, and the files.
 * Nothing where the line is not read whole: one that leans on a shell,
 * that uses a value, or that is no call.
 *
 * @param line - The command as it is written.
 * @returns What the command gives, or undefined for a line a form does not read.
 * @example callWordsOf('cernanto call desk/orders refund orderId=A-1 amount:=29')?.pairs.length; // => 2
 */
export function callWordsOf(line: string): CallWords | undefined {
  const read = wordsOfLine(line);
  if (!('words' in read) || read.values.length > 0) return undefined;
  if (read.words[0] !== 'cernanto' || read.words[1] !== 'call') return undefined;
  const out: CallWords = { pairs: [], document: false, files: [] };
  let positional = 0;
  for (let at = 2; at < read.words.length; at += 1) {
    const word = read.words[at] ?? '';
    if (word.startsWith('-') && word !== '-') {
      const equals = word.startsWith('--') ? word.indexOf('=') : -1;
      const flag = equals === -1 ? word : word.slice(0, equals);
      const takes = CALL_VALUE_OPTIONS.has(flag);
      const given = equals !== -1 ? word.slice(equals + 1) : takes ? read.words[at + 1] : undefined;
      if (takes && equals === -1) at += 1;
      if (flag === '--args' || flag === '--from') out.document = true;
      if (flag === '--file' && given !== undefined) {
        const cut = given.indexOf('=');
        if (cut > 0)
          out.files.push({ place: given.slice(0, cut), path: given.slice(cut + 1), flag });
      }
      continue;
    }
    positional += 1;
    // The agent and the function come first; every word after them is a pair.
    if (positional <= 2) continue;
    const pair = /^([^=:]+)(:?=)(.*)$/s.exec(word);
    if (pair === null) return undefined;
    out.pairs.push({ name: pair[1] ?? '', json: pair[2] === ':=', value: pair[3] ?? '', word: at });
  }
  return out;
}

/**
 * A call's command with one argument written anew: the one word that
 * gives it is written again in the form it had, and every other word
 * stays as it was. An argument that no word gives is added at the end.
 * An empty value takes the argument's word out.
 *
 * @param line - The command as it is written.
 * @param name - The argument's name.
 * @param value - Its value, as a reader types it.
 * @returns The command with the change, or undefined where it cannot be made on one word.
 * @example withCallPair('cernanto call desk/orders refund amount:=29', 'amount', '31'); // => 'cernanto call desk/orders refund amount:=31'
 */
export function withCallPair(line: string, name: string, value: string): string | undefined {
  const read = wordsOfLine(line);
  const call = callWordsOf(line);
  if (!('words' in read) || call === undefined) return undefined;
  const given = call.pairs.filter((pair) => pair.name === name);
  if (given.length > 1) return undefined;
  const [one] = given;
  if (one === undefined) {
    if (value === '') return line;
    return `${line.trimEnd()} ${quotedWord(`${name}=${value}`)}`;
  }
  const span = read.spans[one.word];
  if (span === undefined) return undefined;
  if (value === '') {
    // The word goes with the space before it.
    return (line.slice(0, span.start).trimEnd() + line.slice(span.end)).trimEnd();
  }
  const written = quotedWord(`${name}${one.json ? ':=' : '='}${value}`);
  return line.slice(0, span.start) + written + line.slice(span.end);
}

/** Locate switches by parsed word boundaries so quoted paths and equals signs survive edits. */
function fileSpans(
  read: Extract<LineWords, { words: string[] }>,
): { place: string; path: string; start: number; end: number }[] {
  const files = [];
  for (let i = 2; i < read.words.length; i++) {
    const first = read.spans[i];
    const word = read.words[i] ?? '';
    const flag = word.split('=', 1)[0] ?? '';
    if (!first || !CALL_VALUE_OPTIONS.has(flag)) continue;
    const value = word === flag ? read.words[++i] : word.slice(flag.length + 1);
    const last = read.spans[i];
    if (!last || !value) continue;
    const span = { start: first.start, end: last.end };
    if (flag === '--from') files.push({ ...span, place: '', path: value });
    if (flag === '--file') files.push({ ...span, ...givenFile(value) });
  }
  return files;
}

/** Place a record before any files that fill its children. Empty place denotes --from. */
export function withCallFile(
  line: string,
  place: string,
  path: string,
  parameters?: ParameterReading[],
): string {
  const read = wordsOfLine(line);
  if (!('words' in read)) return line;
  const option =
    place === '' ? `--from ${quotedWord(path)}` : `--file ${quotedWord(`${place}=${path}`)}`;
  const command = commandOfLine(line);
  const fn = command.kind === 'call' ? command.fn : 'the call';
  const steps = (name: string): readonly string[] =>
    name === '' ? [] : callFileSteps(name, parameters, fn);
  const parent = steps(place);
  const child = fileSpans(read).find((file) => {
    if (!file.place) return false;
    const at = steps(file.place);
    return parent.length < at.length && parent.every((step, index) => at[index] === step);
  });
  if (child) return line.slice(0, child.start) + option + ' ' + line.slice(child.start);
  const end = read.spans.at(-1)?.end ?? line.length;
  return `${line.slice(0, end)} ${option}${line.slice(end)}`;
}

/** Remove one reference and close any gap it leaves in an attachment list. */
export function withoutCallFile(line: string, place: string, path: string): string {
  const read = wordsOfLine(line);
  if (!('words' in read)) return line;
  const files = fileSpans(read);
  const selected = files.find((f) => f.place === place && f.path === path);
  if (!selected) return line;
  const item = /^(.+)\.(\d+)$/.exec(place);
  let result = line;
  for (const file of files.reverse()) {
    if (file === selected) {
      result = result.slice(0, file.start).trimEnd() + result.slice(file.end);
    } else if (item?.[1] !== undefined && file.place.startsWith(item[1] + '.')) {
      const index = file.place.slice(item[1].length + 1);
      if (/^\d+$/.test(index) && Number(index) > Number(item[2])) {
        const value = quotedWord(`${item[1]}.${String(Number(index) - 1)}=${file.path}`);
        result = result.slice(0, file.start) + '--file ' + value + result.slice(file.end);
      }
    }
  }
  return result;
}

/**
 * Whether a command of a walkthrough is a cell of a notebook: its first
 * word is `cernanto`. Any other line of a block is text.
 *
 * @param command - The command as it is written.
 * @returns Whether a page shows it as a cell.
 * @example isNotebookCell('cernanto call desk next'); // => true
 * @example isNotebookCell('curl -s localhost:8080'); // => false
 */
export function isNotebookCell(command: string): boolean {
  return /^cernanto(?:\s|$)/.test(command);
}

// THE COMMAND OF A CELL. A page runs a `cernanto` command itself, by the
// operations of the gateway's document, and reads the command's words
// by the cli's own table of its commands and their options. A command
// the page does not run, and an option it does not read, are refused in
// words and never guessed at.

/** The commands of the cli that a notebook's page runs. */
export const NOTEBOOK_COMMANDS: readonly string[] = [
  'deploy',
  'compile',
  'call',
  'crash',
  'trace',
  'source',
  'contract',
  'map',
  'ls',
  'compiled',
  'tests',
  'config',
  'git clone',
];

/** The options a page reads beside a command's own: each changes what a
 * terminal prints, and a cell draws its result its own way. */
const DRAWING_OPTIONS: Readonly<Record<string, readonly string[]>> = {
  deploy: ['-q', '--quiet', '--utc', '-o', '--output'],
  compile: ['-q', '--quiet', '--utc', '-o', '--output'],
  call: ['-q', '--quiet', '-d', '--details', '--debug', '-o', '--output'],
  crash: [],
  trace: ['-d', '--details', '--debug', '-o', '--output'],
  source: ['-o', '--output'],
  contract: ['-o', '--output'],
  map: ['-o', '--output'],
  ls: ['-o', '--output', '--no-headers', '-w', '--watch'],
  compiled: ['-o', '--output'],
  tests: ['-o', '--output'],
  config: [],
  'git clone': [],
};

/** The commands that need a folder, a file or a terminal of the
 * person's own machine. */
const OF_A_TERMINAL = new Set([
  'dev',
  'login',
  'context',
  'skill',
  'completion',
  'ui',
  'registry publish',
  'registry get',
  'registry login',
]);

/** A notebook compiles a single source. It cannot read a terminal workspace. */
export interface NotebookSource extends InlineSource {
  switches?: { recompile?: boolean; newContract?: boolean; noVerify?: boolean; failFast?: boolean };
}

/** What a cell asks of the plane, read off its command. */
export type NotebookCommand =
  | { kind: 'deploy'; targets: string[]; inline?: NotebookSource; namespace?: string }
  | { kind: 'compile'; targets: string[]; inline: NotebookSource; namespace?: string }
  | { kind: 'crash'; agent: string; namespace?: string }
  | {
      kind: 'call';
      agent: string;
      fn: string;
      pairs: string[];
      args?: string;
      from?: string;
      files: GivenFile[];
      /** For a module's function: the agent to run it inside. */
      in?: string;
      namespace?: string;
    }
  | {
      kind: 'trace';
      /** An agent's id, for its latest call, or a call's id. */
      subject: string;
      namespace?: string;
    }
  | ({ kind: 'map'; namespace?: string } & AgentSelection)
  | ({ kind: 'ls'; namespace?: string } & AgentSelection)
  | {
      kind: 'source' | 'contract' | 'compiled' | 'tests';
      agent: string;
      namespace?: string;
    }
  | {
      kind: 'config';
      agent: string;
      /** A setting's name, where the command names one. */
      setting?: string;
      /** The value the command sets it to, as it is written. */
      value?: string;
      namespace?: string;
    }
  | {
      /** A repository connected to a namespace, with what it holds deployed. */
      kind: 'clone';
      /** The repository's address, as the command writes it. */
      address: string;
      /** The branch to be on, where the command names one. */
      branch?: string;
      /** The namespace follows the repository: it never writes it. */
      follow: boolean;
      /** The namespace to bring the repository into. A clone is the one
       * command of a cell that may name another namespace than the
       * page's: with none it acts in the page's own. */
      namespace?: string;
    }
  | { kind: 'refused'; why: string };

function refused(why: string): NotebookCommand {
  return { kind: 'refused', why };
}

/** The words after the program's name, read by a command's options:
 * each option the command has with the value written for it, and the
 * words that are no option's. */
function readOptions(
  rest: readonly string[],
  known: Readonly<Record<string, boolean>>,
  verb: string,
): { options: [string, string | undefined][]; positional: string[] } | { why: string } {
  const options: [string, string | undefined][] = [];
  const positional: string[] = [];
  for (let at = 0; at < rest.length; at += 1) {
    const word = rest[at] ?? '';
    if (word === '--') {
      positional.push(...rest.slice(at + 1));
      break;
    }
    if (!word.startsWith('-') || word === '-') {
      positional.push(word);
      continue;
    }
    const equals = word.startsWith('--') ? word.indexOf('=') : -1;
    const flag = equals === -1 ? word : word.slice(0, equals);
    if (!Object.hasOwn(known, flag)) {
      return { why: `The command ${verb} has no option ${flag}.` };
    }
    if (known[flag] !== true) {
      if (equals !== -1) return { why: `The option ${flag} takes no value.` };
      options.push([flag, undefined]);
      continue;
    }
    if (equals !== -1) {
      options.push([flag, word.slice(equals + 1)]);
      continue;
    }
    const next = rest[at + 1];
    if (next === undefined) return { why: `The option ${flag} needs a value after it.` };
    options.push([flag, next]);
    at += 1;
  }
  return { options, positional };
}

/** The words of an agent's id that a cell cannot name, or nothing. */
function agentTrouble(written: string): string | undefined {
  if (AGENT_PATH_PATTERN.test(written)) return undefined;
  if (written.endsWith('/') || written.endsWith('.cern') || written.endsWith('.cern.md')) {
    return `"${written}" is a folder or a file, which a terminal reads: a cell names an agent by its id.`;
  }
  if (written.includes('@')) {
    return `"${written}" names a package of the registry: a cell names an agent by its id.`;
  }
  return `"${written}" is no agent's id.`;
}

/**
 * Reads a cell's command into what the page asks of the plane.
 *
 * @param line - The command as it is written, its first word `cernanto`.
 * @param values - The values a `$NAME` stands for, where the run holds any.
 * @returns What the cell asks, or why the page does not run it.
 * @example commandOfLine('cernanto source examples/basics/counter'); // => { kind: 'source', agent: 'examples/basics/counter' }
 */
export function commandOfLine(
  line: string,
  values?: Readonly<Record<string, string>>,
): NotebookCommand {
  const split = wordsOfLine(line, values);
  if ('shell' in split) {
    return refused(
      `This line holds ${split.shell}, which only a shell reads: a cell is one cernanto command.`,
    );
  }
  if ('trouble' in split) return refused(`This line does not read: ${split.trouble}.`);
  if (values === undefined && split.values.length > 0) {
    return refused(
      `This line uses the value $${split.values[0] ?? ''}, which an earlier line keeps: a cell carries no value.`,
    );
  }
  const missing = values === undefined ? [] : split.values.filter((name) => !(name in values));
  if (missing.length > 0) {
    return refused(
      `This line uses the value $${missing[0] ?? ''}, which no cell of this run made.`,
    );
  }
  const words = split.words;
  if (words[0] !== 'cernanto') return refused('A cell is a cernanto command.');
  let at = 1;
  // The program's own options stand before the command's words.
  while (at < words.length && (words[at] ?? '').startsWith('-')) {
    const word = words[at] ?? '';
    const flag = word.includes('=') ? word.slice(0, word.indexOf('=')) : word;
    if (!Object.hasOwn(CLI_OPTIONS, flag)) return refused(`The cli has no option ${flag}.`);
    if (flag === '--context') {
      return refused(
        'This line names a context, which is another plane: a cell acts on the plane the page is open on.',
      );
    }
    return refused(`A notebook does not read the option ${flag}.`);
  }
  // The command is the longest run of words the cli names one by.
  let verb: string | undefined;
  for (let length = Math.min(3, words.length - at); length >= 1; length -= 1) {
    const named = words.slice(at, at + length).join(' ');
    if (Object.hasOwn(CLI_COMMANDS, named)) {
      verb = named;
      at += length;
      break;
    }
  }
  if (verb === undefined) {
    const first = words[at];
    return refused(
      first === undefined
        ? 'This line names no command of cernanto.'
        : `The cli has no command "${first}" that a notebook reads.`,
    );
  }
  if (!NOTEBOOK_COMMANDS.includes(verb)) {
    const first = verb.split(' ')[0] ?? verb;
    return refused(
      OF_A_TERMINAL.has(verb) || OF_A_TERMINAL.has(first)
        ? `\`cernanto ${verb}\` is a terminal's own: it needs a folder or a file of your own machine.`
        : `A notebook does not run \`cernanto ${verb}\`.`,
    );
  }
  const read = readOptions(words.slice(at), CLI_COMMANDS[verb]?.options ?? {}, verb);
  if ('why' in read) return refused(read.why);
  let namespace: string | undefined;
  const call: { args?: string; from?: string; in?: string; files: GivenFile[] } = { files: [] };
  const clone: { branch?: string; follow: boolean } = { follow: false };
  const fields: InlineOptions = {};
  const switches: NonNullable<NotebookSource['switches']> = {};
  for (const [flag, given] of read.options) {
    if (flag === '-n' || flag === '--namespace') {
      namespace = given ?? '';
      continue;
    }
    if (DRAWING_OPTIONS[verb]?.includes(flag) === true) continue;
    if (verb === 'deploy' || verb === 'compile') {
      const key = inlineFlag(flag);
      if (key && given !== undefined) {
        addInlineOption(fields, key, given);
        continue;
      }
      if (flag === '--recompile') {
        switches.recompile = true;
        continue;
      }
      if (flag === '--new-contract') {
        switches.newContract = true;
        continue;
      }
      if (flag === '--no-verify') {
        switches.noVerify = true;
        continue;
      }
      if (flag === '--fail-fast') {
        switches.failFast = true;
        continue;
      }
    }
    if (verb === 'git clone') {
      if (flag === '--branch' && given !== undefined) {
        clone.branch = given;
        continue;
      }
      if (flag === '--follow') {
        clone.follow = true;
        continue;
      }
      // A login, and how a namespace is kept in sync, are given where a
      // person is: in a terminal, or on the namespace's Git screen.
      return refused(
        `A notebook does not read the option ${flag} of \`cernanto git clone\`: give it in a terminal, or on the Git screen of the namespace.`,
      );
    }
    if (verb === 'call' && given !== undefined) {
      if (flag === '--file') {
        try {
          call.files.push(givenFile(given));
        } catch (error) {
          return refused(`${error instanceof Error ? error.message : String(error)}.`);
        }
        continue;
      }
      if (flag === '--args') {
        call.args = given;
        continue;
      }
      if (flag === '--from') {
        call.from = given;
        continue;
      }
      if (flag === '--in') {
        call.in = given;
        continue;
      }
    }
    return refused(`A notebook does not read the option ${flag} of \`cernanto ${verb}\`.`);
  }
  const named = namespace === undefined ? {} : { namespace };
  const [first, second, ...more] = read.positional;
  switch (verb) {
    case 'compile':
    case 'deploy': {
      try {
        const source = inlineSource(read.positional, fields, true);
        if (source) {
          const inline = Object.keys(switches).length ? { ...source, switches } : source;
          return { kind: verb, targets: read.positional, inline, ...named };
        }
      } catch (error) {
        return refused(error instanceof Error ? error.message : String(error));
      }
      if (verb === 'compile' || Object.keys(switches).length) {
        return refused(
          'To compile in a notebook, give one agent ID and add --instructions or --source.',
        );
      }
      if (read.positional.length === 0) {
        return refused(
          'A deploy that names no agent deploys a whole folder, which a terminal does: a cell names its agents.',
        );
      }
      for (const target of read.positional) {
        const trouble = agentTrouble(target);
        if (trouble !== undefined) return refused(trouble);
        if (isPlatformAgent(target)) {
          return refused(
            `${target} is the platform's own, which comes with the release: a notebook deploys none of it.`,
          );
        }
      }
      return { kind: 'deploy', targets: read.positional, ...named };
    }
    case 'call': {
      if (first === undefined || second === undefined) {
        return refused('A call names an agent and one of its functions.');
      }
      const trouble = agentTrouble(first);
      if (trouble !== undefined) return refused(trouble);
      return {
        kind: 'call',
        agent: first,
        fn: second,
        pairs: more,
        ...(call.args === undefined ? {} : { args: call.args }),
        ...(call.from === undefined ? {} : { from: call.from }),
        files: call.files,
        ...(call.in === undefined ? {} : { in: call.in }),
        ...named,
      };
    }
    case 'trace': {
      if (first === undefined || second !== undefined) {
        return refused('A trace names one agent, or one call.');
      }
      return { kind: 'trace', subject: first, ...named };
    }
    case 'git clone': {
      if (first === undefined || second !== undefined) {
        return refused('A clone names one repository, by its address.');
      }
      if (namespace !== undefined && !NAMESPACE_PATTERN.test(namespace)) {
        return refused(`"${namespace}" is no namespace's name: ${NAMESPACE_FORM}.`);
      }
      if (namespace === PLATFORM_NAMESPACE) {
        return refused("The namespace cernanto is the platform's own and takes no repository.");
      }
      return {
        kind: 'clone',
        address: first,
        ...(clone.branch === undefined ? {} : { branch: clone.branch }),
        follow: clone.follow,
        ...named,
      };
    }
    case 'ls':
    case 'map': {
      try {
        const selection = agentSelection(read.positional);
        if (selection.agent !== undefined) {
          const trouble = agentTrouble(selection.agent);
          if (trouble) return refused(trouble);
        }
        return { kind: verb, ...selection, ...named };
      } catch (error) {
        return refused(error instanceof Error ? error.message : String(error));
      }
    }
    case 'crash':
    case 'source':
    case 'contract':
    case 'compiled':
    case 'tests': {
      if (first === undefined || second !== undefined) {
        return refused(`\`cernanto ${verb}\` names one agent.`);
      }
      const trouble = agentTrouble(first);
      if (trouble !== undefined) return refused(trouble);
      if (verb === 'crash' && isPlatformAgent(first)) {
        return refused(`Cannot crash platform agent "${first}".`);
      }
      return { kind: verb, agent: first, ...named };
    }
    default: {
      if (first === undefined) {
        return refused(
          'A config that names no agent shows the whole configuration: a cell names an agent.',
        );
      }
      if (more.length > 0) return refused('A config names an agent and, at the most, one setting.');
      const trouble = agentTrouble(first);
      if (trouble !== undefined) return refused(trouble);
      if (second === undefined) return { kind: 'config', agent: first, ...named };
      const equals = second.indexOf('=');
      if (equals === 0) return refused(`"${second}" names no setting.`);
      const setting = equals === -1 ? second : second.slice(0, equals);
      if (setting.includes('/')) {
        return refused(
          `A setting's name carries no slash: "${setting}" would name a setting of another agent.`,
        );
      }
      return equals === -1
        ? { kind: 'config', agent: first, setting: second, ...named }
        : {
            kind: 'config',
            agent: first,
            setting: second.slice(0, equals),
            value: second.slice(equals + 1),
            ...named,
          };
    }
  }
}

/**
 * The value a `config` command sets, as its word writes it: JSON where
 * the word reads as JSON (a number, true, false, null, a quoted text, a
 * record), and the plain text otherwise, so `model=o3` needs no quotes
 * and `retention-minutes=60` sets a number. It is the rule the cli
 * reads the same word by.
 *
 * @param word - What stands after the `=`.
 * @returns The value to set.
 * @example configValueOfWord('60'); // => 60
 * @example configValueOfWord('o3'); // => 'o3'
 */
export function configValueOfWord(word: string): unknown {
  try {
    return JSON.parse(word) as unknown;
  } catch {
    return word;
  }
}

/**
 * The agent a cell's command acts on, as it is written, with the agent
 * a module's function runs inside: what a page shows before it sends
 * the cell, and what tells a cell that acts on the platform, for the
 * whole plane.
 *
 * @param command - What a cell asks.
 * @returns The agents' ids, the first the command's own.
 * @example agentsOfCommand({ kind: 'source', agent: 'cernanto/llm' }); // => ['cernanto/llm']
 */
export function agentsOfCommand(command: NotebookCommand): string[] {
  switch (command.kind) {
    case 'compile':
    case 'deploy':
      return command.targets;
    case 'call':
      return command.in === undefined ? [command.agent] : [command.agent, command.in];
    case 'ls':
    case 'map':
      return command.agent === undefined ? [] : [command.agent];
    case 'trace':
      return AGENT_PATH_PATTERN.test(command.subject) ? [command.subject] : [];
    case 'clone':
    case 'refused':
      return [];
    default:
      return [command.agent];
  }
}

/**
 * Whether a cell acts on the platform: it names a platform agent, which
 * is the same agent from every namespace, so what it changes is the
 * plane's.
 *
 * @param command - What a cell asks.
 * @returns Whether the cell acts for the whole plane.
 * @example actsOnThePlatform({ kind: 'config', agent: 'cernanto/decision/model', setting: 'api-key', value: 'x' }); // => true
 */
export function actsOnThePlatform(command: NotebookCommand): boolean {
  return agentsOfCommand(command).some((agent) => isPlatformAgent(agent));
}

/**
 * Whether a cell brings a repository into a namespace: it may make the
 * namespace, and it deploys every agent the repository holds there. It
 * is the one command of a cell that may act in another namespace than
 * the page's.
 *
 * @param command - What a cell asks.
 * @returns Whether the cell is a clone.
 * @example bringsARepository({ kind: 'clone', address: 'https://example.com/a.git', follow: false }); // => true
 */
export function bringsARepository(command: NotebookCommand): boolean {
  return command.kind === 'clone';
}

/**
 * Whether a cell only reads: nothing it asks changes the plane.
 *
 * @param command - What a cell asks.
 * @returns Whether the cell is a reading.
 * @example onlyReads({ kind: 'trace', subject: 'desk/router' }); // => true
 */
export function onlyReads(command: NotebookCommand): boolean {
  if (command.kind === 'config') return command.value === undefined;
  return (
    command.kind === 'trace' ||
    command.kind === 'source' ||
    command.kind === 'contract' ||
    command.kind === 'map' ||
    command.kind === 'ls' ||
    command.kind === 'compiled' ||
    command.kind === 'tests'
  );
}

// THE PARTS OF A NOTEBOOK. A page shows a notebook as its text and its
// cells, in the order of the file. A command whose first word is
// `cernanto` is a cell. Any other command of a block is text, shown in
// its block as it is written, and so is a block that an exercise or a
// new project's files stand in.

/** One cell: a `cernanto` command of a notebook. */
export interface NotebookCell {
  kind: 'cell';
  /** Its place among the notebook's cells, counted from 0. */
  place: number;
  command: string;
  /** The first line of the file the command stands on, counted from 1. */
  line: number;
  /** The last line of it. */
  endLine: number;
  /** Written after a `$ `. */
  prompted: boolean;
  /** It waits while the cells after it run. */
  waits: boolean;
  /** Why the cell is the reader's own to run, where it is. */
  own?: string;
  /** What the command should show. */
  shown?: string;
  /** The fenced block the cell stands in, by the lines of its two fences. */
  block: { line: number; endLine: number };
  /** Whether it is the only command of its block. */
  alone: boolean;
}

/** One part of a notebook, in the order of the file. */
export type NotebookPart =
  | { kind: 'text'; text: string; line: number; endLine: number }
  | NotebookCell
  | {
      /** Lines of a block that are no cell, as they are written. */
      kind: 'code';
      text: string;
      line: number;
      endLine: number;
    }
  | {
      /** Where the answer of a cell that waits is due. */
      kind: 'due';
      note: string;
      line: number;
      /** The place of the cell whose answer is due here. */
      of?: number;
      /** What that answer should show. */
      shown?: string;
    };

/** What stands under the heading of the real form, for a reader. */
const REAL_FORM = 'It needs an account of your own.';

/** The shown lines after the step at `index`, with the index behind them. */
function shownFrom(
  steps: readonly WalkthroughStep[],
  index: number,
): { text: string | undefined; next: number } {
  const lines: string[] = [];
  let next = index + 1;
  for (; next < steps.length; next += 1) {
    const step = steps[next];
    if (step === undefined || step.kind !== 'shown') break;
    lines.push(step.text);
  }
  return { text: lines.length === 0 ? undefined : lines.join('\n'), next };
}

/**
 * A notebook as its parts: its text and its cells, in the order of the
 * file.
 *
 * @param text - The notebook's text.
 * @returns The parts.
 * @example notebookParts('# Counter\n\n```\n$ cernanto call examples/basics/counter next\n1\n```\n').filter((part) => part.kind === 'cell').length; // => 1
 */
export function notebookParts(text: string): NotebookPart[] {
  const read = readWalkthrough(text);
  const lines = text.split('\n');
  const marks = new Set(read.marks);
  const parts: NotebookPart[] = [];
  let place = 0;
  /** The text of the file's lines from one to another, the marks left out. */
  const textBetween = (from: number, to: number): void => {
    const kept: string[] = [];
    for (let line = from; line <= to; line += 1) {
      if (!marks.has(line)) kept.push(lines[line - 1] ?? '');
    }
    if (kept.join('\n').trim() === '') return;
    parts.push({ kind: 'text', text: kept.join('\n'), line: from, endLine: to });
  };
  const blocks = new Map(read.blocks.map((block) => [block.line, block]));
  let at = 1;
  for (const span of read.taken) {
    if (span.line > at) textBetween(at, span.line - 1);
    at = span.endLine + 1;
    const block = blocks.get(span.line);
    // A block that says what the command before it should show is that
    // command's own, and is told with it.
    if (block === undefined) continue;
    const inner = (): string => lines.slice(block.line, block.endLine - 1).join('\n');
    if (block.file !== null || block.workspace !== null || block.exercise) {
      parts.push({ kind: 'code', text: inner(), line: block.line, endLine: block.endLine });
      continue;
    }
    const own = block.manual ?? (block.real ? REAL_FORM : undefined);
    /** The cells of this fenced block that wait and whose answer is not due yet. */
    const waiting: number[] = [];
    let code: { lines: string[]; line: number; endLine: number } | undefined;
    const closeCode = (): void => {
      if (code === undefined) return;
      parts.push({
        kind: 'code',
        text: code.lines.join('\n'),
        line: code.line,
        endLine: code.endLine,
      });
      code = undefined;
    };
    for (let index = 0; index < block.steps.length; index += 1) {
      const step = block.steps[index];
      if (step === undefined) continue;
      if (step.kind === 'command' && isNotebookCell(step.command)) {
        closeCode();
        const shown = shownFrom(block.steps, index);
        parts.push({
          kind: 'cell',
          place,
          command: step.command,
          line: step.startLine,
          endLine: step.endLine,
          prompted: step.prompted,
          waits: step.background,
          ...(own === undefined ? {} : { own }),
          ...(shown.text === undefined ? {} : { shown: shown.text }),
          block: { line: block.line, endLine: block.endLine },
          alone: block.steps.filter((one) => one.kind === 'command').length === 1,
        });
        if (step.background) waiting.push(place);
        place += 1;
        index = shown.next - 1;
        continue;
      }
      if (step.kind === 'await') {
        closeCode();
        const shown = shownFrom(block.steps, index);
        const of = waiting.shift();
        parts.push({
          kind: 'due',
          note: step.note,
          line: step.startLine,
          ...(of === undefined ? {} : { of }),
          ...(shown.text === undefined ? {} : { shown: shown.text }),
        });
        index = shown.next - 1;
        continue;
      }
      // A command that is no cell, and what it should show, are text of
      // their fenced block, as they are written in the file.
      const written = lines.slice(step.startLine - 1, step.endLine);
      if (code === undefined) code = { lines: [], line: step.startLine, endLine: step.endLine };
      code.lines.push(...written);
      code.endLine = step.endLine;
    }
    closeCode();
  }
  if (at <= lines.length) textBetween(at, lines.length);
  return parts;
}

/** Parse a draft once. An incomplete draft has no runnable commands.
 * @param text - The Markdown, including incomplete editor input.
 * @returns The display parts, selectable cells and commands, or a diagnostic.
 * @example parseNotebook(text).error
 */
export function parseNotebook(text: string): {
  parts: NotebookPart[];
  sheet: SheetCell[];
  commands: NotebookCell[];
  error?: string;
} {
  try {
    const parts = notebookParts(text);
    return {
      parts,
      sheet: parts.filter(
        (part): part is SheetCell => part.kind === 'text' || part.kind === 'cell',
      ),
      commands: parts.filter((part): part is NotebookCell => part.kind === 'cell'),
    };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { parts: [], sheet: [], commands: [], error: error.message };
  }
}

/**
 * The cells of a notebook, in the order of the file.
 *
 * @param text - The notebook's text.
 * @returns The cells.
 * @example notebookCells('```\n$ cernanto ls\n```\n').length; // => 1
 */
export function notebookCells(text: string): NotebookCell[] {
  return notebookParts(text).filter((part): part is NotebookCell => part.kind === 'cell');
}

/**
 * A notebook's text with one cell's command written anew, every other
 * byte of the file as it was: the command keeps its place, its prompt
 * and the line after it that says it waits.
 *
 * @param text - The notebook's text.
 * @param cell - The cell, as the text was read.
 * @param command - The command to stand in its place, on one line.
 * @returns The text with the change.
 * @example withCellCommand('```\n$ cernanto ls\n```\n', notebookCells('```\n$ cernanto ls\n```\n')[0]!, 'cernanto ls -q');
 */
export function withCellCommand(text: string, cell: NotebookCell, command: string): string {
  const lines = text.split('\n');
  const first = lines[cell.line - 1] ?? '';
  const indent = cell.prompted ? '$ ' : (/^\s*/.exec(first)?.[0] ?? '');
  // A mark `&` at the command's end says that it waits, and stays.
  const marked = !/&\s*$/.test(lines[cell.endLine - 1] ?? '') ? '' : ' &';
  lines.splice(cell.line - 1, cell.endLine - cell.line + 1, `${indent}${command}${marked}`);
  return lines.join('\n');
}

/**
 * Upgrade switches in previously saved Markdown. Only rewrite parsed command
 * options. Quoted argument values, expected output and prose remain literal.
 */
export function upgradeNotebookInputs(text: string): string {
  const legacy = /^--file-(?:text|json|attachment)(?==|$)/;
  if (!text.includes('--file-')) return text;
  let result = text;
  const parsed = parseNotebook(text);
  if (parsed.error) return text;
  for (const cell of parsed.commands.reverse()) {
    const read = wordsOfLine(cell.command);
    if (!('words' in read) || read.words[1] !== 'call') continue;
    let command = cell.command;
    for (let i = read.words.length - 1; i >= 2; i--) {
      const option = read.words[i] ?? '';
      const match = legacy.exec(option);
      const start = read.spans[i]?.start;
      if (match && start !== undefined && command.startsWith(match[0], start)) {
        command = command.slice(0, start) + '--file' + command.slice(start + match[0].length);
      }
    }
    if (command !== cell.command) result = withCellCommand(result, cell, command);
  }
  return result;
}

/** The heading under which a walkthrough's commands need an account of the reader's own. */
const REAL_FORM_HEADING = /^## The real form\s*$/;

/** One unit of a notebook's text: a block with the marks above it, or a
 * run of lines that is no block, by its first and last lines. */
/** Markers belong to the next fence across blank lines. Leave the
 * separator above the first marker with the surrounding Markdown. */
function blockStart(
  lines: readonly string[],
  marks: ReadonlySet<number>,
  fence: number,
  floor: number,
): number {
  let start = fence;
  for (let at = fence - 1; at >= floor; at--) {
    if (marks.has(at)) start = at;
    else if (lines[at - 1]?.trim()) break;
  }
  return start;
}

interface Unit {
  line: number;
  endLine: number;
}

/**
 * A notebook's text in the units an edit moves: each fenced block, of
 * any kind, with the marks that stand right above it, and each run of
 * lines between two empty lines. A fence is never taken apart.
 */
function unitsOf(lines: readonly string[], marks: ReadonlySet<number>): Unit[] {
  const units: Unit[] = [];
  let open: { char: string; length: number; from: number } | undefined;
  let run: number | undefined;
  const close = (to: number): void => {
    if (run !== undefined) units.push({ line: run, endLine: to });
    run = undefined;
  };
  for (let at = 1; at <= lines.length; at += 1) {
    const line = lines[at - 1] ?? '';
    const fence = /^(`{3,}|~{3,})(.*)$/.exec(line);
    if (open !== undefined) {
      const run_ = fence?.[1] ?? '';
      if (
        fence !== null &&
        run_.startsWith(open.char) &&
        run_.length >= open.length &&
        (fence[2] ?? '').trim() === ''
      ) {
        units.push({ line: open.from, endLine: at });
        open = undefined;
      }
      continue;
    }
    if (fence !== null) {
      close(at - 1);
      const from = blockStart(lines, marks, at, 1);
      // A blank line may already have closed a run containing a marker.
      while (units.length && (units.at(-1)?.line ?? 0) >= from) units.pop();
      const last = units.at(-1);
      if (last && last.endLine >= from) last.endLine = from - 1;
      open = { char: (fence[1] ?? '`').charAt(0), length: (fence[1] ?? '').length, from };
      continue;
    }
    if (line.trim() === '') {
      close(at - 1);
      continue;
    }
    run ??= at;
  }
  if (open !== undefined) units.push({ line: open.from, endLine: lines.length });
  else close(lines.length);
  return units;
}

/**
 * A notebook's text with one cell taken out, every other byte as it
 * was. A cell that is the only command of its block goes with the
 * block and its marks; one of several goes with what it should show,
 * and its fenced block stays.
 *
 * @param text - The notebook's text.
 * @param cell - The cell, as the text was read.
 * @returns The text without it.
 * @example withCellRemoved('a\n\n```\n$ cernanto ls\n```\n', notebookCells('a\n\n```\n$ cernanto ls\n```\n')[0]!); // => 'a\n'
 */
export function withCellRemoved(text: string, cell: NotebookCell): string {
  const lines = text.split('\n');
  const read = readWalkthrough(text);
  if (!cell.alone) {
    const block = read.blocks.find((one) => one.line === cell.block.line);
    const index = block?.steps.findIndex(
      (step) => step.kind === 'command' && step.startLine === cell.line,
    );
    let last = cell.endLine;
    if (block !== undefined && index !== undefined && index !== -1) {
      for (let at = index + 1; at < block.steps.length; at += 1) {
        const step = block.steps[at];
        if (step === undefined || step.kind !== 'shown') break;
        last = step.endLine;
      }
    }
    lines.splice(cell.line - 1, last - cell.line + 1);
    return lines.join('\n');
  }
  const unit = unitsOf(lines, new Set(read.marks)).find(
    (one) => one.line <= cell.block.line && one.endLine >= cell.block.endLine,
  ) ?? { line: cell.block.line, endLine: cell.block.endLine };
  // The empty line that parted the fenced block from what follows goes with it.
  const after =
    (lines[unit.endLine] ?? 'x').trim() === '' && unit.endLine < lines.length - 1 ? 1 : 0;
  lines.splice(unit.line - 1, unit.endLine - unit.line + 1 + after);
  return lines.join('\n');
}

/** A text with some lines laid in after a line, an empty line on each side of them. */
function laidAfter(text: string, afterLine: number, laid: readonly string[]): string {
  const lines = text.split('\n');
  const at = Math.max(0, Math.min(afterLine, lines.length));
  const before = at > 0 && (lines[at - 1] ?? '').trim() !== '' ? [''] : [];
  const next = lines[at];
  const after = next !== undefined && next.trim() !== '' ? [''] : [];
  lines.splice(at, 0, ...before, ...laid, ...after);
  return lines.join('\n');
}

/**
 * A notebook's text with a new command after a line: a block of its
 * own, in the form with `$`.
 *
 * @param text - The notebook's text.
 * @param afterLine - The line it is laid after, counted from 1; 0 for the top.
 * @param command - The command, on one line.
 * @returns The text with the new block.
 * @example withCommandAfter('# A\n', 1, 'cernanto ls');
 */
export function withCommandAfter(text: string, afterLine: number, command: string): string {
  return laidAfter(text, afterLine, ['```', `$ ${command}`, '```']);
}

/**
 * A notebook's text with a new paragraph after a line.
 *
 * @param text - The notebook's text.
 * @param afterLine - The line it is laid after, counted from 1; 0 for the top.
 * @param words - The paragraph.
 * @returns The text with the new paragraph.
 * @example withTextAfter('# A\n', 1, 'What the next cell shows.');
 */
export function withTextAfter(text: string, afterLine: number, words: string): string {
  return laidAfter(text, afterLine, words.split('\n'));
}

/**
 * A notebook's text with the lines of one of its parts written anew.
 *
 * @param text - The notebook's text.
 * @param line - The part's first line, counted from 1.
 * @param endLine - Its last line.
 * @param words - What stands in their place.
 * @returns The text with the change.
 * @example withLines('a\nb\nc', 2, 2, 'B'); // => 'a\nB\nc'
 */
export function withLines(text: string, line: number, endLine: number, words: string): string {
  const lines = text.split('\n');
  lines.splice(line - 1, endLine - line + 1, ...words.split('\n'));
  return lines.join('\n');
}

/**
 * A notebook's text with one cell's block moved past the unit above or
 * below it. A CELL MOVES WITH ITS BLOCK AND ITS BLOCK'S MARKS, so a
 * cell that is the reader's own stays the reader's own where it lands.
 * A block of several commands moves whole. A BLOCK IS NEVER MOVED
 * ACROSS THE HEADING OF THE REAL FORM, under which a command needs an
 * account of the reader's own.
 *
 * @param text - The notebook's text.
 * @param cell - The cell, as the text was read.
 * @param to - Up, or down.
 * @returns The text with the cell's block moved, or a refusal in words.
 * @example withCellMoved(text, cell, 'up');
 */
export function withCellMoved(
  text: string,
  cell: NotebookCell,
  to: 'up' | 'down',
): { text: string } | { refused: string } {
  const lines = text.split('\n');
  const units = unitsOf(lines, new Set(readWalkthrough(text).marks));
  const index = units.findIndex(
    (one) => one.line <= cell.block.line && one.endLine >= cell.block.endLine,
  );
  const own = units[index];
  const other = units[to === 'up' ? index - 1 : index + 1];
  if (own === undefined) return { refused: 'The block of this cell was not found in the text.' };
  if (other === undefined) {
    return {
      refused: to === 'up' ? 'It is the first of the notebook.' : 'It is the last of the notebook.',
    };
  }
  for (let at = other.line; at <= other.endLine; at += 1) {
    if (REAL_FORM_HEADING.test(lines[at - 1] ?? '')) {
      return {
        refused:
          'A block is not moved across the heading "The real form": under it a command needs an account of your own.',
      };
    }
  }
  const [first, second] = to === 'up' ? [other, own] : [own, other];
  const head = lines.slice(0, first.line - 1);
  const a = lines.slice(first.line - 1, first.endLine);
  const gap = lines.slice(first.endLine, second.line - 1);
  const b = lines.slice(second.line - 1, second.endLine);
  const tail = lines.slice(second.endLine);
  return { text: [...head, ...b, ...gap, ...a, ...tail].join('\n') };
}

// THE SHEET OF A NOTEBOOK. A page shows a notebook as one sheet of
// cells, a text or a command, and the acts of a sheet are made on one
// cell at a time: a cell is added above or below another, moved,
// copied, taken out. Each is one change of the file's text, and every
// byte outside what the act touches stays as it was.

/** One cell of a sheet: a text of the notebook, or a command. */
export type SheetCell = Extract<NotebookPart, { kind: 'text' }> | NotebookCell;

/**
 * The cells of a notebook's sheet, in the order of the file: its texts
 * and its commands. The lines of a block that are no command, and the
 * place where a waiting call's answer is due, belong to their block and
 * are no cells.
 *
 * @param text - The notebook's text.
 * @returns The cells.
 * @example sheetCells('# A\n\n```\n$ cernanto ls\n```\n').map((cell) => cell.kind); // => ['text', 'cell']
 */
export function sheetCells(text: string): SheetCell[] {
  return notebookParts(text).filter(
    (part): part is SheetCell => part.kind === 'text' || part.kind === 'cell',
  );
}

/** One stretch of a notebook's text: a text between two blocks, or a
 * block with the marks right above it. */
interface Segment {
  kind: 'text' | 'block';
  line: number;
  endLine: number;
  /** For a block: the line of its opening fence. */
  fence?: number;
}

/** A notebook's text in its stretches: each block that holds commands,
 * with its marks, and each text between two of them, its empty lines at
 * its two ends left out. */
function segmentsOf(text: string): { lines: string[]; segments: Segment[] } {
  const lines = text.split('\n');
  const read = readWalkthrough(text);
  const marks = new Set(read.marks);
  const segments: Segment[] = [];
  const textBetween = (from: number, to: number): void => {
    let first = from;
    let last = to;
    const idle = (at: number): boolean => (lines[at - 1] ?? '').trim() === '' || marks.has(at);
    while (first <= last && idle(first)) first += 1;
    while (last >= first && idle(last)) last -= 1;
    if (first <= last) segments.push({ kind: 'text', line: first, endLine: last });
  };
  let at = 1;
  for (const span of read.taken) {
    const start = blockStart(lines, marks, span.line, at);
    if (start > at) textBetween(at, start - 1);
    segments.push({ kind: 'block', line: start, endLine: span.endLine, fence: span.line });
    at = span.endLine + 1;
  }
  if (at <= lines.length) textBetween(at, lines.length);
  return { lines, segments };
}

/** The stretch a cell stands in. */
function segmentOf(segments: readonly Segment[], cell: SheetCell): Segment | undefined {
  return cell.kind === 'cell'
    ? segments.find((one) => one.kind === 'block' && one.fence === cell.block.line)
    : segments.find(
        (one) => one.kind === 'text' && one.line >= cell.line && one.endLine <= cell.endLine,
      );
}

/** The lines of each command of a block, with what it should show: a
 * command, the place where an answer is due, or a line that is no cell,
 * each with the shown lines after it. */
function groupsOf(text: string, fence: number): { line: number; endLine: number; cell: boolean }[] {
  const block = readWalkthrough(text).blocks.find((one) => one.line === fence);
  const groups: { line: number; endLine: number; cell: boolean }[] = [];
  for (const step of block?.steps ?? []) {
    const last = groups.at(-1);
    if (step.kind === 'shown' && last !== undefined) last.endLine = step.endLine;
    else {
      groups.push({
        line: step.startLine,
        endLine: step.endLine,
        cell: step.kind === 'command' && isNotebookCell(step.command),
      });
    }
  }
  return groups;
}

/** A command as a line of its block writes it. */
function commandLine(command: string, prompted: boolean): string {
  return prompted ? `$ ${command}` : command;
}

/** Lines with an empty line on each side of them where the lines beside them are not empty. */
function spaced(
  before: string | undefined,
  laid: readonly string[],
  after: string | undefined,
): string[] {
  return [
    ...(before !== undefined && before.trim() !== '' ? [''] : []),
    ...laid,
    ...(after !== undefined && after.trim() !== '' ? [''] : []),
  ];
}

/**
 * A notebook's text with a new command beside a cell: above it or
 * below it. Beside a command that stands in a block of several, it is
 * a line of that block; beside any other cell it is a block of its own.
 *
 * @param text - The notebook's text.
 * @param cell - The cell, as the text was read; none for a notebook with no cell.
 * @param where - Above the cell, or below it.
 * @param command - The command, on one line.
 * @param shown - What the command should show, where a copy carries it.
 * @param copied - The execution rules of a copied command.
 * @returns The text with the new command.
 * @example withCommandBeside(text, sheetCells(text)[0], 'below', 'cernanto ls');
 */
export function withCommandBeside(
  text: string,
  cell: SheetCell | undefined,
  where: 'above' | 'below',
  command: string,
  shown?: string,
  copied?: Pick<NotebookCell, 'own' | 'waits'>,
): string {
  const { lines, segments } = segmentsOf(text);
  const line = copied?.waits ? command + ' &' : command;
  const marked = copied?.own;
  const prefix = marked === undefined ? [] : [`<!-- lab manual: ${marked} -->`, ''];
  const extra = shown === undefined ? [] : shown.split('\n');
  if (cell === undefined) {
    const laid = [...prefix, '```', `$ ${line}`, ...extra, '```'];
    return [...lines, ...spaced(lines.at(-1), laid, undefined)].join('\n');
  }
  if (cell.kind === 'cell' && !cell.alone) {
    const group = groupsOf(text, cell.block.line).find((one) => one.line === cell.line);
    const at = where === 'above' ? cell.line - 1 : (group?.endLine ?? cell.endLine);
    if (marked !== undefined && marked !== cell.own) {
      // A manual command cannot inherit the permissions of its destination block.
      const separate = [...prefix, '```', `$ ${line}`, ...extra, '```'].join('\n');
      return withTextBeside(text, cell, where, separate);
    }
    lines.splice(at, 0, commandLine(line, cell.prompted), ...extra);
    return lines.join('\n');
  }
  const segment = segmentOf(segments, cell);
  if (segment === undefined) return text;
  const at = where === 'above' ? segment.line - 1 : segment.endLine;
  const laid = [...prefix, '```', `$ ${line}`, ...extra, '```'];
  lines.splice(at, 0, ...spaced(lines[at - 1], laid, lines[at]));
  return lines.join('\n');
}

/**
 * A notebook's text with a new text beside a cell: above it or below
 * it. A text stands in no block, so beside a command in the middle of a
 * block of several that block is parted there, and each part keeps the
 * block's marks.
 *
 * @param text - The notebook's text.
 * @param cell - The cell, as the text was read; none for a notebook with no cell.
 * @param where - Above the cell, or below it.
 * @param words - The text, as markdown.
 * @returns The text with the new text.
 * @example withTextBeside(text, sheetCells(text)[0], 'below', 'What the next cell shows.');
 */
export function withTextBeside(
  text: string,
  cell: SheetCell | undefined,
  where: 'above' | 'below',
  words: string,
): string {
  const { lines, segments } = segmentsOf(text);
  const laid = words.split('\n');
  if (cell === undefined) return [...lines, ...spaced(lines.at(-1), laid, undefined)].join('\n');
  const segment = segmentOf(segments, cell);
  if (segment === undefined) return text;
  if (cell.kind === 'cell' && !cell.alone) {
    const groups = groupsOf(text, cell.block.line);
    const index = groups.findIndex((one) => one.line === cell.line);
    const group = groups[index];
    const edge = where === 'above' ? index === 0 : index === groups.length - 1;
    if (group !== undefined && !edge) {
      // A block is parted after the line the text follows: its closing
      // fence, the text, and its marks and opening fence again.
      const after = where === 'above' ? group.line - 1 : group.endLine;
      const fence = segment.fence ?? segment.line;
      const opening = lines.slice(segment.line - 1, fence);
      const closing = lines[segment.endLine - 1] ?? '```';
      lines.splice(after, 0, closing, '', ...laid, '', ...opening);
      return lines.join('\n');
    }
  }
  const at = where === 'above' ? segment.line - 1 : segment.endLine;
  lines.splice(at, 0, ...spaced(lines[at - 1], laid, lines[at]));
  return lines.join('\n');
}

/**
 * A notebook's text with one cell taken out: a command as
 * `withCellRemoved` takes one out, a text with the empty line that
 * parted it from what follows.
 *
 * @param text - The notebook's text.
 * @param cell - The cell, as the text was read.
 * @returns The text without it.
 * @example withSheetCellRemoved(text, sheetCells(text)[0]);
 */
export function withSheetCellRemoved(text: string, cell: SheetCell): string {
  if (cell.kind === 'cell') return withCellRemoved(text, cell);
  const { lines, segments } = segmentsOf(text);
  const segment = segmentOf(segments, cell);
  if (segment === undefined) return text;
  const after =
    (lines[segment.endLine] ?? 'x').trim() === '' && segment.endLine < lines.length - 1 ? 1 : 0;
  lines.splice(segment.line - 1, segment.endLine - segment.line + 1 + after);
  return lines.join('\n');
}

/**
 * A notebook's text with one cell moved past the cell above or below
 * it. A command in a block of several changes places with the command
 * beside it; at its block's edge, and for every other cell, the cell's
 * whole stretch, a text or a block with its marks, changes places with
 * the stretch beside it. A BLOCK IS NEVER MOVED ACROSS THE HEADING OF
 * THE REAL FORM.
 *
 * @param text - The notebook's text.
 * @param cell - The cell, as the text was read.
 * @param to - Up, or down.
 * @returns The text with the cell moved, and where each line of the text before stands in it; or a refusal in words.
 * @example withSheetCellMoved(text, sheetCells(text)[1], 'up');
 */
export function withSheetCellMoved(
  text: string,
  cell: SheetCell,
  to: 'up' | 'down',
): { text: string; lineAfter: (line: number) => number } | { refused: string } {
  const { lines, segments } = segmentsOf(text);
  /** Two stretches of lines change places, the lines between them staying where they are. */
  const swapped = (
    first: { line: number; endLine: number },
    second: { line: number; endLine: number },
  ): { text: string; lineAfter: (line: number) => number } => ({
    text: [
      ...lines.slice(0, first.line - 1),
      ...lines.slice(second.line - 1, second.endLine),
      ...lines.slice(first.endLine, second.line - 1),
      ...lines.slice(first.line - 1, first.endLine),
      ...lines.slice(second.endLine),
    ].join('\n'),
    lineAfter: (line) => {
      if (line < first.line || line > second.endLine) return line;
      if (line <= first.endLine) return line + (second.endLine - first.endLine);
      if (line >= second.line) return line - (second.line - first.line);
      return line + (second.endLine - second.line) - (first.endLine - first.line);
    },
  });
  if (cell.kind === 'cell' && !cell.alone) {
    // The cell beside it in its block: a line that is no cell, and the
    // place where an answer is due, stay where they are.
    const groups = groupsOf(text, cell.block.line);
    const index = groups.findIndex((one) => one.line === cell.line);
    const own = groups[index];
    const beside = to === 'up' ? groups.slice(0, index).reverse() : groups.slice(index + 1);
    const other = beside.find((one) => one.cell);
    if (own !== undefined && other !== undefined) {
      return to === 'up' ? swapped(other, own) : swapped(own, other);
    }
  }
  const at = segments.findIndex((one) => one === segmentOf(segments, cell));
  const own = segments[at];
  const other = segments[to === 'up' ? at - 1 : at + 1];
  if (own === undefined) return { refused: 'This cell was not found in the text.' };
  if (other === undefined) {
    return {
      refused: to === 'up' ? 'It is the first of the notebook.' : 'It is the last of the notebook.',
    };
  }
  for (
    let line = Math.min(own.line, other.line);
    line <= Math.max(own.endLine, other.endLine);
    line += 1
  ) {
    if (REAL_FORM_HEADING.test(lines[line - 1] ?? '')) {
      return {
        refused:
          'A cell is not moved across the heading "The real form": under it a command needs an account of your own.',
      };
    }
  }
  return to === 'up' ? swapped(other, own) : swapped(own, other);
}

/**
 * A notebook's text with one text cell written anew, the marks that
 * stand in its lines kept where they are.
 *
 * @param text - The notebook's text.
 * @param cell - The text cell, as the text was read.
 * @param words - What stands in its place, as markdown.
 * @returns The text with the change.
 * @example withTextCell(text, sheetCells(text)[0], '# A new title');
 */
export function withTextCell(
  text: string,
  cell: Extract<NotebookPart, { kind: 'text' }>,
  words: string,
): string {
  const { lines, segments } = segmentsOf(text);
  const segment = segmentOf(segments, cell);
  if (segment === undefined) return text;
  lines.splice(segment.line - 1, segment.endLine - segment.line + 1, ...words.split('\n'));
  return lines.join('\n');
}

/**
 * The words of a text cell as its file writes them, to be edited: the
 * lines of its stretch, its empty lines at its two ends left out.
 *
 * @param text - The notebook's text.
 * @param cell - The text cell, as the text was read.
 * @returns The lines, joined.
 * @example textCellWords('# A\n\nWords.\n', sheetCells('# A\n\nWords.\n')[0]); // => '# A\n\nWords.'
 */
export function textCellWords(text: string, cell: Extract<NotebookPart, { kind: 'text' }>): string {
  const { lines, segments } = segmentsOf(text);
  const segment = segmentOf(segments, cell);
  return segment === undefined
    ? cell.text
    : lines.slice(segment.line - 1, segment.endLine).join('\n');
}
