// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// THE ARGUMENTS OF A CALL, AS A COMMAND GIVES THEM: `key=value` pairs
// the httpie way (`name=Ada` a string, `count:=3` raw JSON), one whole
// document under `--args`, or one read from a file by `--from`, and a
// file given to a place by an option of its own. The cli reads a
// command's words by these functions, and so does the web UI where a
// notebook's cell holds the same command, so the two cannot read one
// call two ways. Where the files come from is the caller's: the
// machine's own for the cli, a notebook's own for a page.

import { callOverBound, fileAttachment, fileOverBound, textOfFile } from './argument-files.js';
import { wordOf } from './card-reader.js';
import type { ParameterReading, PlainType } from './card-reader.js';

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * Bytes as base64 text, the way the wire spells bytes, with no module
 * of Node's and no function of a browser's.
 *
 * @param bytes - The bytes.
 * @returns Their base64 text.
 * @example base64OfBytes(new Uint8Array([104, 105])); // => 'aGk='
 */
export function base64OfBytes(bytes: Uint8Array): string {
  const parts: string[] = [];
  let run = '';
  for (let at = 0; at < bytes.length; at += 3) {
    const a = bytes[at] ?? 0;
    const b = bytes[at + 1] ?? 0;
    const c = bytes[at + 2] ?? 0;
    const left = bytes.length - at;
    run +=
      BASE64.charAt(a >> 2) +
      BASE64.charAt(((a & 3) << 4) | (b >> 4)) +
      (left > 1 ? BASE64.charAt(((b & 15) << 2) | (c >> 6)) : '=') +
      (left > 2 ? BASE64.charAt(c & 63) : '=');
    // A long text is joined from pieces, so that no one string grows a byte at a time.
    if (run.length >= 8192) {
      parts.push(run);
      run = '';
    }
  }
  parts.push(run);
  return parts.join('');
}

/** One json document, as `--args` or a value gives it; a file's own
 * text is not echoed in the words of what is wrong with it. */
function jsonOf(text: string, what: string, echo = true): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(echo ? `${what} is not valid json: ${text}` : `${what} is not valid json`);
  }
}

/** One record from `key=value` pairs (text) and `key:=<json>` pairs
 * (anything else). */
function recordOf(pairs: string[]): Record<string, unknown> {
  const args: Record<string, unknown> = {};
  for (const pair of pairs) {
    const raw = pair.indexOf(':=');
    const plain = pair.indexOf('=');
    if (raw > 0 && (plain === -1 || raw < plain)) {
      args[pair.slice(0, raw)] = jsonOf(pair.slice(raw + 2), pair.slice(0, raw));
      continue;
    }
    if (plain > 0) {
      args[pair.slice(0, plain)] = pair.slice(plain + 1);
      continue;
    }
    throw new Error(
      `"${pair}" is not an argument: write key=value for a string or key:=<json> for a number, a list or an object`,
    );
  }
  return args;
}

/** One value as a parameter's type reads it: text as it is for a
 * text or a choice, a number, yes or no, json for a list, a map or a
 * record, and json when it parses (else the text) for a type the
 * contract leaves open. */
function valueOf(word: string, parameter: ParameterReading): unknown {
  const plain =
    parameter.rest && parameter.plain.kind === 'list' ? parameter.plain.of : parameter.plain;
  if (plain.kind === 'oneOf') return word;
  if (plain.kind === 'list' || plain.kind === 'map' || plain.kind === 'fields') {
    return jsonOf(word, parameter.name);
  }
  if (plain.word === 'number') {
    const value = Number(word);
    if (word.trim() === '' || Number.isNaN(value)) {
      throw new Error(`${parameter.name} is a number: ${word}`);
    }
    return value;
  }
  if (plain.word === 'yes or no') {
    if (word !== 'true' && word !== 'false') {
      throw new Error(`${parameter.name} is yes or no: write true or false`);
    }
    return word === 'true';
  }
  if (plain.word === 'text') return word;
  try {
    return JSON.parse(word) as unknown;
  } catch {
    return word;
  }
}

/** Whether every word is a `key=value` or `key:=json` pair. */
function allPairs(words: string[]): boolean {
  return words.length > 0 && words.every((word) => /^[A-Za-z_$][\w$]*:?=/.test(word));
}

/** The values of several parameters named by pairs or by a json
 * record: each parameter takes the entry of its name (a `key=value`
 * text read by the parameter's type, a `key:=json` value as it is), a
 * name no parameter has is refused, and a required parameter left
 * unnamed is refused. */
/** The arguments named by the parameters they fill, as a call of several
 * parameters rides them: every name the function declares, none it does
 * not, the required ones all given. */
function namedValues(
  record: Record<string, unknown>,
  parameters: ParameterReading[],
  fn: string,
  names: string,
): Record<string, unknown> {
  const known = new Set(parameters.map((p) => p.name));
  const unknown = Object.keys(record).filter((key) => !known.has(key));
  if (unknown.length > 0) {
    throw new Error(
      `${fn} takes ${names}; ${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} not among them`,
    );
  }
  const missing = parameters.filter((p) => !p.optional && !p.rest && !(p.name in record));
  if (missing.length > 0) {
    throw new Error(`${fn} takes ${names}; ${missing.map((p) => p.name).join(', ')} not given`);
  }
  const named: Record<string, unknown> = {};
  for (const p of parameters) {
    if (p.name in record && record[p.name] !== undefined) named[p.name] = record[p.name];
  }
  return named;
}

/** One record from pairs, each `key=value` text read by the type of
 * the parameter of that name when one is given (`key:=json` stays as
 * written). */
function pairsByType(pairs: string[], parameters: ParameterReading[]): Record<string, unknown> {
  const record = recordOf(pairs);
  for (const parameter of parameters) {
    const given = pairs.some((pair) => pair.startsWith(`${parameter.name}=`));
    const text = record[parameter.name];
    if (given && typeof text === 'string') record[parameter.name] = valueOf(text, parameter);
  }
  return record;
}

/** A pair naming no parameter but a field of exactly one record
 * parameter is that record's field, read by the field's type: the
 * walkthrough's `mentioned:=true` lands in the wait's filter. */
function foldedIntoRecords(
  record: Record<string, unknown>,
  pairs: string[],
  parameters: ParameterReading[],
): Record<string, unknown> {
  const known = new Set(parameters.map((p) => p.name));
  const folded: Record<string, unknown> = { ...record };
  for (const key of Object.keys(record)) {
    if (known.has(key)) continue;
    const owners = parameters.filter(
      (p) => p.plain.kind === 'fields' && p.plain.fields.some((field) => field.name === key),
    );
    const [owner] = owners;
    if (owners.length !== 1 || owner === undefined || owner.plain.kind !== 'fields') continue;
    const field = owner.plain.fields.find((entry) => entry.name === key);
    const given = pairs.find((pair) => pair.startsWith(`${key}=`));
    const value =
      given !== undefined && field !== undefined
        ? valueOf(given.slice(key.length + 1), {
            name: key,
            type: '',
            optional: true,
            rest: false,
            plain: field.type,
          })
        : record[key];
    const inner = folded[owner.name];
    folded[owner.name] = {
      ...(inner !== null && typeof inner === 'object' ? inner : {}),
      [key]: value,
    };
    folded[key] = undefined;
  }
  return Object.fromEntries(Object.entries(folded).filter(([, value]) => value !== undefined));
}

/** One record from pairs for a function that takes one record: each
 * `key=value` text read by the type of the field of that name. */
function fieldsByType(
  pairs: string[],
  fields: readonly { name: string; type: PlainType }[],
): Record<string, unknown> {
  return pairsByType(
    pairs,
    fields.map((field) => ({
      name: field.name,
      type: '',
      optional: true,
      rest: false,
      plain: field.type,
    })),
  );
}

/** The arguments a call carries, read by the function's parameters
 * when the plane could say them: a function that takes one record
 * reads `key=value` pairs (or one json document under `--args`); one
 * that takes one value reads the word as that value; one that takes
 * several reads either pairs naming its parameters (or a json record
 * under `--args`) or the words as its values in order (or a json list
 * under `--args`), the optional ones left out. Without the parameters,
 * the pairs make one record and `--args` is the value. */
export function argsOf(
  pairs: string[],
  document: string | undefined,
  parameters?: ParameterReading[],
  fn = 'the function',
  /** Where the document came from: `--args`, or the file `--from` named. */
  documentName = '--args',
): unknown {
  if (document !== undefined && pairs.length > 0) {
    throw new Error('give the arguments as pairs, as --args or as --from, one of the three');
  }
  const jsonOfDocument = (text: string): unknown =>
    jsonOf(text, documentName, documentName === '--args');
  if (parameters === undefined) {
    if (document !== undefined) return jsonOfDocument(document);
    // No pairs are no arguments: an empty record would ride as the one parameter of a
    // function that takes one.
    return pairs.length === 0 ? undefined : recordOf(pairs);
  }
  const names = parameters
    .map((p) => `${p.rest ? '...' : ''}${p.name}${p.optional ? '?' : ''}`)
    .join(', ');
  if (parameters.length === 0) {
    if (pairs.length > 0 || document !== undefined) throw new Error(`${fn} takes no arguments`);
    return undefined;
  }
  const [only] = parameters;
  if (parameters.length === 1 && only !== undefined && !only.rest) {
    if (document !== undefined) return jsonOfDocument(document);
    if (only.plain.kind === 'fields') return fieldsByType(pairs, only.plain.fields);
    if (only.plain.kind === 'map') return recordOf(pairs);
    if (pairs.length === 0) {
      if (only.optional) return undefined;
      throw new Error(`${fn} takes ${only.name}: give it as a value, or under --args`);
    }
    // One value may still be named, as the card prints it: `text=...`.
    if (allPairs(pairs))
      return namedValues(pairsByType(pairs, parameters), parameters, fn, names)[only.name];
    if (pairs.length > 1) {
      throw new Error(`${fn} takes one argument, ${only.name}; ${String(pairs.length)} were given`);
    }
    return valueOf(pairs[0] ?? '', only);
  }
  const required = parameters.filter((p) => !p.optional && !p.rest).length;
  const rest = parameters.at(-1)?.rest === true;
  if (document !== undefined) {
    const tuple = jsonOfDocument(document);
    if (tuple !== null && typeof tuple === 'object' && !Array.isArray(tuple)) {
      return namedValues(tuple as Record<string, unknown>, parameters, fn, names);
    }
    if (!Array.isArray(tuple)) {
      throw new Error(
        `${fn} takes ${names}: ${documentName} must be a json list of the arguments in order, or a record naming them`,
      );
    }
    if (tuple.length < required || (!rest && tuple.length > parameters.length)) {
      throw new Error(`${fn} takes ${names}; ${String(tuple.length)} were given`);
    }
    return tuple;
  }
  if (allPairs(pairs))
    return namedValues(
      foldedIntoRecords(pairsByType(pairs, parameters), pairs, parameters),
      parameters,
      fn,
      names,
    );
  if (pairs.length < required || (!rest && pairs.length > parameters.length)) {
    throw new Error(
      `${fn} takes ${names}; ${String(pairs.length)} ${pairs.length === 1 ? 'was' : 'were'} given`,
    );
  }
  return pairs.map((word, index) => {
    const parameter = parameters[Math.min(index, parameters.length - 1)];
    return parameter === undefined ? word : valueOf(word, parameter);
  });
}

/** Returns a remote input URL, or undefined for a path or standard input. */
export function fileURL(path: string): URL | undefined {
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(path)) return undefined;
  if (!/^https?:\/\/[^/]/i.test(path))
    throw new Error('A file URL must start with http:// or https://.');
  let url: URL;
  try {
    url = new URL(path);
  } catch {
    throw new Error('Invalid file URL.');
  }
  if (url.username || url.password) throw new Error('Use a file URL without embedded credentials.');
  return url;
}

/** A display and attachment name, excluding a URL's query and fragment. */
export function fileNameOf(path: string): string {
  const url = fileURL(path);
  if (url === undefined) return path.split(/[\\/]/).pop() ?? path;
  const last = url.pathname.split('/').pop() || 'download';
  try {
    return decodeURIComponent(last).replace(/[\\/\p{Cc}]/gu, '_');
  } catch {
    return last;
  }
}

/** The full record determines how an attachment is encoded. Some deployed
 * mail agents still declare contentBase64. That field on its own is text. */
export function attachmentMember(type: PlainType): 'bytes' | 'contentBase64' | undefined {
  if (type.kind === 'word' && type.word === 'anything') return 'bytes';
  if (type.kind !== 'fields') return undefined;
  const fields = type.fields;
  const matches = (name: string, word: string): boolean =>
    fields.some(
      (field) => field.name === name && field.type.kind === 'word' && field.type.word === word,
    );
  if (!matches('name', 'text') || !matches('contentType', 'text')) return undefined;
  if (
    matches('bytes', 'bytes') &&
    fields.every((f) => f.optional || ['name', 'contentType', 'bytes'].includes(f.name))
  )
    return 'bytes';
  if (fields.length === 3 && matches('contentBase64', 'text')) return 'contentBase64';
  return undefined;
}

/** Recognize a file by the receiving contract, even inside a list or a record. */
export function takesAttachment(type: PlainType): boolean {
  return attachmentMember(type) !== undefined;
}

/** A file given to a call: the place it fills, the path it is read
 * from (`-` for standard input), or a remote URL. */
export interface GivenFile {
  place: string;
  path: string;
}

/**
 * One file option's words: the place, then `=` and the path. The first
 * `=` ends the place, so a path may hold any character.
 *
 * @param text - What the option was given.
 * @returns The file given.
 * @example givenFile('context.invoice=invoices/NP-2026-0417.pdf');
 */
export function givenFile(text: string): GivenFile {
  const at = text.indexOf('=');
  if (at <= 0 || at === text.length - 1) {
    throw new Error(`"${text}" names no place and file: write --file <place>=<path-or-url>`);
  }
  return { place: text.slice(0, at), path: text.slice(at + 1) };
}

/** Where a call's files are read: the machine's own files and standard
 * input, or a proof's. */
export interface FileSource {
  /** A file's size; `folder` for a folder; nothing where nothing is. */
  sizeOf: (path: string) => number | 'folder' | undefined;
  /** A file's bytes. */
  read: (path: string) => Uint8Array;
  /** All of standard input. */
  stdin: () => Uint8Array;
  /** The home folder `~/` names. */
  home: string;
  /** Joins the home folder and what a path holds after `~/`, the way the
   * machine writes a path; left out, the two are joined by one slash. */
  join?: (home: string, rest: string) => string;
}

/** A path as the machine reads it: `~/` at its start is the home
 * folder, which no shell expands after `=` inside a word. */
function pathOnMachine(path: string, source: FileSource): string {
  if (path === '~') return source.home;
  if (!/^~[\\/]/.test(path)) return path;
  const rest = path.slice(2);
  if (source.join !== undefined) return source.join(source.home, rest);
  let home = source.home;
  while (home.endsWith('/') || home.endsWith('\\')) home = home.slice(0, -1);
  return `${home}/${rest}`;
}

/** Fetch each distinct URL once for a call. Ordinary paths keep the caller's file semantics. */
export async function withRemoteFiles(
  source: FileSource,
  input: { files: readonly GivenFile[]; from?: string | undefined },
  download: (url: URL) => Promise<Uint8Array>,
): Promise<FileSource> {
  const remote = new Map<string, Uint8Array>();
  let total = 0;
  for (const path of new Set([input.from, ...input.files.map((f) => f.path)])) {
    if (path === undefined) continue;
    const url = fileURL(path);
    if (!url) continue;
    const bytes = await download(url);
    total += bytes.byteLength;
    const error = callOverBound(total);
    if (error !== undefined) throw new Error(error);
    remote.set(path, bytes);
  }
  if (!remote.size) return source;
  return {
    ...source,
    sizeOf: (path) => remote.get(path)?.length ?? source.sizeOf(path),
    read: (path) => remote.get(path) ?? source.read(path),
  };
}

/** The type of a place the contract leaves open. */
const OPEN: PlainType = { kind: 'word', word: 'anything' };

/** The words of a type that hold no place inside them. */
const SCALAR_WORDS = new Set([
  'text',
  'number',
  'yes or no',
  'yes',
  'no',
  'nothing',
  'a date',
  'bytes',
]);

/** The words of a type a file is read as a typed word by. */
const TYPED_WORDS = new Set(['number', 'yes or no', 'yes', 'no', 'a date']);

/** What a function takes, as a file's place is read against it. */
type Taking =
  | { kind: 'untyped' }
  | { kind: 'none' }
  | { kind: 'record'; type: Extract<PlainType, { kind: 'fields' }> }
  | { kind: 'map'; type: Extract<PlainType, { kind: 'map' }> }
  | { kind: 'value'; parameter: ParameterReading }
  | { kind: 'several'; parameters: ParameterReading[] };

function takingOf(parameters: ParameterReading[] | undefined): Taking {
  if (parameters === undefined) return { kind: 'untyped' };
  const [only] = parameters;
  if (only === undefined) return { kind: 'none' };
  if (parameters.length > 1 || only.rest) return { kind: 'several', parameters };
  if (only.plain.kind === 'fields') return { kind: 'record', type: only.plain };
  if (only.plain.kind === 'map') return { kind: 'map', type: only.plain };
  return { kind: 'value', parameter: only };
}

/** A file's place inside a call's arguments. */
interface Place {
  /** The steps into the arguments as the wire carries them. */
  steps: string[];
  /** The declared type of what each step is taken in, one per step:
   * what stands there when nothing does is made by it. */
  holders: (PlainType | undefined)[];
  /** The declared type at the place; nothing when no contract was read. */
  type: PlainType | undefined;
  /** What the place of no steps is: the parameter a value fills. */
  root: string;
}

/** Whether a declared type leaves what stands at its place open: no
 * contract was read, or the type is no record, list, map or scalar. */
function isOpen(type: PlainType | undefined): boolean {
  return type === undefined || (type.kind === 'word' && !SCALAR_WORDS.has(type.word));
}

/** One step into a declared type: the type of what the step reaches. */
function stepInto(
  type: PlainType | undefined,
  step: string,
  walked: string,
): PlainType | undefined {
  if (type === undefined) return undefined;
  if (type.kind === 'fields') {
    const field = type.fields.find((entry) => entry.name === step);
    if (field === undefined) {
      throw new Error(
        `${walked} has no field "${step}"; it has ${type.fields.map((entry) => entry.name).join(', ')}`,
      );
    }
    return field.type;
  }
  if (type.kind === 'map') return type.of;
  if (type.kind === 'list') {
    if (!/^\d+$/.test(step)) throw new Error(`${walked} is a list: an item is named by its number`);
    return type.of;
  }
  if (type.kind === 'oneOf' || SCALAR_WORDS.has(type.word)) {
    throw new Error(
      `${walked}.${step} names a place inside ${walked}, which is no record and no list`,
    );
  }
  // A type the reader leaves open: whatever stands there is the value's own.
  return OPEN;
}

/** A place's words read against what the function takes: the first
 * segment as a pair's key is read, each later one a step in. */
function placeOf(text: string, taking: Taking, fn: string): Place {
  const segments = text.split('.');
  if (segments.some((segment) => segment === '')) {
    throw new Error(
      `"${text}" is no place: a place is a name, then a field, a key or an item's number after each dot`,
    );
  }
  const [first = '', ...rest] = segments;
  const walk = (
    steps: string[],
    holders: (PlainType | undefined)[],
    type: PlainType | undefined,
    root: string,
  ): Place => {
    let walked = steps.length === 0 ? root : steps.join('.');
    let at = type;
    const allSteps = [...steps];
    const allHolders = [...holders];
    for (const step of rest) {
      allHolders.push(at);
      at = stepInto(at, step, walked);
      // Numeric list indices are aliases even when padded with zeros.
      // A map can still have distinct keys named "0" and "00".
      allSteps.push(allHolders.at(-1)?.kind === 'list' ? String(Number(step)) : step);
      walked = `${walked}.${step}`;
    }
    return { steps: allSteps, holders: allHolders, type: at, root };
  };
  switch (taking.kind) {
    case 'none':
      throw new Error(`${fn} takes no arguments`);
    case 'untyped':
      return walk([first], [undefined], undefined, first);
    case 'record': {
      const field = taking.type.fields.find((entry) => entry.name === first);
      if (field === undefined) {
        throw new Error(
          `${fn} takes one record; it has no field "${first}"; it has ${taking.type.fields.map((entry) => entry.name).join(', ')}`,
        );
      }
      return walk([first], [taking.type], field.type, first);
    }
    case 'map':
      return walk([first], [taking.type], taking.type.of, first);
    case 'value': {
      const { parameter } = taking;
      if (first !== parameter.name) {
        throw new Error(
          `${fn} takes ${parameter.name}; a file is given to it as ${parameter.name}`,
        );
      }
      return walk([], [], parameter.plain, parameter.name);
    }
    case 'several': {
      const parameter = taking.parameters.find((entry) => entry.name === first);
      if (parameter !== undefined) return walk([first], [undefined], parameter.plain, first);
      // A name that is no parameter but a field of exactly one record
      // parameter is that record's field, as a pair's key is.
      const owners = taking.parameters.filter(
        (entry) =>
          entry.plain.kind === 'fields' && entry.plain.fields.some((field) => field.name === first),
      );
      const [owner] = owners;
      if (owners.length === 1 && owner !== undefined && owner.plain.kind === 'fields') {
        const field = owner.plain.fields.find((entry) => entry.name === first);
        return walk([owner.name, first], [undefined, owner.plain], field?.type, first);
      }
      throw new Error(
        `${fn} takes ${taking.parameters.map((entry) => entry.name).join(', ')}; ${first} is not among them`,
      );
    }
  }
}

/** A copy of a record with one member set, a member named `__proto__`
 * a member like any other. */
function withMember(
  holder: Record<string, unknown>,
  key: string,
  value: unknown,
): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...holder };
  Object.defineProperty(copy, key, { value, writable: true, enumerable: true, configurable: true });
  return copy;
}

/** The arguments with a value set at a place, every holder on the way
 * copied, and made where nothing stands: a list where the contract
 * says one or an open place's step is a number, else a record. */
function putAt(current: unknown, place: Place, value: unknown, at = 0, walked = ''): unknown {
  if (at === place.steps.length) return value;
  const step = place.steps[at] ?? '';
  const declared = place.holders[at];
  const here = walked === '' ? step : `${walked}.${step}`;
  const holder =
    current === undefined || current === null
      ? declared?.kind === 'list' || (isOpen(declared) && /^\d+$/.test(step))
        ? []
        : {}
      : current;
  if (Array.isArray(holder)) {
    const where = walked === '' ? place.root : walked;
    if (!/^\d+$/.test(step)) throw new Error(`${where} is a list: an item is named by its number`);
    const index = Number(step);
    if (index > holder.length) {
      throw new Error(
        `${where} has no item ${String(index)}; its next item is ${String(holder.length)}`,
      );
    }
    const copy: unknown[] = [...(holder as unknown[])];
    copy[index] = putAt(copy[index], place, value, at + 1, here);
    return copy;
  }
  if (typeof holder === 'object' && !(holder instanceof Uint8Array)) {
    const record = holder as Record<string, unknown>;
    return withMember(record, step, putAt(record[step], place, value, at + 1, here));
  }
  const where = walked === '' ? place.root : walked;
  throw new Error(`${here} names a place inside ${where}, which is no record and no list`);
}

/** A file's text, or the words that refuse a file that is no text. */
function textOf(bytes: Uint8Array, shown: string): string {
  const text = textOfFile(bytes);
  if (text === undefined) throw new Error(`${shown} is no text file`);
  return text;
}

/** The destination type determines how a file fills its argument. */
function fileValue(input: {
  given: GivenFile;
  place: Place;
  bytes: Uint8Array;
  shown: string;
  untyped: string | undefined;
}): unknown {
  const {
    given,
    place: { type },
    bytes,
    shown,
  } = input;
  if (type === undefined) {
    throw new Error(
      `${input.untyped ?? 'the contract could not be read'}, so --file cannot determine the type of ${given.place}. Give explicit arguments with --args or --from.`,
    );
  }
  const member = attachmentMember(type);
  if (member) {
    if (given.path === '-')
      throw new Error('standard input has no name, and an attachment carries one');
    const name = fileNameOf(given.path);
    // A JSON document already spelling the complete record remains a document.
    if (member === 'contentBase64' && /\.json$/i.test(name)) {
      const text = textOfFile(bytes);
      if (text !== undefined) {
        try {
          const record = JSON.parse(text) as unknown;
          if (
            record &&
            typeof record === 'object' &&
            ['name', 'contentType', 'contentBase64'].every((k) => Object.hasOwn(record, k))
          )
            return record;
        } catch {
          /* The JSON file is itself an attachment. */
        }
      }
    }
    const file = fileAttachment(name, base64OfBytes(bytes));
    return member === 'bytes'
      ? file
      : { name, contentType: file.contentType, contentBase64: file.bytes };
  }
  if (type.kind === 'word' && type.word === 'bytes') return base64OfBytes(bytes);
  const text = textOf(bytes, shown);
  if (type.kind === 'word' && type.word === 'text') return text;
  if (type.kind === 'oneOf' || (type.kind === 'word' && TYPED_WORDS.has(type.word))) {
    const word = text.trim();
    if (type.kind === 'word' && type.word === 'a date') return word;
    return valueOf(word, {
      name: given.place,
      type: '',
      optional: false,
      rest: false,
      plain: type,
    });
  }
  if (
    type.kind === 'list' ||
    type.kind === 'map' ||
    type.kind === 'fields' ||
    type.word === 'an object'
  ) {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new Error(`${given.place}: ${shown} is not valid json`);
    }
  }
  throw new Error(`${given.place} is declared as ${wordOf(type)} and cannot take a file`);
}

/** The arguments a call's pairs or its document give when files fill
 * places beside them: always named, so that a place has a name to
 * stand under. The checks a function's parameters ask for wait until
 * the files are in. */
function namedBase(
  pairs: string[],
  document: string | undefined,
  documentName: string,
  taking: Taking,
  parameters: ParameterReading[] | undefined,
): unknown {
  const named = 'a file is given to a named argument: name the others as pairs';
  const record = (value: unknown): Record<string, unknown> => {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error(named);
    return value as Record<string, unknown>;
  };
  const fromDocument = (): unknown =>
    document === undefined ? undefined : jsonOf(document, documentName, documentName === '--args');
  if (pairs.length > 0 && !allPairs(pairs)) throw new Error(named);
  switch (taking.kind) {
    case 'none':
      return undefined;
    case 'untyped':
      return document !== undefined ? record(fromDocument()) : recordOf(pairs);
    case 'record':
      return document !== undefined
        ? record(fromDocument())
        : fieldsByType(pairs, taking.type.fields);
    case 'map':
      return document !== undefined ? record(fromDocument()) : recordOf(pairs);
    case 'value': {
      if (document !== undefined) return fromDocument();
      if (pairs.length === 0) return undefined;
      const { parameter } = taking;
      const read = pairsByType(pairs, [parameter]);
      const unknown = Object.keys(read).filter((key) => key !== parameter.name);
      if (unknown.length > 0)
        throw new Error(`a pair names ${unknown.join(', ')}; the function takes ${parameter.name}`);
      return read[parameter.name];
    }
    case 'several':
      if (document !== undefined) return record(fromDocument());
      return foldedIntoRecords(pairsByType(pairs, parameters ?? []), pairs, parameters ?? []);
  }
}

/** Read a partially filled call without requiring the remaining arguments
 * or opening any files. Positional arguments retain their wire shape. */
export function callBase(
  pairs: string[],
  args: string | undefined,
  parameters: ParameterReading[] | undefined,
  fn: string,
): unknown {
  if (args !== undefined) {
    if (pairs.length) throw new Error('Give the arguments as pairs or as --args.');
    return jsonOf(args, '--args');
  }
  if (!pairs.length) return undefined;
  if (!allPairs(pairs) || parameters?.length === 0) return argsOf(pairs, undefined, parameters, fn);
  return namedBase(pairs, undefined, '--args', takingOf(parameters), parameters);
}

/** The actual wire location, including the owner of a shorthand record field. */
export function callFileSteps(
  place: string,
  parameters: ParameterReading[] | undefined,
  fn: string,
): readonly string[] {
  return placeOf(place, takingOf(parameters), fn).steps;
}

/**
 * The arguments of a call that gives files: the pairs, `--args` or
 * `--from` first, then each file at its place in the order written,
 * then the checks the function's parameters ask for. A file is read by
 * the type the
 * contract declares at its place, which a contract not read cannot
 * settle.
 *
 * @param input - What the command was given and what the contract says.
 * @returns The arguments as the wire carries them.
 * @example argumentsWithFiles({ pairs: [], files: [givenFile('prompt=prompt.txt')], read, fn: 'llmNumber', agentId: 'cernanto/llm', source: machineFiles });
 */
export function argumentsWithFiles(input: {
  pairs: string[];
  document?: string;
  documentName?: string;
  files: readonly GivenFile[];
  read: ContractRead;
  fn: string;
  agentId: string;
  source: FileSource;
}): unknown {
  const { pairs, files, read, fn, agentId, source } = input;
  const documentName = input.documentName ?? '--args';
  if (input.document !== undefined && pairs.length > 0) {
    throw new Error('give the arguments as pairs, as --args or as --from, one of the three');
  }
  if (files.filter((given) => given.path === '-').length > 1) {
    throw new Error('standard input is read once: - stands for one file');
  }
  const parameters = read.parameters;
  const taking = takingOf(parameters);
  const untyped =
    parameters !== undefined
      ? undefined
      : read.contractHash === undefined
        ? `the contract of ${agentId} could not be read`
        : `the contract of ${agentId} does not say what ${fn} takes`;
  let args = namedBase(pairs, input.document, documentName, taking, parameters);
  // Resolve shorthand before reading anything. A later parent (or an
  // alias of the same location) would silently erase a file already given.
  const placed = files.map((given) => ({ given, place: placeOf(given.place, taking, fn) }));
  const occupied = new Map<string, string>();
  for (const { given, place } of placed) {
    const shadowed = occupied.get(JSON.stringify(place.steps));
    if (shadowed !== undefined) {
      throw new Error(
        `The file at "${given.place}" would overwrite "${shadowed}". Give each file once, with parents before their children.`,
      );
    }
    for (let length = 0; length <= place.steps.length; length++)
      occupied.set(JSON.stringify(place.steps.slice(0, length)), given.place);
  }
  for (const { given, place } of placed) {
    let bytes: Uint8Array;
    let shown: string;
    if (given.path === '-') {
      if (place.type !== undefined && takesAttachment(place.type)) {
        throw new Error('standard input has no name, and an attachment carries one');
      }
      shown = 'standard input';
      bytes = source.stdin();
      const over = fileOverBound(shown, bytes.length);
      if (over !== undefined) throw new Error(over);
    } else {
      const path = pathOnMachine(given.path, source);
      shown = `"${given.path}"`;
      const size = source.sizeOf(path);
      if (size === undefined) throw new Error(`no file ${shown}`);
      if (size === 'folder') throw new Error(`${shown} is a folder`);
      // A file that cannot fit in a call by its size alone is not read.
      const over = fileOverBound(given.path, size);
      if (over !== undefined) throw new Error(over);
      bytes = source.read(path);
    }
    const value = fileValue({ given, place, bytes, shown, untyped });
    args = putAt(args, place, value);
  }
  if (taking.kind === 'several' && parameters !== undefined) {
    const names = parameters
      .map((p) => `${p.rest ? '...' : ''}${p.name}${p.optional ? '?' : ''}`)
      .join(', ');
    return namedValues(args as Record<string, unknown>, parameters, fn, names);
  }
  if (taking.kind === 'value' && args === undefined && !taking.parameter.optional) {
    throw new Error(`${fn} takes ${taking.parameter.name}: give it as a value, or under --args`);
  }
  return args;
}

/** The bytes of a call's body as the cli sends it: its arguments and
 * what rides beside them. */
export function callBodyBytes(args: unknown): number {
  // What rides beside the arguments (the key, `in`, the contract's
  // hash) is a few hundred bytes at the most.
  return new TextEncoder().encode(JSON.stringify({ args })).length + 512;
}

/** What a call's arguments are read against: the parameters of the
 * function, and the contract they were read from, by its sha256 hex. */
export interface ContractRead {
  parameters?: ParameterReading[];
  contractHash?: string;
}

/** The arguments of a call as its command gave them: the pairs, or one
 * document from `--args` or from the file `--from` names, and then the
 * files at their places. */
export function callArguments(input: {
  pairs: string[];
  args?: string;
  from?: string;
  files: readonly GivenFile[];
  read: ContractRead;
  fn: string;
  agentId: string;
  source: FileSource;
}): unknown {
  const { pairs, files, read, fn, source } = input;
  const given = [pairs.length > 0, input.args !== undefined, input.from !== undefined];
  if (given.filter(Boolean).length > 1) {
    throw new Error('give the arguments as pairs, as --args or as --from, one of the three');
  }
  if (input.from === '-' && files.some((file) => file.path === '-')) {
    throw new Error('standard input is read once: - stands for one file');
  }
  let document = input.args;
  let documentName = '--args';
  if (input.from !== undefined) {
    documentName = input.from === '-' ? 'standard input' : `"${input.from}"`;
    let bytes: Uint8Array;
    if (input.from === '-') {
      bytes = source.stdin();
    } else {
      const path = pathOnMachine(input.from, source);
      const size = source.sizeOf(path);
      if (size === undefined) throw new Error(`no file ${documentName}`);
      if (size === 'folder') throw new Error(`${documentName} is a folder`);
      // A document that cannot fit in a call by its size alone is not read.
      const over = callOverBound(size);
      if (over !== undefined) throw new Error(over);
      bytes = source.read(path);
    }
    document = textOf(bytes, documentName);
  }
  if (files.length === 0) return argsOf(pairs, document, read.parameters, fn, documentName);
  return argumentsWithFiles({
    pairs,
    ...(document === undefined ? {} : { document }),
    documentName,
    files,
    read,
    fn,
    agentId: input.agentId,
    source,
  });
}
