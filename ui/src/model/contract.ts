// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  base64Length,
  callOverBound,
  docSections,
  fileAttachment,
  textOfFile,
  takesAttachment,
  GATEWAY_BODY_BYTES,
  isOmitted,
  omittedNote,
  omittedPlaces,
  parameterFields,
  parseContract,
  placeWords,
  plainTypeOf,
  wordOf,
} from '@cernanto/package-format/browser';
import type {
  ParameterReading,
  PlaceStep,
  PlainField,
  PlainType,
} from '@cernanto/package-format/browser';

import { spoken } from './agent.js';

// An agent's functions as the send box lays them out, read from its
// contract by the client kit's card reader, the one the cli's card and
// `cernanto call` read by. It reads a form's layout and nothing that
// has to be right.

export type { PlainField, PlainType };

/** One function of an agent, ready for a form. */
export interface FunctionCard {
  name: string;
  /** The name as a chat speaks it. */
  spoken: string;
  /** What it does: the first sentence of its words. */
  summary: string;
  /** All of its words. */
  description: string[];
  /** What it takes, a field a parameter. */
  fields: PlainField[];
  /** The same parameters, with the CLI's names and rest information. */
  parameters: ParameterReading[];
  /** Whether what it takes was not read from the contract, the plane
   * serving a function the contract declares none of that name for:
   * no field is then not a function that takes nothing. */
  unread: boolean;
  /** What it answers, in plain words. */
  answers: PlainType;
  returns: string[];
}

/** The first sentence of a text. */
function firstSentence(lines: string[]): string {
  const text = lines.join(' ').replace(/\s+/g, ' ').trim();
  const end = /[.!?](\s|$)/.exec(text);
  return end === null ? text : text.slice(0, end.index + 1);
}

/**
 * The functions of a contract, each with what it takes and answers.
 *
 * @param contract - The contract's declaration text.
 * @param served - The functions the plane serves for the agent, when it names them.
 */
export function functionCards(contract: string, served?: readonly string[]): FunctionCard[] {
  const parsed = parseContract(
    contract,
    served !== undefined && served.length > 0 ? served : undefined,
  );
  return parsed.functions.map((fn) => {
    const sections = docSections(fn.doc);
    const fields = parameterFields(fn, parsed.declared);
    return {
      name: fn.name,
      spoken: spoken(fn.name),
      summary: firstSentence(sections.description),
      description: sections.description,
      fields,
      parameters: fields.flatMap((field, index) => {
        const parameter = fn.parameters[index];
        return parameter ? [{ ...parameter, plain: field.type }] : [];
      }),
      unread: fn.unread === true,
      answers: plainTypeOf(fn.resultType, parsed.declared, [], 0),
      returns: sections.returns,
    };
  });
}

/** What a draft of a call was typed against, or is read against now:
 * the kind of the agent, and its contract by the sha256 hex of its
 * text. */
export interface TypedAgainst {
  kind: string;
  contractHash: string | undefined;
}

/**
 * Why what stands in a send box is sent nowhere before the reader chose
 * the function again, or nothing where it is sent as it is. The agent
 * is read again while the reader works, and what was typed for it as it
 * was would be taken wrong by it as it is: the function is `gone`; or
 * the agent became another kind (`rekinded`), a module deployed again
 * as a task or a task as a module, so the call would go another way
 * than the one it was typed for; or the agent was deployed again under
 * a contract of another text (`redeployed`), so a name typed, in a
 * field or in a JSON text alike, may be read under another or not at
 * all, by a function that answers as if all were well. The contract's
 * text is the one judge of that, here as on the plane: what this page
 * reads of a contract is a form's layout, and two contracts that take a
 * call differently can lay out the same form. A box nothing was typed
 * in holds nothing back but a function that is gone: it follows the
 * agent as it is.
 *
 * @param typedAgainst - The kind and the contract the draft was typed against.
 * @param now - The agent's kind and contract now, and whether it has the function.
 * @param typed - Whether anything stands in the box.
 */
export function heldBecause(
  typedAgainst: TypedAgainst,
  now: TypedAgainst & { found: boolean },
  typed: boolean,
): 'gone' | 'rekinded' | 'redeployed' | undefined {
  if (!now.found) return 'gone';
  if (!typed) return undefined;
  if (typedAgainst.kind !== now.kind) return 'rekinded';
  return typedAgainst.contractHash === now.contractHash ? undefined : 'redeployed';
}

/** A plain type in a few words, as the cli's card says it: `text`,
 * `list of number`, `one of: a, b`; a record says `fields`. */
export function typeWord(type: PlainType): string {
  return type.kind === 'fields' ? 'fields' : wordOf(type);
}

/** How a held file is sent: as the bytes its place is declared as, or
 * as an attachment, or as text for the declared field to interpret. */
export type HeldReading = 'bytes' | 'attachment' | 'content';

/** A file held in a field. It was read once, when it was attached, and
 * its bytes ride as the wire spells bytes, base64 text. A file a
 * recorded call carried knows no name. */
export class HeldFile {
  readonly name: string;
  readonly size: number;
  readonly reading: HeldReading;
  readonly base64: string;
  constructor(name: string, size: number, reading: HeldReading, base64: string) {
    this.name = name;
    this.size = size;
    this.reading = reading;
    this.base64 = base64;
  }
}

/** A place whose value the box does not have: the trace cut it, or a
 * held file was not kept. It holds what stands for the value, the
 * trace's note, and the box sends nothing while it stands. */
export class Missing {
  readonly stands: unknown;
  constructor(stands: unknown) {
    this.stands = stands;
  }
}

/** What a field holds while it is typed: a text as typed, a yes or no,
 * the items of a list, the fields of a record, a file it holds, or a
 * value that is not there. */
export type Draft =
  string | boolean | Draft[] | { [name: string]: Draft } | HeldFile | Missing | undefined;

/** Whether a draft is the fields of a record. */
export function isFieldsDraft(draft: Draft): draft is { [name: string]: Draft } {
  return (
    typeof draft === 'object' &&
    !Array.isArray(draft) &&
    !(draft instanceof HeldFile) &&
    !(draft instanceof Missing)
  );
}

/** How a plain type is typed. */
export type Entry =
  'text' | 'number' | 'switch' | 'choice' | 'list' | 'fields' | 'json' | 'bytes' | 'nothing';

/** The kind of field a plain type takes. */
export function entryOf(type: PlainType): Entry {
  switch (type.kind) {
    case 'oneOf':
      return 'choice';
    case 'list':
      return 'list';
    case 'fields':
      return 'fields';
    case 'map':
      return 'json';
    case 'word':
      if (type.word === 'text' || type.word === 'a date') return 'text';
      if (type.word === 'number') return 'number';
      if (type.word === 'yes or no') return 'switch';
      if (type.word === 'bytes') return 'bytes';
      if (type.word === 'nothing') return 'nothing';
      return 'json';
  }
}

/** How a file given to a field is read: its bytes, for a field declared
 * as bytes; its text, which fills the field (`content`); or as an
 * attachment. The bytes are the agent's to take: a field never takes a
 * file as base64 text. */
export type FileTake = 'bytes' | 'content' | 'attachment';

/**
 * How a field takes a file, one way for each kind of field, so that
 * Attach opens the chooser at once and a drop is taken as it lands: a
 * field declared as bytes takes the file itself; a text, and a value
 * typed as JSON, take its text; an open value, a model's context among
 * them, takes it as an attachment. A field that holds no file of its
 * own (a number, a date, a switch, a choice, a list, a group of fields)
 * takes none; its items and its fields do.
 */
export function takeOf(type: PlainType): FileTake | undefined {
  if (takesAttachment(type)) return 'attachment';
  if (type.kind === 'map') {
    return type.of.kind === 'word' && type.of.word === 'anything' ? 'attachment' : 'content';
  }
  if (type.kind !== 'word') return undefined;
  switch (type.word) {
    case 'bytes':
      return 'bytes';
    case 'text':
      return 'content';
    case 'number':
    case 'yes or no':
    case 'yes':
    case 'no':
    case 'nothing':
    case 'a date':
      return undefined;
    default:
      // A type the form cannot lay out is typed as JSON, and a file's
      // text fills that.
      return 'content';
  }
}

/** The most a file's text is that fills a field, since it stands there to be read. */
export const CONTENT_BYTES = 256 * 1024;

/** A number of bytes in words: `900 bytes`, `1.3 KB`, `35.4 MB`. */
export function sizeWords(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} bytes`;
  const mb = 1024 * 1024;
  const n = bytes >= mb ? bytes / mb : bytes / 1024;
  return `${n.toFixed(1).replace(/\.0$/, '')} ${bytes >= mb ? 'MB' : 'KB'}`;
}

/** A held file in words: its name, its size, and how it is sent where
 * that is not by the place's own type. */
export function heldWords(file: HeldFile): string {
  return [
    ...(file.name === '' ? [] : [file.name]),
    sizeWords(file.size),
    ...(file.reading === 'bytes' ? [] : [file.reading]),
  ].join(' · ');
}

/** The bytes base64 text stands for. */
function bytesOfBase64(text: string): number {
  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((text.length * 3) / 4) - padding);
}

/** An empty field of a type. */
export function emptyDraft(type: PlainType): Draft {
  switch (entryOf(type)) {
    case 'switch':
      return false;
    case 'list':
      return [];
    case 'fields':
      return {};
    case 'bytes':
      return undefined;
    default:
      return '';
  }
}

/** Whether nothing was typed into a field. A held file and a value that
 * is not there are something: the box that holds one is not empty. */
export function isUnset(draft: Draft): boolean {
  if (draft === undefined || draft === '') return true;
  if (draft instanceof HeldFile || draft instanceof Missing) return false;
  if (Array.isArray(draft)) return draft.length === 0;
  if (typeof draft === 'object') return Object.values(draft).every(isUnset);
  return false;
}

/** Whether a field, or any field or item inside it, holds a file. */
export function holdsFile(draft: Draft): boolean {
  if (draft instanceof HeldFile) return true;
  if (Array.isArray(draft)) return draft.some(holdsFile);
  if (isFieldsDraft(draft)) return Object.values(draft).some(holdsFile);
  return false;
}

/** One step into a form: a field's name, or an item's number. */
export type DraftStep = string | number;

/**
 * The drafts with one place set, every record and list on the way
 * copied: a value that arrives later than the form was laid out (a file
 * read a while after it was given) goes into the form as it stands
 * then, and nothing filled meanwhile is lost.
 *
 * @param drafts - The form as it stands.
 * @param path - The steps to the place: a field's name, an item's number.
 * @param value - What the place holds now.
 * @returns The form with the place set.
 */
export function draftsWithAt(
  drafts: { [name: string]: Draft },
  path: readonly DraftStep[],
  value: Draft,
): { [name: string]: Draft } {
  const put = (holder: Draft, at: number): Draft => {
    if (at === path.length) return value;
    const step = path[at];
    if (typeof step === 'number') {
      const items: Draft[] = Array.isArray(holder) ? [...holder] : [];
      items[step] = put(items[step], at + 1);
      return items;
    }
    const record: { [name: string]: Draft } = isFieldsDraft(holder) ? { ...holder } : {};
    record[step ?? ''] = put(record[step ?? ''], at + 1);
    return record;
  };
  return put(drafts, 0) as { [name: string]: Draft };
}

/** The held files a form holds, anywhere in it. */
export function heldFiles(drafts: { [name: string]: Draft }): HeldFile[] {
  const found: HeldFile[] = [];
  const walk = (draft: Draft): void => {
    if (draft instanceof HeldFile) found.push(draft);
    else if (Array.isArray(draft)) draft.forEach(walk);
    else if (isFieldsDraft(draft)) Object.values(draft).forEach(walk);
  };
  Object.values(drafts).forEach(walk);
  return found;
}

/** A value read from what was typed, or the words of what is wrong with it. */
export type Read = { ok: true; value: unknown } | { ok: false; error: string };

/**
 * What a form is read for, which decides what a held file and a value
 * that is not there read as:
 * - `send`: the call itself. A held file is its value, and a value
 *   that is not there refuses the send.
 * - `compare`: whether the form says a call back. A held file is its
 *   value, and a value that is not there is what stood for it.
 * - `carry`: what the form is carried as when it cannot stay a form.
 *   A held file is not kept: its place holds the note of a value that
 *   is not there, as a value that is not there does.
 * - `show`: the message drawn while the call is sent. A held file is
 *   its words, never its bytes.
 */
export type ReadFor = 'send' | 'compare' | 'carry' | 'show';

/** What a held file reads as, for what the form is read for. */
function heldValue(file: HeldFile, readFor: ReadFor): unknown {
  if (readFor === 'show') return heldWords(file);
  if (readFor === 'carry') return omittedNote(base64Length(file.size));
  return file.reading === 'attachment' ? fileAttachment(file.name, file.base64) : file.base64;
}

/**
 * The value a field's draft says, by the field's type.
 *
 * @param name - The field as the form labels it, for the words of what is wrong.
 * @param readFor - What the form is read for (`send` when not said).
 */
export function readDraft(
  type: PlainType,
  draft: Draft,
  name: string,
  readFor: ReadFor = 'send',
): Read {
  if (draft instanceof Missing) {
    return readFor === 'send'
      ? { ok: false, error: `${name} is not here: give it again.` }
      : { ok: true, value: draft.stands };
  }
  if (draft instanceof HeldFile) {
    if (draft.reading === 'content' && (readFor === 'send' || readFor === 'compare')) {
      const text = textOfFile(Uint8Array.from(atob(draft.base64), (char) => char.charCodeAt(0)));
      return text === undefined
        ? { ok: false, error: `${name} needs a text file.` }
        : readDraft(type, text, name, readFor);
    }
    return { ok: true, value: heldValue(draft, readFor) };
  }
  const entry = entryOf(type);
  if (entry === 'nothing') return { ok: true, value: undefined };
  if (entry === 'bytes') return { ok: false, error: `${name} takes a file.` };
  if (entry === 'switch') return { ok: true, value: draft === true };
  if (entry === 'text' || entry === 'choice') {
    return { ok: true, value: typeof draft === 'string' ? draft : '' };
  }
  if (entry === 'number') {
    const text = typeof draft === 'string' ? draft.trim() : '';
    const value = Number(text);
    if (text === '' || Number.isNaN(value)) return { ok: false, error: `${name} takes a number.` };
    return { ok: true, value };
  }
  if (entry === 'json') {
    const text = typeof draft === 'string' ? draft.trim() : '';
    if (text === '') return { ok: false, error: `${name} takes a value, as JSON.` };
    try {
      return { ok: true, value: JSON.parse(text) as unknown };
    } catch {
      return { ok: false, error: `${name} is not JSON.` };
    }
  }
  if (type.kind === 'list') {
    const items = Array.isArray(draft) ? draft : [];
    const out: unknown[] = [];
    for (const [index, item] of items.entries()) {
      const read = readDraft(type.of, item, `${name}, item ${String(index + 1)}`, readFor);
      if (!read.ok) return read;
      out.push(read.value);
    }
    return { ok: true, value: out };
  }
  if (type.kind === 'fields') {
    return readFields(type.fields, isFieldsDraft(draft) ? draft : {}, readFor);
  }
  return { ok: true, value: draft };
}

/** The record a group of fields says; an optional field with nothing typed is left out. */
export function readFields(
  fields: PlainField[],
  drafts: { [name: string]: Draft },
  readFor: ReadFor = 'send',
): Read {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const draft = drafts[field.name];
    if (field.optional && isUnset(draft)) continue;
    const read = readDraft(field.type, draft, labelOf(field.name), readFor);
    if (!read.ok) return read;
    if (read.value !== undefined) out[field.name] = read.value;
  }
  return { ok: true, value: out };
}

/**
 * The arguments of a call as the wire carries them: none for a function
 * that takes nothing, one parameter as itself, several as one record
 * keyed by their names.
 *
 * @param readFor - What the form is read for (`send` when not said).
 */
export function readArguments(
  card: FunctionCard,
  drafts: { [name: string]: Draft },
  readFor: ReadFor = 'send',
): Read {
  const [only] = card.fields;
  if (only === undefined) return { ok: true, value: undefined };
  if (card.fields.length === 1) {
    const draft = drafts[only.name];
    if (only.optional && isUnset(draft)) return { ok: true, value: undefined };
    return readDraft(only.type, draft, labelOf(only.name), readFor);
  }
  return readFields(card.fields, drafts, readFor);
}

/**
 * The words that refuse a call that is not whole, or nothing for one
 * that is: a value the trace no longer holds stands somewhere in its
 * arguments, typed as JSON or laid in from a recorded call.
 *
 * @param args - The arguments as they would be sent.
 * @returns The refusal, or undefined.
 */
export function notWhole(args: unknown, recorded?: RecordedInput): string | undefined {
  const evidence = recorded?.afterJsonEdit(args);
  const first = omittedPlaces(args, 'input').find((path) => !evidence?.literal(path, args));
  if (first === undefined) return undefined;
  return `${placeWords(first, 'The arguments')} is not here: give it again.`;
}

/** A recalled literal that looks like an omission is safe only at its
 * original position, with its original value and explicit trace evidence. */
export class RecordedInput {
  readonly value: unknown;
  readonly cuts: PlaceStep[][] | undefined;
  constructor(value: unknown, cuts?: PlaceStep[][]) {
    this.value = value;
    this.cuts = cuts;
  }

  /** Without a deletion index, a resized list containing a cut loses
   * positional evidence for the whole list. Keep that shorter path even
   * if another edit later restores the original length. */
  afterJsonEdit(next: unknown): RecordedInput {
    if (!this.cuts?.length) return this;
    const cuts = this.cuts.map((cut) => {
      let before = this.value;
      let after = next;
      for (const [depth, key] of cut.entries()) {
        if (
          typeof key === 'number' &&
          (!Array.isArray(before) || !Array.isArray(after) || before.length !== after.length)
        )
          return cut.slice(0, depth);
        before = member(before, key);
        after = member(after, key);
      }
      return cut;
    });
    return cuts.some((cut, i) => cut !== this.cuts?.[i])
      ? new RecordedInput(this.value, cuts)
      : this;
  }

  literal(path: readonly PlaceStep[], current: unknown): boolean {
    if (
      !this.cuts ||
      this.cuts.some(
        (cut) =>
          cut.length <= path.length && cut.every((key, i) => String(key) === String(path[i])),
      )
    )
      return false;
    let previous = this.value;
    for (const key of path) {
      previous = member(previous, key);
      current = member(current, key);
    }
    return previous !== undefined && sameValue(previous, current);
  }
}

function member(value: unknown, key: PlaceStep): unknown {
  return value && typeof value === 'object' && Object.hasOwn(value, key)
    ? (value as Record<string, unknown>)[key]
    : undefined;
}

/**
 * The words that refuse a call the gateway would refuse whole, or
 * nothing for one it takes. The bytes are counted as the wire sends
 * them where the text could come near the bound.
 *
 * @param args - The arguments as they would be sent.
 * @returns The refusal, or undefined.
 */
export function overBound(args: unknown): string | undefined {
  const text = JSON.stringify({ args });
  // A character is one to three bytes of the wire: only a text a third
  // of the bound long can pass it.
  if (text.length * 3 < GATEWAY_BODY_BYTES) return undefined;
  const refused = callOverBound(new TextEncoder().encode(text).length);
  return refused === undefined
    ? undefined
    : `${refused[0]?.toUpperCase() ?? ''}${refused.slice(1)}.`;
}

/**
 * What a field holds for a value, the other way round: a call loaded
 * into the box. A value the call did not carry leaves its field as one
 * nobody typed in, so the call read back from the form carries what the
 * first one carried and no more: a yes or no that was left out is not
 * sent as a no, over the function's own default. A value the trace no
 * longer holds is laid in as one that is not there, and a field
 * declared as bytes holds what the call carried as a file of no name.
 */
export function draftOf(type: PlainType, value: unknown): Draft {
  if (value === undefined) return undefined;
  if (isOmitted(value)) return new Missing(value);
  if (value === null) return emptyDraft(type);
  const entry = entryOf(type);
  if (entry === 'bytes') {
    return typeof value === 'string'
      ? new HeldFile('', bytesOfBase64(value), 'bytes', value)
      : JSON.stringify(value);
  }
  if (entry === 'switch') return value === true;
  if (entry === 'text' || entry === 'choice') {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  if (entry === 'number') return typeof value === 'number' ? String(value) : JSON.stringify(value);
  if (entry === 'json') return JSON.stringify(value, null, 2);
  if (type.kind === 'list') {
    return Array.isArray(value) ? value.map((item) => draftOf(type.of, item)) : [];
  }
  if (type.kind === 'fields') {
    const record = typeof value === 'object' ? (value as Record<string, unknown>) : {};
    return Object.fromEntries(
      type.fields.map((field) => [field.name, draftOf(field.type, record[field.name])]),
    );
  }
  return '';
}

/** The drafts of a function's fields for the arguments of a call. */
export function draftsOf(card: FunctionCard, args: unknown): { [name: string]: Draft } {
  const [only] = card.fields;
  if (only === undefined) return {};
  if (card.fields.length === 1) return { [only.name]: draftOf(only.type, args) };
  const record = typeof args === 'object' && args !== null ? (args as Record<string, unknown>) : {};
  return Object.fromEntries(
    card.fields.map((field) => [field.name, draftOf(field.type, record[field.name])]),
  );
}

/** Whether two values of a call's arguments are the same value: a
 * record's fields in any order, a list's items in theirs. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, at) => sameValue(item, b[at]));
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const names = Object.keys(left);
  if (names.length !== Object.keys(right).length) return false;
  return names.every((name) => Object.hasOwn(right, name) && sameValue(left[name], right[name]));
}

/**
 * Whether the form says a call's arguments back as they are: laid into
 * the form and read from it again, they are the same value. A form
 * leaves out a field that holds nothing where the function may go
 * without it, and knows no field the function does not name; a recorded
 * call that carried either is not the form's to send again, and is kept
 * as its own JSON.
 */
export function formHolds(card: FunctionCard, args: unknown): boolean {
  const back = readArguments(card, draftsOf(card, args), 'compare');
  return back.ok && sameValue(back.value, args);
}

/** A name as a label says it: `greeterId` reads `Greeter id`. */
export function labelOf(name: string): string {
  return spoken(name.replace(/^\.\.\./, ''));
}

/** A call's arguments as a few lines, for the message that stands while the call is sent. */
export function previewLines(args: unknown): string[] {
  if (args === undefined) return [];
  if (typeof args !== 'object' || args === null)
    return [typeof args === 'string' ? args : JSON.stringify(args)];
  if (Array.isArray(args)) return [JSON.stringify(args)];
  return Object.entries(args as Record<string, unknown>).map(
    ([key, value]) =>
      `${labelOf(key)}: ${typeof value === 'string' ? value : JSON.stringify(value)}`,
  );
}

/** One argument as a shell takes it whole: in single quotes, an apostrophe inside closed, escaped and opened again. */
function shellWord(text: string): string {
  return /^[A-Za-z0-9_.:/+=-]+$/.test(text) ? text : `'${text.replaceAll("'", `'\\''`)}'`;
}

/**
 * A call as the cli's line. The line names no plane by itself, so it is
 * written to reach none: it carries `--context` with a name that is no
 * plane's, and the reader writes the one they mean. A module's call
 * names the agent it ran inside, under `--in`: without it the line
 * would run the function in another place, the module started by
 * itself. A call made in a namespace other than `default` names it
 * after the verb, so the line acts where the call was made; a platform
 * agent's id is the platform's from every namespace and names none.
 * Arguments a shell could not take in one word are read from a file
 * the line names, `--from`, which the reader is handed beside it.
 */
export function cliLine(
  agentId: string,
  fn: string,
  args: unknown,
  inside?: string,
  namespace?: string,
  /** The file the arguments were saved to, when they ride in one. */
  fromFile?: string,
): string {
  const named =
    namespace === undefined || namespace === 'default' || agentId.startsWith('cernanto/')
      ? ''
      : ` -n ${shellWord(namespace)}`;
  const head = `cernanto --context <the-plane-you-mean> call${named} ${shellWord(agentId)} ${shellWord(fn)}`;
  const placed = inside === undefined ? head : `${head} --in ${shellWord(inside)}`;
  if (fromFile !== undefined) return `${placed} --from ${shellWord(fromFile)}`;
  if (args === undefined) return placed;
  return `${placed} --args ${shellWord(JSON.stringify(args))}`;
}

/** The most bytes one word of a command carries: what Linux takes in
 * one argument, the least of the systems a line is pasted into. */
export const ONE_WORD_BYTES = 128 * 1024;

/**
 * Whether a call's arguments fit the cli's line as one word under
 * `--args`, or ride in a file the line names under `--from`.
 *
 * @param args - The call's arguments.
 * @returns Whether they fit one word.
 */
export function argsFitOneWord(args: unknown): boolean {
  if (args === undefined) return true;
  return new TextEncoder().encode(shellWord(JSON.stringify(args))).length < ONE_WORD_BYTES;
}
