// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  base64OfBytes,
  attachmentMember,
  fileAttachment,
  callArguments,
  callBase,
  callBodyBytes,
  callFileSteps,
  callOverBound,
  CLI_COMMANDS,
  quotedWord,
  takesAttachment,
  wordsOfLine,
} from '@cernanto/package-format/browser';
import type {
  ContractRead,
  GivenFile,
  NotebookCommand,
  ParameterReading,
} from '@cernanto/package-format/browser';

import { entryOf, notWhole, RecordedInput, sameValue, takeOf, typeWord } from './contract.js';
import type { FunctionCard, PlainField, PlainType } from './contract.js';
import { pairNames } from './notebook-help.js';
import type { HelpFunction } from './notebook-help.js';

export type Call = Extract<NotebookCommand, { kind: 'call' }>;

/** Keep the complete contract alongside the flat names offered at the caret. */
export function helpFor(card: FunctionCard): HelpFunction {
  const describe = (field: PlainField) => ({
    name: field.name,
    optional: field.optional,
    type: typeWord(field.type),
    take: takeOf(field.type) ?? 'content',
    items: field.type.kind === 'list' && takesAttachment(field.type.of),
  });
  const [first] = card.fields;
  const fields =
    card.fields.length === 1 && first?.type.kind === 'fields' ? first.type.fields : card.fields;
  return {
    card,
    name: card.name,
    description: card.summary,
    parameters: pairNames(
      fields.map((field) => ({
        ...describe(field),
        fields:
          field.type.kind === 'fields' && !takesAttachment(field.type)
            ? field.type.fields.map(describe)
            : undefined,
      })),
    ),
  };
}

/** An unread contract and a function with zero arguments have distinct CLI semantics. */
export function readingOf(card: FunctionCard): ContractRead {
  return card.unread ? {} : { parameters: card.parameters };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validate(type: PlainType, value: unknown, name: string): void {
  if (type.kind === 'fields' && isRecord(value)) {
    for (const field of type.fields) {
      const at = `${name}.${field.name}`;
      if (!Object.hasOwn(value, field.name)) {
        if (!field.optional) throw new Error(`${at} is required.`);
      } else validate(field.type, value[field.name], at);
    }
    return;
  }
  if (type.kind === 'list' && Array.isArray(value)) {
    value.forEach((item: unknown, i) => {
      validate(type.of, item, `${name}[${String(i)}]`);
    });
    return;
  }
  if (type.kind === 'map' && isRecord(value)) {
    for (const [key, item] of Object.entries(value)) validate(type.of, item, `${name}.${key}`);
    return;
  }
  if (type.kind === 'oneOf' && typeof value === 'string' && type.options.includes(value)) return;
  if (type.kind === 'word') {
    switch (entryOf(type)) {
      case 'switch':
        if (typeof value === 'boolean') return;
        break;
      case 'number':
        if (typeof value === 'number' && Number.isFinite(value)) return;
        break;
      case 'bytes':
      case 'text':
        if (typeof value === 'string') return;
        break;
      default:
        return;
    }
  }
  throw new Error(`${name} needs ${typeWord(type)}.`);
}

/** Both hosts resolve each source once and hand the CLI reader the exact same inputs. */
export async function prepareCall(
  command: Call,
  read: ContractRead,
  load: (path: string) => Promise<Uint8Array>,
  recorded?: RecordedInput,
): Promise<unknown> {
  const held = new Map<string, Uint8Array>();
  for (const path of new Set([command.from, ...command.files.map((f) => f.path)])) {
    if (path === undefined) continue;
    if (path === '-') throw new Error('Choose a file or an HTTP(S) URL instead of standard input.');
    held.set(path, await load(path));
  }
  const args = callArguments({
    ...command,
    read,
    agentId: command.agent,
    source: {
      sizeOf: (path) => held.get(path)?.length,
      read: (path) => {
        const bytes = held.get(path);
        if (!bytes) throw new Error(`File not found: ${path}`);
        return bytes;
      },
      stdin: () => {
        throw new Error('Choose a file instead of standard input.');
      },
      home: '~',
    },
  });
  const error = notWhole(args, recorded) ?? callOverBound(callBodyBytes(args));
  if (error) throw new Error(error);
  const parameters = read.parameters ?? [];
  for (const [index, parameter] of parameters.entries()) {
    if (parameter.rest) continue;
    const value: unknown =
      parameters.length === 1
        ? args
        : Array.isArray(args)
          ? args[index]
          : isRecord(args)
            ? args[parameter.name]
            : undefined;
    if (value !== undefined) validate(parameter.plain, value, parameter.name);
  }
  return args;
}

/** Rewrite only the parts being edited, leaving other flags, quoting and comments alone. */
export function editCall(
  line: string,
  edit: {
    fn?: string;
    inside?: string | undefined;
    inputs?: readonly string[];
    files?: readonly GivenFile[];
  },
): string {
  const read = wordsOfLine(line);
  if (!('words' in read) || read.values.length) return line;
  const options = CLI_COMMANDS['call']?.options ?? {};
  let positional = 0;
  const touched: { start: number; end: number; text: string }[] = [];
  for (let i = 2; i < read.words.length; i++) {
    const word = read.words[i] ?? '';
    const start = read.spans[i]?.start;
    let replacement: string | undefined;
    if (word.startsWith('-') && word !== '-') {
      const flag = word.split('=', 1)[0] ?? '';
      if (options[flag] && word === flag) i++;
      if (
        (flag === '--args' && edit.inputs) ||
        ((flag === '--file' || flag === '--from') && edit.files) ||
        (flag === '--in' && 'inside' in edit)
      )
        replacement = '';
    } else {
      positional++;
      if (positional === 2 && edit.fn !== undefined) replacement = quotedWord(edit.fn);
      if (positional > 2 && edit.inputs) replacement = '';
    }
    const end = read.spans[i]?.end;
    if (replacement !== undefined && start !== undefined && end !== undefined)
      touched.push({ start, end, text: replacement });
  }
  const end = read.spans.at(-1)?.end ?? line.length;
  let next = line.slice(0, end);
  for (const change of touched.reverse()) {
    const prefix = next.slice(0, change.start);
    next = (change.text ? prefix + change.text : prefix.trimEnd()) + next.slice(change.end);
  }
  const append = [
    ...(edit.inside ? ['--in', edit.inside] : []),
    ...(edit.inputs ?? []),
    ...(edit.files ?? []).flatMap((f) =>
      f.place === '' ? ['--from', f.path] : ['--file', f.place + '=' + f.path],
    ),
  ];
  return [next, ...append.map(quotedWord)].join(' ') + line.slice(end);
}

export type Path = readonly string[];
export interface Reference extends GivenFile {
  steps: Path;
}
export interface Inputs {
  values: Record<string, unknown>;
  files: Reference[];
  parameters: ParameterReading[];
  base: unknown;
  tuple: boolean;
  document: boolean;
}

/** A single record is the wire root. In the UI every parameter has a row. */
function single(parameters: ParameterReading[]): ParameterReading | undefined {
  return parameters.length === 1 && !parameters[0]?.rest ? parameters[0] : undefined;
}

export function placeFor(parameters: ParameterReading[], path: Path): string {
  const type = single(parameters)?.plain;
  return (type?.kind === 'fields' || type?.kind === 'map' ? path.slice(1) : path).join('.');
}

export function references(command: Call): GivenFile[] {
  return command.from === undefined
    ? command.files
    : [{ place: '', path: command.from }, ...command.files];
}

export function inputsOf(command: Call, card: FunctionCard): Inputs {
  const parameters = card.parameters;
  const only = single(parameters);
  if (command.from !== undefined && (command.pairs.length || command.args !== undefined))
    throw new Error('Use --from on its own or with --file.');
  if (parameters.some((p) => p.rest)) throw new Error('Enter rest arguments as JSON.');
  const names = command.pairs
    .map((word) => /^([^=:]+):?=/.exec(word)?.[1])
    .filter((n) => n !== undefined);
  if (new Set(names).size !== names.length)
    throw new Error('Edit repeated arguments in the command.');
  const base = callBase(
    command.pairs,
    command.args,
    card.unread ? undefined : parameters,
    command.fn,
  );
  const tuple = !only && Array.isArray(base);
  const values: Record<string, unknown> = only
    ? { [only.name]: base }
    : Array.isArray(base)
      ? Object.fromEntries(parameters.map((p, i) => [p.name, base[i] as unknown]))
      : isRecord(base)
        ? base
        : {};
  if (
    !only &&
    !card.unread &&
    (Object.keys(values).some((key) => !parameters.some((p) => p.name === key)) ||
      (base !== undefined && !tuple && !isRecord(base)) ||
      (Array.isArray(base) && base.length > parameters.length))
  )
    throw new Error('These arguments do not match the form. Edit them as JSON.');
  const files = references(command).map((f) => {
    const steps = f.place === '' ? [] : callFileSteps(f.place, parameters, command.fn);
    return { ...f, steps: only ? [only.name, ...steps] : steps };
  });
  if (
    files.some((file, i) => files.slice(i + 1).some((other) => sameValue(file.steps, other.steps)))
  )
    throw new Error('Edit repeated file arguments in the command.');
  return { values, files, base, parameters, tuple, document: command.args !== undefined };
}

export function under(path: Path, parent: Path): boolean {
  return parent.every((step, i) => path[i] === step);
}

export function valueAt(value: unknown, path: Path): unknown {
  let item = value;
  for (const key of path) {
    if (Array.isArray(item)) item = item[Number(key)] as unknown;
    else if (isRecord(item) && Object.hasOwn(item, key)) item = item[key];
    else return undefined;
  }
  return item;
}

/** Copy just the ancestors of the changed value. Array deletion also shifts file paths. */
function put(value: unknown, path: Path, next: unknown, remove: boolean): unknown {
  const [key, ...rest] = path;
  if (key === undefined) return next;
  if (Array.isArray(value) || (value === undefined && /^\d+$/.test(key))) {
    if (remove && value === undefined) return undefined;
    const list: unknown[] = Array.isArray(value) ? [...(value as unknown[])] : [];
    if (remove && !rest.length) list.splice(Number(key), 1);
    else list[Number(key)] = put(list[Number(key)], rest, next, remove);
    return list;
  }
  const parent = isRecord(value) ? value : {};
  const child = put(Object.hasOwn(parent, key) ? parent[key] : undefined, rest, next, remove);
  const result = { ...parent, [key]: child };
  if (child === undefined) Reflect.deleteProperty(result, key);
  return Object.keys(result).length ? result : undefined;
}

/** Keep the original values and their omission paths in the same order as the edited list. */
export function removeRecordedItem(input: RecordedInput, path: Path): RecordedInput {
  const parent = path.slice(0, -1);
  const index = Number(path.at(-1));
  if (!input.cuts || !Array.isArray(valueAt(input.value, parent))) return input;
  const cuts = input.cuts.flatMap((cut) => {
    const at = cut[parent.length];
    if (typeof at !== 'number' || at < index || !under(cut.map(String), parent)) return [cut];
    if (at === index) return [];
    const shifted = [...cut];
    shifted[parent.length] = at - 1;
    return [shifted];
  });
  return new RecordedInput(put(input.value, path, undefined, true), cuts);
}

function wordsFor(inputs: Inputs, values: Record<string, unknown>, document: boolean): string[] {
  const only = single(inputs.parameters);
  const base = only ? values[only.name] : values;
  if (base === undefined || (!only && !Object.keys(values).length)) return [];
  if (inputs.tuple) {
    const tuple = inputs.parameters.map((p) => values[p.name]);
    while (tuple.length && tuple.at(-1) === undefined) tuple.pop();
    if (!tuple.includes(undefined)) return ['--args', JSON.stringify(tuple)];
  }
  if (document || only?.plain.kind === 'map' || only?.plain.kind === 'fields')
    return ['--args', JSON.stringify(base)];
  return Object.entries(values).flatMap(([key, value]) =>
    value === undefined
      ? []
      : [
          typeof value === 'string' &&
          !/[\r\n]/.test(value) &&
          inputs.parameters.some((p) => p.name === key && entryOf(p.plain) === 'text')
            ? key + '=' + value
            : key + ':=' + JSON.stringify(value),
        ],
  );
}

export function changeValue(
  line: string,
  inputs: Inputs,
  path: Path,
  value: unknown,
  removeItem = false,
): string {
  const values = put(inputs.values, path, value, removeItem) as Record<string, unknown> | undefined;
  const parent = path.slice(0, -1);
  const index = Number(path.at(-1));
  const files = inputs.files
    .filter((f) => !removeItem || !under(f.steps, path))
    .map((file) => {
      if (
        !removeItem ||
        !under(file.steps, parent) ||
        file.steps.length <= parent.length ||
        Number(file.steps[parent.length]) <= index
      )
        return file;
      const steps = [...file.steps];
      steps[parent.length] = String(Number(steps[parent.length]) - 1);
      return { ...file, steps, place: placeFor(inputs.parameters, steps) };
    });
  return editCall(line, {
    ...(!sameValue(inputs.values, values)
      ? { inputs: wordsFor(inputs, values ?? {}, inputs.document) }
      : {}),
    ...(!sameValue(files, inputs.files) ? { files } : {}),
  });
}

/** A file needs named siblings. Map a positional call to the corresponding
 * named values only when the first file is attached. */
export function lineForFile(line: string, inputs: Inputs): string {
  if (!inputs.tuple) return line;
  return editCall(line, { inputs: ['--args', JSON.stringify(inputs.values)] });
}

/** Recalled calls may already contain binary values. Turn only losslessly
 * recoverable bytes into local references, preserving custom MIME types and
 * all other members in the original JSON. A redaction stays a redaction. */
export function replayLine(
  line: string,
  card: FunctionCard,
  args: unknown,
  save: (name: string, bytes: Uint8Array) => string,
): string {
  if (args === undefined) return line;
  const parameters = card.parameters;
  const only = single(parameters);
  const files: GivenFile[] = [];
  const take = (type: PlainType, value: unknown, path: Path): unknown => {
    const place = placeFor(parameters, path);
    const member = attachmentMember(type);
    let name = place + '.bin';
    let raw = entryOf(type) === 'bytes' ? value : undefined;
    if (
      member &&
      isRecord(value) &&
      typeof value['name'] === 'string' &&
      typeof value[member] === 'string' &&
      !/[\\/\r\n]/.test(value['name'])
    ) {
      const file = fileAttachment(value['name'], value[member]);
      if (
        sameValue(value, { name: file.name, contentType: file.contentType, [member]: file.bytes })
      ) {
        name = file.name;
        raw = file.bytes;
      }
    }
    if (place && typeof raw === 'string') {
      let bytes: Uint8Array;
      try {
        bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
      } catch {
        return value;
      }
      if (base64OfBytes(bytes) !== raw) return value;
      files.push({ place, path: save(name, bytes) });
      return undefined;
    }
    if (type.kind === 'list' && Array.isArray(value))
      return value.map((v: unknown, i) => take(type.of, v, [...path, String(i)]));
    if (type.kind === 'fields' && isRecord(value)) {
      const record = { ...value };
      for (const field of type.fields) {
        if (Object.hasOwn(record, field.name))
          record[field.name] = take(field.type, record[field.name], [...path, field.name]);
      }
      return record;
    }
    return value;
  };
  const base = only
    ? take(only.plain, args, [only.name])
    : !card.unread && isRecord(args)
      ? take({ kind: 'fields', fields: card.fields }, args, [])
      : args;
  return editCall(line, {
    inputs: base === undefined ? [] : ['--args', JSON.stringify(base)],
    files,
  });
}
