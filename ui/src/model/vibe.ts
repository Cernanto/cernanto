// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// What the coding assistant's pane reads of a turn. A turn is one call
// of the plane's vibe agent, and what the coding assistant did in it is
// the call's console lines, in the words the coding assistants'
// interface gives an operator's turn: a tool at its ask, a shell
// command again at its end with what it printed, a file with its
// change, a refusal, and the coding assistant's own words a line at a
// time. This file reads those lines as the three kinds of thing a turn
// is: the work, which folds; the acts, which never fold; and the
// answer.

import type {
  AssistantAbout,
  AssistantCommand,
  AssistantModel,
  AssistantModelsResult,
} from '../gateway/types.gen.js';
import { callMark } from './conversation.js';

/** The agent behind the pane. */
export const VIBE_AGENT = 'cernanto/ui/vibe';

/** The function a turn is a call of, the operation `assistantAsk`'s
 * own name: its record ends a turn read again from the plane. */
export const TURN_FUNCTION = 'assistantAsk';

/** One thing of the work: what the coding assistant read, thought or
 * noted on its way between two acts. */
export interface WorkStep {
  kind: 'read' | 'thought' | 'said' | 'note' | 'failed';
  /** The step in one line, or the words it said. */
  text: string;
  /** What a command that only reads printed. */
  output?: string[];
  /** The line's stamp, the time since the turn began: `+3.4s`. */
  at?: string;
  /** A line of how the turn fares and of nothing it did: how long a
   * tool took, that it still runs, the count of its thinking. It shows
   * where every step is shown, and nowhere else. */
  quiet?: boolean;
}

/** The work between two acts, shown under one line that counts it. */
export interface WorkGroup {
  kind: 'work';
  steps: WorkStep[];
  /** How many of its steps read something. */
  reads: number;
  /** Whether a step of it failed: a group that needs the reader stands open. */
  attention: boolean;
}

/** A shell command that is no mere read, with what it printed. */
export interface CommandAct {
  kind: 'command';
  /** The command as it ran, the flag that names this plane taken off. */
  command: string;
  output: string[];
  /** Its exit code as the line said it; undefined while it runs, and for
   * one that never ended. */
  exit: string | undefined;
  /** A `cernanto` command that carried no flag naming this plane, in a
   * turn whose other commands carried one: it went wherever the
   * reader's own cli points. */
  elsewhere: boolean;
  /** The stamp of the line that told its end, or of its ask while it runs. */
  at?: string;
  /** How long it took, where its end says so: `19.4s`. */
  took?: string;
}

/** A file the coding assistant wrote, changed or removed. */
export interface FileAct {
  kind: 'file';
  verb: 'wrote' | 'changed' | 'removed';
  path: string;
  /** The change's lines, where the coding assistant reports them. */
  diff: string[];
  added: number | undefined;
  removed: number | undefined;
  at?: string;
}

/** A tool the pane cannot tell for a read: it is shown as an act. */
export interface ToolAct {
  kind: 'tool';
  text: string;
  at?: string;
}

/** A step the coding assistant's own check refused. */
export interface Refusal {
  kind: 'refused';
  /** The step, as it was told at its ask. */
  what: string;
  reason: string;
  at?: string;
}

export type TurnItem = WorkGroup | CommandAct | FileAct | ToolAct | Refusal;

/** One item of the coding assistant's plan. */
export interface PlanItem {
  text: string;
  state: 'pending' | 'active' | 'done';
}

/** A turn, read from its lines. */
export interface TurnReading {
  /** The mode the turn runs in, as its first line names it. */
  mode: string | undefined;
  /** The model that serves the turn. */
  model: string | undefined;
  items: TurnItem[];
  /** The plan as the coding assistant last wrote it. */
  plan: PlanItem[];
  /** The words that stand at the end of the lines: the answer, once the
   * turn ended, and the answer as far as it is written while it works. */
  answer: string;
  /** The one thing it is doing now, while it works. */
  now: string | undefined;
  /** A wait that concerns the reader, while it lasts: a limit of the
   * account, or a request asked again. */
  wait: string | undefined;
  /** The session's own first lines, as told: the session and what it
   * loaded. They show where every step is shown. */
  head: string[];
  /** The turn's own last lines, as told: its count at its end. */
  foot: string[];
}

const STAMP = /^\+\d+(?:\.\d+)?s /;

/** The coding assistants' own tools that only read. */
const READ_TOOLS = new Set([
  'read',
  'glob',
  'grep',
  'ls',
  'webfetch',
  'websearch',
  'web_search',
  'toolsearch',
  'skill',
  'notebookread',
  'bashoutput',
  'taskoutput',
]);

/** Their tools that write a file: the file's own block tells the change. */
const WRITE_TOOLS = new Set(['write', 'edit', 'multiedit', 'notebookedit']);

/** Whether a tool is one whose work is the coding assistant's own way
 * of working, told in one line and folded: a sub-agent, its plan, and
 * the tools of its list of tasks, each named from `task` on. */
function workTool(label: string): boolean {
  return label === 'agent' || label === 'todowrite' || label.startsWith('task');
}

/** The lines that tell how the turn fares and start nothing new. */
const QUIET = ['still running ', 'thinking ~', 'compacting context', 'context compacted '];

/** The waits that concern the reader: said in the working line. */
const WAITS = ['api retry ', 'rate limit '];

/** The programs of a shell that only read, format or tell. */
const READ_PROGRAMS = new Set([
  'ls',
  'find',
  'tree',
  'pwd',
  'basename',
  'dirname',
  'realpath',
  'readlink',
  'cat',
  'head',
  'tail',
  'tac',
  'nl',
  'wc',
  'stat',
  'grep',
  'egrep',
  'fgrep',
  'rg',
  'sort',
  'uniq',
  'cut',
  'tr',
  'awk',
  'paste',
  'comm',
  'diff',
  'cmp',
  'jq',
  'echo',
  'printf',
  'env',
  'true',
  'false',
  'test',
  '[',
  'expr',
  'date',
  'sleep',
  'file',
  'strings',
  'od',
  'hexdump',
  'md5',
  'shasum',
  'which',
  'type',
  'cd',
  'sed',
  'git',
]);

/** The cli's verbs that read the plane and change nothing. */
const CLI_READS = new Set([
  'ls',
  'calls',
  'trace',
  'contract',
  'map',
  'compiled',
  'tests',
  'search',
]);

/** What git only reads with. */
const GIT_READS = new Set(['status', 'log', 'diff', 'show', 'branch', 'remote', 'rev-parse']);

/** A command line's words, a quoted stretch one word; undefined where a
 * quote is left open. */
function words(text: string): string[] | undefined {
  const out: string[] = [];
  let word = '';
  let has = false;
  let quote: string | undefined;
  for (let at = 0; at < text.length; at += 1) {
    const ch = text.charAt(at);
    if (quote !== undefined) {
      if (ch === quote) quote = undefined;
      else if (ch === '\\' && quote === '"' && at + 1 < text.length) {
        at += 1;
        word += text.charAt(at);
      } else word += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
    } else if (ch === '\\' && at + 1 < text.length) {
      at += 1;
      word += text.charAt(at);
      has = true;
    } else if (/\s/.test(ch)) {
      if (has || word !== '') out.push(word);
      word = '';
      has = false;
    } else word += ch;
  }
  if (quote !== undefined) return undefined;
  if (has || word !== '') out.push(word);
  return out;
}

/** A command line cut into its simple commands, at the marks that join
 * them outside every quote; undefined where the line holds what this
 * reading cannot tell: a quote left open, a text handed in from the
 * line itself, a command inside a command, or a write into a file. */
function simpleCommands(line: string): string[] | undefined {
  const parts: string[] = [];
  let part = '';
  let quote: string | undefined;
  for (let at = 0; at < line.length; at += 1) {
    const ch = line.charAt(at);
    const next = line.charAt(at + 1);
    if (quote !== undefined) {
      part += ch;
      if (ch === '\\' && quote === '"') {
        part += next;
        at += 1;
      } else if (ch === quote) quote = undefined;
      else if (quote === '"' && (ch === '`' || (ch === '$' && next === '('))) return undefined;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      part += ch;
    } else if (ch === '\\') {
      part += ch + next;
      at += 1;
    } else if (ch === '`' || (ch === '$' && next === '(') || (ch === '<' && next === '<')) {
      return undefined;
    } else if (ch === '>') {
      // A write into a file is an act; what is thrown away, or joined to
      // the other stream, writes nothing.
      const rest = line.slice(at);
      const quiet = /^>>?\s*\/dev\/null\b/.exec(rest) ?? /^>&[12]\b/.exec(rest);
      if (quiet === null) return undefined;
      part = part.replace(/[012&]$/, '');
      at += quiet[0].length - 1;
    } else if (ch === '\n' || ch === ';') {
      parts.push(part);
      part = '';
    } else if ((ch === '&' && next === '&') || (ch === '|' && next === '|')) {
      parts.push(part);
      part = '';
      at += 1;
    } else if (ch === '|') {
      parts.push(part);
      part = '';
    } else if (ch === '&') {
      return undefined;
    } else part += ch;
  }
  if (quote !== undefined) return undefined;
  parts.push(part);
  return parts.map((one) => one.trim()).filter((one) => one !== '');
}

/** What follows the cli's own word in a simple command: its verb and
 * the words after it, the flag that names a plane left out. */
function cliWords(tokens: string[]): string[] {
  const out: string[] = [];
  for (let at = 1; at < tokens.length; at += 1) {
    const token = tokens[at] ?? '';
    if (token === '--context') at += 1;
    else if (!token.startsWith('--context=')) out.push(token);
  }
  return out;
}

/** Whether one simple command only reads. */
function simpleReads(command: string): boolean {
  const tokens = words(command);
  if (tokens === undefined) return false;
  while (tokens.length > 0 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[0] ?? '')) tokens.shift();
  const first = tokens[0];
  if (first === undefined) return true;
  const program = first.split('/').at(-1) ?? first;
  if (program === 'cernanto') {
    const [verb, ...rest] = cliWords(tokens);
    if (verb === undefined) return true;
    if (verb.startsWith('-')) return verb === '--version' || verb === '--help' || verb === '-h';
    if (rest.includes('--help') || rest.includes('-h')) return true;
    if (CLI_READS.has(verb)) return true;
    const plain = rest.filter((word) => !word.startsWith('-'));
    if (verb === 'source') return !rest.some((word) => word === '--to' || word.startsWith('--to='));
    if (verb === 'context') return plain.length === 0;
    if (verb === 'config') return !plain.some((word) => word.includes('='));
    if (verb === 'traces') return plain.length <= 1;
    if (verb === 'auth') return plain.length === 0 || plain[0] === 'list';
    return false;
  }
  if (!READ_PROGRAMS.has(program)) return false;
  if (program === 'sed')
    return !tokens.some((word) => /^-[a-zA-Z]*i/.test(word) || word === '--in-place');
  if (program === 'find') {
    return !tokens.some((word) =>
      ['-delete', '-exec', '-execdir', '-ok', '-fprint'].includes(word),
    );
  }
  if (program === 'git') {
    const verb = tokens.slice(1).find((word) => !word.startsWith('-'));
    return verb !== undefined && GIT_READS.has(verb);
  }
  return true;
}

/**
 * Whether a shell command only reads: every simple command of it is a
 * program that reads, or a verb of the cli that reads. A line this
 * reading cannot tell is an act.
 */
export function readsOnly(command: string): boolean {
  const parts = simpleCommands(command);
  if (parts === undefined || parts.length === 0) return false;
  return parts.every(simpleReads);
}

const FLAG = /(^|[\s;&|(])(cernanto)\s+--context(?:=|\s+)\S+/g;

/** A command as the pane draws it: the flag that names this plane is
 * taken off the cli's commands. */
export function shownCommand(command: string): string {
  return command.replace(FLAG, '$1$2');
}

/** Whether a command runs the cli, and whether every run of it in the
 * command names its plane. */
function cliRuns(command: string): { runs: boolean; flagged: boolean } {
  const all = command.match(/(?:^|[\s;&|(])cernanto(?=\s|$)/g)?.length ?? 0;
  const flagged = command.match(FLAG)?.length ?? 0;
  return { runs: all > 0, flagged: all > 0 && flagged === all };
}

function planItem(text: string): PlanItem | undefined {
  const read = /^\[( |-|x)\] ?(.*)$/.exec(text);
  if (read === null) return undefined;
  const mark = read[1];
  return {
    text: read[2] ?? '',
    state: mark === 'x' ? 'done' : mark === '-' ? 'active' : 'pending',
  };
}

/**
 * Reads a turn from its console lines, in their order. It reads the
 * lines as far as they go, so the same reading serves a turn that
 * still works and one that ended.
 */
export function readTurn(lines: readonly string[]): TurnReading {
  const items: TurnItem[] = [];
  let mode: string | undefined;
  let model: string | undefined;
  let plan: PlanItem[] = [];
  let planOpen = false;
  let planMoment = '';
  let now: string | undefined;
  let wait: string | undefined;
  let saying: string[] = [];
  let command: { lines: string[]; out: string[]; hasOut: boolean; at: string } | undefined;
  let file: FileAct | undefined;
  /** The commands asked of the shell and not told at their end yet,
   * each with the stamp of its ask. */
  const asked: { text: string; at: string }[] = [];
  /** The steps asked and not ended, as their own lines, for a refusal. */
  const asks: string[] = [];
  let bash: { lines: string[]; at: string } | undefined;
  const head: string[] = [];
  const foot: string[] = [];
  /** The lines of how the turn fares that no group of the work took yet. */
  const held: WorkStep[] = [];
  /** The failure told last, whose words may go on over further lines. */
  let failing: WorkStep | undefined;

  const group = (): WorkGroup => {
    const last = items.at(-1);
    if (last?.kind === 'work') return last;
    const made: WorkGroup = { kind: 'work', steps: held.splice(0), reads: 0, attention: false };
    items.push(made);
    return made;
  };
  // A line of how the turn fares starts no group of its own: it joins
  // the work it stands in, or the work that comes next.
  const quietly = (text: string, at: string): void => {
    const step: WorkStep = { kind: 'note', text, at, quiet: true };
    const last = items.at(-1);
    if (last?.kind === 'work') last.steps.push(step);
    else held.push(step);
  };
  const closeBash = (): void => {
    if (bash === undefined) return;
    asked.push({ text: bash.lines.join('\n'), at: bash.at });
    asks.push(`bash ${bash.lines.join('\n')}`);
    bash = undefined;
  };
  const closeCommand = (exit: string | undefined, took?: string): void => {
    if (command === undefined) return;
    const text = command.lines.join('\n');
    const pending = asked.findIndex((one) => one.text === text);
    if (pending >= 0) asked.splice(pending, 1);
    const ask = asks.indexOf(`bash ${text}`);
    if (ask >= 0) asks.splice(ask, 1);
    if (exit === '0' && readsOnly(text)) {
      const work = group();
      work.steps.push({
        kind: 'read',
        text: `$ ${shownCommand(text)}`,
        output: command.out,
        at: command.at,
      });
      work.reads += 1;
    } else {
      items.push({
        kind: 'command',
        command: shownCommand(text),
        output: command.out,
        exit,
        elsewhere: false,
        at: command.at,
        ...(took === undefined ? {} : { took }),
      });
    }
    command = undefined;
    now = undefined;
  };
  const closeFile = (): void => {
    if (file === undefined) return;
    items.push(file);
    file = undefined;
    now = undefined;
  };
  const interim = (): void => {
    if (saying.length === 0) return;
    const text = saying.join('\n').trim();
    saying = [];
    if (text !== '') group().steps.push({ kind: 'said', text });
  };

  for (const raw of lines) {
    const stamped = STAMP.test(raw);
    const line = stamped ? raw.replace(STAMP, '') : raw;
    if (!stamped) {
      // A line of the vibe agent's own, beside the coding assistant's.
      if (line.trim() === '') continue;
      closeBash();
      closeCommand(undefined);
      closeFile();
      interim();
      group().steps.push({ kind: 'note', text: line });
      continue;
    }
    const at = raw.slice(0, raw.indexOf(' '));
    const space = line.indexOf(' ');
    const label = space < 0 ? line : line.slice(0, space);
    const rest = space < 0 ? '' : line.slice(space + 1);

    if (label === 'said') {
      closeBash();
      closeCommand(undefined);
      closeFile();
      planOpen = false;
      wait = undefined;
      saying.push(rest);
      continue;
    }
    if (label === 'out' && command !== undefined) {
      command.out.push(rest);
      command.hasOut = true;
      continue;
    }
    if (label === 'exit' && command !== undefined) {
      // `exit 0`, and `exit 0 after 19.4s` for a command that took long.
      const [code = '', word, took] = rest.split(' ');
      closeCommand(code, word === 'after' ? took : undefined);
      continue;
    }
    if (label === 'diff' && file !== undefined) {
      file.diff.push(rest);
      continue;
    }
    if (label === 'lines' && file !== undefined) {
      const counts = /^\+(\d+) -(\d+)/.exec(rest);
      if (counts !== null) {
        file.added = Number(counts[1]);
        file.removed = Number(counts[2]);
      }
      closeFile();
      continue;
    }
    if (line.startsWith('turn done ')) {
      foot.push(line);
      continue;
    }
    // How the turn fares, and nothing it did: shown where every step is.
    if (QUIET.some((start) => line.startsWith(start)) || / took \d+(?:\.\d+)?s$/.test(line)) {
      quietly(line, at);
      continue;
    }
    if (WAITS.some((start) => line.startsWith(start))) {
      wait = line;
      continue;
    }
    // A further line of a command of several, at its ask and at its end:
    // two commands asked at one moment are two asks, never one.
    if (label === 'bash+' && bash !== undefined) {
      bash.lines.push(rest);
      continue;
    }
    if (label === 'ran+' && command !== undefined && !command.hasOut) {
      command.lines.push(rest);
      continue;
    }

    // Anything else starts something new, and a wait before it is over.
    closeBash();
    closeCommand(undefined);
    closeFile();
    wait = undefined;
    if (label !== 'plan') planOpen = false;

    if (label === 'ran') {
      interim();
      command = { lines: [rest], out: [], hasOut: false, at };
    } else if (label === 'wrote' || label === 'changed' || label === 'removed') {
      interim();
      const ask = asks.findIndex((one) => WRITE_TOOLS.has(one.split(' ')[0] ?? ''));
      if (ask >= 0) asks.splice(ask, 1);
      file = {
        kind: 'file',
        verb: label,
        path: rest,
        diff: [],
        added: undefined,
        removed: undefined,
        at,
      };
    } else if (label === 'refused') {
      interim();
      // A refusal names its step by the step's first line, as it was asked.
      const firstOf = (one: string): string => one.split('\n')[0] ?? one;
      const known = [...asks]
        .sort((a, b) => firstOf(b).length - firstOf(a).length)
        .find((one) => rest.startsWith(`${firstOf(one)}: `));
      const cut = known === undefined ? rest.indexOf(': ') : firstOf(known).length;
      const what = known ?? (cut < 0 ? rest : rest.slice(0, cut));
      const reason = cut < 0 ? '' : rest.slice(cut + 2);
      if (known !== undefined) {
        asks.splice(asks.indexOf(known), 1);
        const shell = asked.findIndex((one) => one.text === known.replace(/^bash /, ''));
        if (shell >= 0) asked.splice(shell, 1);
      }
      items.push({
        kind: 'refused',
        what: what.startsWith('bash ') ? `$ ${shownCommand(what.slice(5))}` : what,
        reason,
        at,
      });
      now = undefined;
    } else if (label === 'session') {
      mode = / mode (\S+)$/.exec(` ${rest}`)?.[1] ?? mode;
      model = / model (\S+)/.exec(` ${rest}`)?.[1] ?? model;
      head.push(line);
    } else if (label === 'mcp') {
      // A server the session loaded: of the session's own first lines.
      head.push(line);
    } else if (label === 'thought') {
      interim();
      // A thought whose text the coding assistant keeps is a count and no step.
      if (rest === '' || rest.startsWith('(')) quietly(line, at);
      else group().steps.push({ kind: 'thought', text: rest, at });
    } else if (label === 'plan') {
      interim();
      const item = planItem(rest);
      if (item !== undefined) {
        // One writing of the plan is told at one moment: a line of another
        // moment begins the plan anew.
        if (!planOpen || at !== planMoment) plan = [];
        planOpen = true;
        planMoment = at;
        plan.push(item);
      }
    } else if (label === 'error' || label === 'warn' || line.startsWith('model refusal')) {
      interim();
      const work = group();
      failing = { kind: 'failed', text: line, at };
      work.steps.push(failing);
      work.attention = true;
    } else if (rest.includes(' failed: ') || rest.endsWith(' failed:')) {
      interim();
      const ask = asks.findIndex((one) => line.startsWith(`${one} failed:`));
      if (ask >= 0) asks.splice(ask, 1);
      const work = group();
      failing = { kind: 'failed', text: line, at };
      work.steps.push(failing);
      work.attention = true;
      now = undefined;
    } else if (label === 'bash') {
      interim();
      bash = { lines: [rest], at };
      now = `$ ${shownCommand(rest)}`;
    } else if (WRITE_TOOLS.has(label)) {
      interim();
      asks.push(line);
      now = line;
    } else if (READ_TOOLS.has(label)) {
      interim();
      const work = group();
      work.steps.push({ kind: 'read', text: line, at });
      work.reads += 1;
      now = line;
    } else if (workTool(label)) {
      interim();
      if (label === 'agent' || label === 'task')
        group().steps.push({ kind: 'note', text: line, at });
      now = line;
    } else if (failing?.at === at) {
      // A failure's own words go on over further lines, told at its moment.
      failing.text += `\n${line}`;
    } else {
      interim();
      asks.push(line);
      items.push({ kind: 'tool', text: line, at });
      now = undefined;
    }
  }
  closeBash();
  closeCommand(undefined);
  closeFile();
  // A command asked of the shell that was never told at its end: the
  // turn stopped while it ran, or still runs it. One that only reads is
  // of the work, and the one thing the group at work is doing now; any
  // other is an act, drawn where it stands with no end yet.
  for (const { text, at } of asked) {
    if (readsOnly(text)) {
      const work = group();
      work.steps.push({ kind: 'read', text: `$ ${shownCommand(text)}`, at });
      work.reads += 1;
      now = `$ ${shownCommand(text)}`;
      continue;
    }
    items.push({
      kind: 'command',
      command: shownCommand(text),
      output: [],
      exit: undefined,
      elsewhere: false,
      at,
    });
    now = undefined;
  }
  // What no work took of how the turn fared stands with its last lines.
  foot.unshift(...held.map((step) => step.text));
  // A command that ran without the flag, where others of the turn carried it.
  const raws = [...lines]
    .filter((one) => STAMP.test(one))
    .map((one) => one.replace(STAMP, ''))
    .filter((one) => one.startsWith('ran ') || one.startsWith('bash '));
  if (raws.some((one) => cliRuns(one).flagged)) {
    const bare = new Set(
      raws
        .filter((one) => {
          const runs = cliRuns(one);
          return runs.runs && !runs.flagged;
        })
        .map((one) => shownCommand(one.replace(/^(?:ran|bash) /, ''))),
    );
    for (const item of items) {
      if (item.kind === 'command' && item.command.split('\n').some((one) => bare.has(one))) {
        item.elsewhere = true;
      }
    }
  }
  return { mode, model, items, plan, answer: saying.join('\n').trim(), now, wait, head, foot };
}

/** The word of a group of the work: how many things it read, or that it
 * thought where it read nothing. */
export function workWord(work: WorkGroup): string {
  if (work.reads === 0) return 'Thought';
  return work.reads === 1 ? 'Read 1 thing' : `Read ${String(work.reads)} things`;
}

/** The steps of a group as the pane shows them: every one where every
 * step is shown, and otherwise the ones that are of the work itself. */
export function shownSteps(work: WorkGroup, all: boolean): WorkStep[] {
  return all ? work.steps : work.steps.filter((step) => step.quiet !== true);
}

/** How long a turn worked, as its line says it: `48s`, `4m 12s`, `1h 2m`. */
export function workedFor(milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  if (seconds < 60) return `${String(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${String(minutes)}m ${String(seconds % 60)}s`;
  return `${String(Math.floor(minutes / 60))}h ${String(minutes % 60)}m`;
}

/** The time a turn has worked so far, as its line says it: `0:48`, `4:12`. */
export function workingFor(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}

/** What the screen shows of where the reader stands, handed with a
 * message: the document's `about` of a turn, whose namespace the page
 * it stands in says. */
export type About = Omit<AssistantAbout, 'namespace'>;

/**
 * Whether a turn that ended left something for the reader: it did not
 * end well, a step of it was refused, a command of it failed, or the
 * coding assistant's last words ask. A question is asked in the coding
 * assistant's own words and the turn ends there, so the words' own
 * mark is what tells it.
 */
export function turnNeedsReader(failed: boolean, reading: TurnReading, answer: string): boolean {
  if (failed) return true;
  if (
    reading.items.some(
      (item) =>
        item.kind === 'refused' ||
        (item.kind === 'command' && item.exit !== undefined && item.exit !== '0'),
    )
  ) {
    return true;
  }
  const words = (answer === '' ? reading.answer : answer).trimEnd();
  return words.endsWith('?');
}

/** What a request is about, as the line over the pane's box says it:
 * `support/helpdesk · Source`, `support/helpdesk · call 7f3a`. */
export function aboutWords(about: About | undefined): string {
  if (about === undefined) return '';
  const parts: string[] = [];
  if (about.agent !== undefined) parts.push(about.agent);
  if (about.call !== undefined) {
    // A call is named by its mark, as the conversation it stands in names it.
    const mark = callMark(about.call);
    parts.push(mark === '' ? 'call' : `call ${mark}`);
  } else if (about.tab !== undefined) parts.push(about.tab);
  if (about.selected !== undefined && about.selected.trim() !== '') parts.push('selected text');
  return parts.join(' · ');
}

/** A command the coding assistant offers, as `assistantCommands` lists it. */
export type OfferedCommand = AssistantCommand;

/** The commands the pane's menu leaves out: the two the row under the
 * box holds, each of which has one home. */
const ROW_COMMANDS = new Set(['model', 'effort']);

/**
 * The commands the box's menu offers for what the reader typed after
 * the slash: the coding assistant's own list in its own order, the ones
 * whose name begins with the typed text first and then the ones that
 * hold it.
 */
export function menuCommands(all: readonly OfferedCommand[], typed: string): OfferedCommand[] {
  const offered = all.filter((one) => one.name !== '' && !ROW_COMMANDS.has(one.name));
  const text = typed.toLowerCase();
  if (text === '') return offered;
  const begins = offered.filter((one) => one.name.toLowerCase().startsWith(text));
  const holds = offered.filter(
    (one) => !one.name.toLowerCase().startsWith(text) && one.name.toLowerCase().includes(text),
  );
  return [...begins, ...holds];
}

/** A model the coding assistant offers. */
export type OfferedModel = AssistantModel;

/** What the row under the box offers, as `assistantModels` answers it:
 * the models, and the efforts a turn takes where no model is listed. */
export type Offered = AssistantModelsResult;

/** What the reader chose in the row; undefined is the coding assistant's own. */
export interface RowChoice {
  model?: string | undefined;
  effort?: string | undefined;
  mode?: 'auto' | 'bypass' | undefined;
}

/** The modes the row offers for a choice of model: the ways that never
 * ask. Where the coding assistant lists no model it has one way, and
 * the row shows no control. */
export function offeredModes(offered: Offered, choice: RowChoice): ('auto' | 'bypass')[] {
  if (offered.models.length === 0) return [];
  const model = offered.models.find((one) => one.value === choice.model) ?? offered.models[0];
  return model?.auto === true ? ['auto', 'bypass'] : ['bypass'];
}

/** The efforts the row offers for a choice of model. */
export function offeredEfforts(offered: Offered, choice: RowChoice): string[] {
  if (offered.models.length === 0) return offered.efforts;
  const model = offered.models.find((one) => one.value === choice.model) ?? offered.models[0];
  return model?.efforts ?? [];
}

/**
 * What a turn is sent with, of what the reader chose: a choice the
 * coding assistant no longer offers is left out, and the mode is the
 * one chosen where it is offered, `auto` where that is offered and
 * nothing was chosen, and otherwise the one that is.
 */
export function sentChoice(offered: Offered, choice: RowChoice): RowChoice {
  const listed = offered.models.length > 0;
  const model =
    choice.model === undefined || choice.model === ''
      ? undefined
      : !listed || offered.models.some((one) => one.value === choice.model)
        ? choice.model
        : undefined;
  const efforts = offeredEfforts(offered, { ...choice, model });
  const effort =
    choice.effort !== undefined && efforts.includes(choice.effort) ? choice.effort : undefined;
  const modes = offeredModes(offered, { ...choice, model });
  const mode =
    modes.length === 0
      ? undefined
      : choice.mode !== undefined && modes.includes(choice.mode)
        ? choice.mode
        : modes[0];
  return { model, effort, mode };
}

/** A mode in the coding assistant's own words. */
export function modeWord(mode: string): string {
  if (mode === 'auto') return 'Auto';
  if (mode === 'bypass') return 'Bypass permissions';
  return mode;
}

/** An effort as the row shows it: its first letter a capital. */
export function effortWord(effort: string): string {
  return effort === '' ? '' : effort.charAt(0).toUpperCase() + effort.slice(1);
}

/** The least and the most the pane is pulled to, by the window's width
 * and by what stands beside it: between 340 and half the window, and
 * never so far that the middle is left narrower than 480. */
export function paneWidthBounds(window: number, beside: number): { least: number; most: number } {
  const least = 340;
  const most = Math.max(least, Math.min(Math.floor(window / 2), window - beside - 480));
  return { least, most };
}

/** The pane's width, held to its bounds. */
export function paneWidth(chosen: number, window: number, beside: number): number {
  const { least, most } = paneWidthBounds(window, beside);
  return Math.min(most, Math.max(least, Math.round(chosen)));
}

/** The width the pane starts at. */
export const PANE_WIDTH = 400;

/** The window's width from which the list, an agent and the pane stand
 * side by side; narrower, the list and the agent stand one at a time
 * while the pane is open. */
export const PANE_BESIDE_FROM = 1440;
