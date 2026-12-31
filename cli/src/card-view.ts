// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import {
  docSections,
  parameterFields,
  parseContract,
  plainParameter,
  plainTypeOf,
  recordParameter,
  wordOf,
} from '@cernanto/package-format';
import type {
  AgentMap,
  Declared,
  FunctionView,
  OutsideAddresses,
  PlainField,
  PlainType,
} from '@cernanto/package-format';

import { agentKindName } from './agent-kinds.js';
import { compiledByText } from './compiled-view.js';
import type { CompiledBy } from './compiled-view.js';
import { agentDisplayName, dateTime, elapsed, spokenFunction } from './output.js';
import { pasted } from './namespace.js';

// The card view: an agent's deployed contract (the certified
// types/index.d.ts on its entry) rendered for the person who
// writes .cern.md sources and reads traces, in plain words in place of
// TypeScript signatures. Each function says what it does, what you send
// (fields in plain words: text, number, yes or no), what comes back,
// and the exact `cernanto call` command to paste. The contract is read
// by the client kit's card reader, the one reader the cli and the web
// UI share; a type it cannot translate is printed as written.

export { functionParameters, parametersOf } from '@cernanto/package-format';
export type { ParameterReading, ParameterView, PlainType } from '@cernanto/package-format';

/** What a card is rendered from: the entry's fields beside the
 * contract text. */
export interface CardInput {
  agentId: string;
  /** The certified contract declaration (types/index.d.ts). */
  contract: string;
  /** The entry's type; absent means a service. */
  type?: string;
  /** The interfaces this agent's compile was stamped as implementing: the
   * family memberships an operator reads off the card. */
  implements?: string[];
  uses?: string[];
  /** Module agents linked inside this agent's own process. */
  links?: string[];
  /** The functions the plane serves for this agent, off its entry. For
   * an agent that is called they are its functions, whatever way the
   * contract spells them, and the contract gives their words; a module
   * and an interface, and an entry that names none, are read from the
   * contract alone. */
  functions?: string[];
  /** The deployed agents stamped as implementing this interface. */
  implementedBy?: string[];
  /** The deployed agents whose versions compose this module. */
  composedInto?: string[];
  /** Deployed agents whose sources grant this one (its own tester left
   * out). */
  usedBy?: string[];
  verified?: { at: string };
  /** A loop agent: a task on the plane whose work a coding assistant
   * does at each call. Its head says `loop`, and it carries no stamp by
   * its kind, so nothing says that it is not verified. */
  loop?: boolean;
  /** When the running version started, ISO. */
  deployedAt?: string;
  /** The agent's state: `deployed`, an agent on the plane, when absent;
   * `compiled`, a package in the tree the plane does not run;
   * `registry`, a package read off the registry. The head says it in
   * place of `deployed`, and `not verified` for a package without a
   * stamp. */
  state?: 'deployed' | 'compiled' | 'registry';
  /** The package mark of a third party's entry: a package landed from
   * its file or the registry, with the version and the publisher its
   * manifest states, and the registry's newer version when one is. */
  installed?: { version?: string; publisher?: string; available?: string };
  /** How long the compile that verified it took, when the card ends that
   * compile: the head then says `verified live in 28s` in place of the
   * stamp. */
  took?: number;
  /** The tests the compile that verified it passed, beside `took`. */
  tests?: number;
  /** What compiled the agent, off its entry: the coding assistant, the release
   * and the doctrine, read as one `compiled by` line. */
  compiled?: CompiledBy;
  /** The agent's accounts in the plane's safe, and the asks it is
   * parked on: one line each, the values withheld. */
  accounts?: string[];
  /** Where the agent answers from outside its plane: its API, whose
   * `GET` is its OpenAPI document, and the MCP server over it. Absent
   * for what no plane runs and for an interface, which nothing reaches
   * by an address. */
  addresses?: OutsideAddresses;
  /** The shell the `call it` line is pasted into: POSIX shells when
   * absent, the Windows command line when the cli runs there. */
  shell?: CommandShell;
}

/** The two ways a pasted command quotes an argument. */
export type CommandShell = 'posix' | 'windows';

/** Fields rendered as aligned `name  type  doc` lines, nesting
 * object fields beneath their parent. */
function fieldBlock(fields: PlainField[], indent: string): string[] {
  const lines: string[] = [];
  const heads = fields.map((field) => {
    const word = wordOf(field.type);
    const optional = field.optional ? '(optional)' : '';
    return [word, optional].filter((part) => part !== '').join(' ');
  });
  const nameWidth = Math.max(0, ...fields.map((field) => field.name.length));
  const typeWidth = Math.max(0, ...heads.map((head) => head.length));
  fields.forEach((field, index) => {
    const head = heads[index] ?? '';
    const doc = field.doc.join(' ');
    const columns = [field.name.padEnd(nameWidth), head.padEnd(typeWidth), doc]
      .join('   ')
      .trimEnd();
    lines.push(`${indent}${columns}`);
    const nested =
      field.type.kind === 'fields'
        ? field.type.fields
        : field.type.kind === 'list' && field.type.of.kind === 'fields'
          ? field.type.of.fields
          : undefined;
    if (nested !== undefined) lines.push(...fieldBlock(nested, `${indent}  `));
  });
  return lines;
}

/** The characters a value may carry into a command for the Windows
 * command line, where no quoting holds in every shell: a value with any
 * other reads as the placeholder. */
const PLAIN_VALUE = /^[A-Za-z0-9 _.:/@+,=-]*$/;
const PLAIN_NAME = /^[A-Za-z0-9_.-]+$/;

/** Whether every required field's name is plain enough to ride a
 * Windows command line as it is. */
function namesArePlain(type: PlainType): boolean {
  if (type.kind !== 'fields') return true;
  return type.fields
    .filter((field) => !field.optional)
    .every((field) => PLAIN_NAME.test(field.name) && namesArePlain(field.type));
}

/**
 * One argument as a shell takes it whole, whatever it holds. A POSIX
 * shell reads it in single quotes, an apostrophe inside closed, escaped
 * and opened again; the Windows command line reads it in double quotes,
 * each quote inside behind a backslash and the backslashes before a
 * quote doubled.
 *
 * @param text - The argument's text.
 * @param shell - The shell the command is pasted into.
 * @returns The quoted argument.
 * @example
 * shellArgument(`{"name":"O'Reilly"}`, 'posix'); // => `'{"name":"O'\\''Reilly"}'`
 */
export function shellArgument(text: string, shell: CommandShell): string {
  if (shell === 'posix') return `'${text.replaceAll("'", `'\\''`)}'`;
  return `"${text.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`;
}

/** A skeleton value for the call command's arguments. For the
 * Windows command line a choice outside the plain characters reads as
 * the placeholder. */
function skeletonOf(type: PlainType, shell: CommandShell): unknown {
  if (type.kind === 'oneOf') {
    const first = type.options[0] ?? '...';
    return shell === 'windows' && !PLAIN_VALUE.test(first) ? '...' : first;
  }
  if (type.kind === 'list') return [];
  if (type.kind === 'map') return {};
  if (type.kind === 'fields') {
    const value: Record<string, unknown> = {};
    for (const field of type.fields) {
      if (field.optional) continue;
      value[field.name] = skeletonOf(field.type, shell);
    }
    return value;
  }
  if (type.word === 'number') return 0;
  if (type.word === 'yes or no') return true;
  if (type.word === 'yes') return true;
  if (type.word === 'no') return false;
  if (type.word === 'nothing') return null;
  return '...';
}

/** The characters a pair's value carries into either shell as they
 * are; a value with any other is quoted. */
const BARE_VALUE = /^[A-Za-z0-9_.:/+=-]+$/;

/** One named argument as `call` reads a pair: a text, a number or
 * a yes or no after `=`, read by the declared type; a list or a record
 * as json after `:=`. A place declared as bytes takes a file, by the
 * option that reads one by its declared type. */
function pairOf(name: string, value: unknown, shell: CommandShell, type?: PlainType): string {
  if (type !== undefined && type.kind === 'word' && type.word === 'bytes')
    return `--file ${name}=...`;
  const json = typeof value === 'object' && value !== null;
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  const word = BARE_VALUE.test(text) ? text : shellArgument(text, shell);
  return `${name}${json ? ':=' : '='}${word}`;
}

/** The arguments of the call command. A function that takes one
 * record reads its required fields as pairs, one each; one other
 * argument, and a field whose name a pair cannot carry, rides as one
 * json document under `--args`; several parameters ride as pairs
 * naming the required ones (values in order are read as well). */
function argumentWords(
  fn: FunctionView,
  declared: Map<string, Declared>,
  shell: CommandShell,
): string[] {
  // What the function takes was not read from the contract: the
  // arguments go as they are, under `--args`.
  if (fn.unread === true) return ['--args <the arguments as json>'];
  const parameters = fn.parameters;
  const [only] = parameters;
  if (parameters.length === 0 || only === undefined) return [];
  if (parameters.length === 1 && !only.rest) {
    const args = plainParameter(only, declared);
    if (shell === 'windows' && !namesArePlain(args)) return ['--args <the arguments as json>'];
    if (args.kind === 'fields') {
      const required = args.fields.filter((field) => !field.optional);
      if (required.every((field) => PLAIN_NAME.test(field.name))) {
        return required.map((field) =>
          pairOf(field.name, skeletonOf(field.type, shell), shell, field.type),
        );
      }
      return [`--args ${shellArgument(JSON.stringify(skeletonOf(args, shell)), shell)}`];
    }
    if (only.optional) return [];
    // One value, named as the call verb reads a pair.
    if (shell === 'windows' && !PLAIN_NAME.test(only.name))
      return ['--args <the argument as json>'];
    return [pairOf(only.name, skeletonOf(args, shell), shell, args)];
  }
  // Several: pairs naming the required ones, as the call verb reads them.
  const required = parameters.filter((parameter) => !parameter.optional && !parameter.rest);
  if (shell === 'windows' && !required.every((parameter) => PLAIN_NAME.test(parameter.name))) {
    return ['--args <the arguments as json>'];
  }
  return required.map((parameter) =>
    pairOf(
      parameter.name,
      skeletonOf(plainParameter(parameter, declared), shell),
      shell,
      plainParameter(parameter, declared),
    ),
  );
}

/** The installed line's words: the version and the publisher the
 * package states, and the registry's newer version when one is. */
function installedWords(installed: NonNullable<CardInput['installed']>): string {
  const words = [
    installed.version === undefined ? 'from a package' : installed.version,
    ...(installed.publisher === undefined ? [] : [`published by ${installed.publisher}`]),
  ].join(', ');
  return installed.available === undefined
    ? words
    : `${words}; ${installed.available} available in the registry`;
}

/** The relationship rows used in the map and the deployment summary. */
export function relationshipRows(input: Partial<AgentMap>): [string, string][] {
  const facts: [string, string][] = [];
  if (input.implements !== undefined && input.implements.length > 0)
    facts.push(['implements', input.implements.join(', ')]);
  if (input.uses !== undefined && input.uses.length > 0)
    facts.push(['uses', input.uses.join(', ')]);
  if (input.links !== undefined && input.links.length > 0)
    facts.push(['links', input.links.join(', ')]);
  if (
    input.implementedBy !== undefined &&
    (input.implementedBy.length || input.type === 'interface')
  )
    facts.push([
      'implemented by',
      input.implementedBy.length === 0 ? 'nothing yet' : input.implementedBy.join(', '),
    ]);
  if (input.composedInto !== undefined && (input.composedInto.length || input.type === 'module'))
    facts.push([
      'composed into',
      input.composedInto.length === 0 ? 'nothing yet' : input.composedInto.join(', '),
    ]);
  if (input.usedBy !== undefined && input.usedBy.length > 0)
    facts.push(['used by', input.usedBy.join(', ')]);
  return facts;
}

export function cardLines(input: CardInput): string[] {
  const lines: string[] = [];
  const head = [
    agentDisplayName(input.agentId),
    input.agentId,
    input.loop === true ? 'loop' : agentKindName(input.type),
  ];
  const compiled = input.state === 'compiled' || input.state === 'registry';
  head.push(
    input.state === 'registry'
      ? 'in the registry'
      : input.state === 'compiled'
        ? 'compiled'
        : input.deployedAt === undefined
          ? 'deployed'
          : `deployed ${dateTime(input.deployedAt)}`,
  );
  if (input.verified !== undefined) {
    head.push(
      input.took === undefined
        ? `verified live ${dateTime(input.verified.at)}`
        : `verified live in ${elapsed(input.took)}${
            input.tests === undefined
              ? ''
              : `, ${String(input.tests)} test${input.tests === 1 ? '' : 's'}`
          }`,
    );
  } else if (compiled && input.loop !== true) {
    head.push('not verified');
  }
  lines.push(head.join('   '));
  const facts: [string, string][] = [];
  if (input.installed !== undefined) facts.push(['installed', installedWords(input.installed)]);
  facts.push(...relationshipRows(input));
  if (input.addresses !== undefined) {
    facts.push(['api', input.addresses.api]);
    facts.push(['mcp', input.addresses.mcp]);
    facts.push(['setup', pasted('mcp', input.agentId, input.agentId)]);
  }
  const compiledBy = input.compiled === undefined ? undefined : compiledByText(input.compiled);
  if (compiledBy !== undefined) facts.push(['compiled by', compiledBy]);
  for (const account of input.accounts ?? []) facts.push(['account', account]);
  const factWidth = Math.max(0, ...facts.map(([label]) => label.length));
  for (const [label, value] of facts) lines.push(`${label.padEnd(factWidth + 2)}${value}`);
  return [...lines, ...functionLines(input)];
}

/** The same function descriptions, parameters, results and examples on every command. */
export function functionLines(
  input: Pick<CardInput, 'agentId' | 'contract' | 'type' | 'functions' | 'shell'>,
): string[] {
  const lines: string[] = [];
  // The plane says which functions it serves for an agent that is
  // called, and for a module, whose functions an agent that links it
  // answers by that same list; an interface is its contract's own
  // surface.
  const served =
    input.functions !== undefined && input.functions.length > 0 && input.type !== 'interface'
      ? input.functions
      : undefined;
  const parsed = parseContract(input.contract, served);
  const worker = input.type === 'worker';
  for (const fn of parsed.functions) {
    // Two blank lines before a function: its own sections stand one apart.
    lines.push('', '');
    lines.push(spokenFunction(fn.name));
    const sections = docSections(fn.doc);
    for (const docLine of sections.description) {
      lines.push(docLine.trim() === '' ? '' : `  ${docLine}`);
    }
    if (worker) continue;
    const record = recordParameter(fn, parsed.declared);
    if (record !== undefined) {
      // One record: its fields are what the call takes.
      lines.push('');
      lines.push('  takes');
      lines.push(...fieldBlock(record.fields, '    '));
    } else if (fn.parameters.length > 0) {
      // Parameters in order, each by its name, its type and its @param words.
      lines.push('');
      lines.push('  takes');
      lines.push(...fieldBlock(parameterFields(fn, parsed.declared), '    '));
    }
    const result = plainTypeOf(fn.resultType, parsed.declared, [], 0);
    lines.push('');
    if (result.kind === 'fields') {
      lines.push('  answers');
      for (const docLine of sections.returns) lines.push(`    ${docLine}`);
      lines.push(...fieldBlock(result.fields, '    '));
    } else {
      lines.push(`  answers  ${wordOf(result)}`);
      for (const docLine of sections.returns) lines.push(`    ${docLine}`);
      if (result.kind === 'list' && result.of.kind === 'fields')
        lines.push(...fieldBlock(result.of.fields, '    '));
    }
    lines.push('');
    // An interface's call goes to the implementor the plane binds, so
    // its card carries the command to paste like any agent's.
    // The line is pasted into a shell: its words are quoted for that
    // shell, so a contract's own text arrives as one argument.
    const shell = input.shell ?? 'posix';
    const word = /^[\w-]+$/.test(fn.name) ? fn.name : shellArgument(fn.name, shell);
    const command = [pasted('call', `${input.agentId} ${word}`, input.agentId)];
    command.push(...argumentWords(fn, parsed.declared, shell));
    lines.push(`  call it: ${command.join(' ')}`);
  }
  if (worker && parsed.functions.length > 0) {
    lines.push('');
    lines.push('  the plane starts its run when deployed; it is not called by hand');
    lines.push(`  follow it live:      ${pasted('trace', `${input.agentId} -f`, input.agentId)}`);
    lines.push(`  read its latest run: ${pasted('trace', input.agentId, input.agentId)}`);
    lines.push(`  run it again:        ${pasted('deploy', input.agentId, input.agentId)}`);
    lines.push(`  stop and remove it:  ${pasted('delete', input.agentId, input.agentId)}`);
  }
  if (parsed.functions.length === 0) {
    lines.push('');
    lines.push('  (no functions in the recorded contract)');
  }
  return lines;
}

/** The card as the text a command prints. */
export function cardText(input: CardInput): string {
  return `${cardLines(input).join('\n')}\n`;
}
