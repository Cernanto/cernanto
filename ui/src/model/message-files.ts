// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { sizeWords } from './contract.js';

// The wire format represents bytes as base64, either directly or in a file record with `name`,
// `contentType` and `bytes`. Use the recorded value to recognize files. Guessing from the
// displayed text can turn ordinary strings into attachments. On the bytes line, show the file's
// name, type, size and preview.

/** A single line in the trace view. */
export interface ValueLine {
  /** Indentation measured in characters. */
  indent: number;
  bullet: boolean;
  label: string | undefined;
  value: string;
}

/** A label of the view: a few words, a capital or a digit first, then a colon. */
const LABEL = /^([A-Z0-9][^:.!?]{0,47}):(?:\s+(.*))?$/;

/**
 * Parse indentation, an optional list marker, a label and the value from one trace line.
 * @example valueLineOf('  - Name: coffee.png'); // { indent: 4, bullet: true, label: 'Name', value: 'coffee.png' }
 */
export function valueLineOf(line: string): ValueLine {
  const lead = /^ */.exec(line)?.[0].length ?? 0;
  let rest = line.slice(lead);
  let indent = lead;
  const bullet = rest.startsWith('- ');
  if (bullet) {
    rest = rest.slice(2);
    indent += 2;
  }
  const labelled = LABEL.exec(rest);
  if (labelled !== null) {
    return { indent, bullet, label: labelled[1], value: (labelled[2] ?? '').trimStart() };
  }
  return { indent, bullet, label: undefined, value: rest };
}

/** A file a message carries. */
export interface MessageFile {
  /** Its name, where the record says one. */
  name: string;
  /** Its content type: the record's own, else the one its first bytes tell. */
  contentType: string;
  /** Its bytes as the record holds them, base64 text; none where the trace kept none. */
  base64?: string;
  /** Its size in bytes. */
  size: number;
}

/** The member of a file's record that holds its bytes. */
type BytesMember = 'bytes' | 'contentBase64';

/** The members of a file's record as the trace view labels them. */
const LABELS = {
  name: 'Name',
  contentType: 'Content Type',
  bytes: 'Bytes',
  contentBase64: 'Content Base64',
} as const;

/** A file found in a value. */
interface Found {
  file: MessageFile;
  /** The text the record holds in the place of the file's bytes: the bytes themselves, or the trace's note. */
  held: string;
  /** For a file told as a record: the member that holds its bytes, and the name and type as the record says them. */
  record?: { member: BytesMember; name: string; contentType: string };
}

/** The note the trace leaves in place of a value it no longer holds. */
const NOTE = /^\[(\d+) bytes omitted\]$/;

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** Whether a text is bytes as the wire spells them. */
function isBase64(text: string): boolean {
  return text.length % 4 === 0 && BASE64.test(text);
}

/** The bytes base64 text stands for. */
function sizeOfBase64(text: string): number {
  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((text.length * 3) / 4) - padding);
}

/** The letters of base64 that spell a file's first twelve bytes. */
const HEAD_LETTERS = 16;

/**
 * The content type a file's first bytes tell, for the kinds that begin
 * with a mark of their own: a PDF and the pictures a browser draws.
 *
 * @param base64 - The file's bytes, as base64 text.
 * @returns The content type, or nothing where the bytes begin as none of them.
 */
function typeOfBytes(base64: string): string | undefined {
  if (base64.length < HEAD_LETTERS) return undefined;
  let head: string;
  try {
    head = atob(base64.slice(0, HEAD_LETTERS));
  } catch {
    return undefined;
  }
  if (head.startsWith('%PDF-')) return 'application/pdf';
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (head.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (head.startsWith('GIF87a') || head.startsWith('GIF89a')) return 'image/gif';
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') return 'image/webp';
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A record of a file: a name, a content type and bytes, or the note the trace left for them. */
function fileOfRecord(value: Record<string, unknown>): Found | undefined {
  const name = value['name'];
  const contentType = value['contentType'];
  if (typeof name !== 'string' || typeof contentType !== 'string') return undefined;
  for (const member of ['bytes', 'contentBase64'] as const) {
    const held = value[member];
    if (typeof held !== 'string' || held === '') continue;
    const record = { member, name, contentType };
    const note = NOTE.exec(held);
    if (note !== null) {
      // The note counts the text as the wire spells it, its two quotes with it.
      const letters = Math.max(0, Number(note[1]) - 2);
      return { file: { name, contentType, size: Math.floor((letters * 3) / 4) }, held, record };
    }
    if (!isBase64(held)) continue;
    return {
      file: {
        name,
        contentType: contentType === '' ? (typeOfBytes(held) ?? '') : contentType,
        base64: held,
        size: sizeOfBase64(held),
      },
      held,
      record,
    };
  }
  return undefined;
}

/**
 * The files a value holds, in the order a reader meets them: each
 * record of a file (a `name`, a `contentType` and its `bytes`, or
 * `contentBase64`), whatever kind of file it is, and each text that is
 * by itself the bytes of a PDF or of a picture. A record whose bytes
 * the trace no longer holds is a file too, one with no bytes.
 */
function find(value: unknown, into: Found[]): void {
  if (typeof value === 'string') {
    // A value of its own is a file where its bytes begin as one.
    const contentType = typeOfBytes(value);
    if (contentType !== undefined && isBase64(value)) {
      into.push({
        file: { name: '', contentType, base64: value, size: sizeOfBase64(value) },
        held: value,
      });
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) find(item, into);
    return;
  }
  if (!isRecord(value)) return;
  const file = fileOfRecord(value);
  if (file !== undefined) into.push(file);
  for (const [key, item] of Object.entries(value)) {
    // The bytes of a file's record are that file's, and no second one.
    if (key === file?.record?.member) continue;
    find(item, into);
  }
}

/** A file's kind in a word, by the ending of its name, else by its content type. */
function kindWord(file: MessageFile): string {
  const ending = /\.([A-Za-z0-9]{1,5})$/.exec(file.name)?.[1];
  if (ending !== undefined) return ending.toUpperCase();
  const type = file.contentType.split(';', 1)[0]?.trim() ?? '';
  if (type === '' || type === 'application/octet-stream') return '';
  const short = /^[a-z]+\/([a-z0-9]{1,5})$/i.exec(type)?.[1];
  return short === undefined ? type : short.toUpperCase();
}

/**
 * What a file's words say after its name: its kind and its size, and
 * that the trace kept no bytes of it where it kept none.
 *
 * @example fileFacts({ name: 'coffee.png', contentType: 'image/png', base64: 'iVBORw0KGgo=', size: 36219 }); // 'PNG · 35.4 KB'
 */
export function fileFacts(file: MessageFile): string {
  const kind = kindWord(file);
  return [
    ...(kind === '' ? [] : [kind]),
    sizeWords(file.size),
    ...(file.base64 === undefined ? ['not kept in the trace'] : []),
  ].join(' · ');
}

/**
 * A file in words, as a message says it where it does not draw it: its
 * name, then its kind and its size.
 *
 * @example fileWords({ name: 'coffee.png', contentType: 'image/png', base64: 'iVBORw0KGgo=', size: 36219 }); // 'coffee.png · PNG · 35.4 KB'
 */
export function fileWords(file: MessageFile): string {
  return [...(file.name === '' ? [] : [file.name]), fileFacts(file)].join(' · ');
}

/** A line that says nothing: the empty line of a text of several lines. */
function blank(line: ValueLine): boolean {
  return line.value === '' && line.label === undefined && !line.bullet;
}

/**
 * The lines that stand beside a line in the same record: those at its
 * own indent, back to the line that opens the record (the dash of a
 * list's item, or the first line under the record's label) and on to
 * the last before the next item or the record's end. The lines of a
 * value further in are passed over.
 */
function siblingsOf(parsed: readonly ValueLine[], at: number): number[] {
  const own = parsed[at];
  if (own === undefined) return [];
  const siblings = [at];
  if (!own.bullet) {
    for (let before = at - 1; before >= 0; before -= 1) {
      const line = parsed[before];
      if (line === undefined || blank(line)) continue;
      if (line.indent < own.indent) break;
      if (line.indent > own.indent) continue;
      siblings.unshift(before);
      if (line.bullet) break;
    }
  }
  for (let after = at + 1; after < parsed.length; after += 1) {
    const line = parsed[after];
    if (line === undefined || blank(line)) continue;
    if (line.indent < own.indent || (line.indent === own.indent && line.bullet)) break;
    if (line.indent === own.indent) siblings.push(after);
  }
  return siblings;
}

/** A file's place among a message's lines: the line of its bytes, and the lines of its name and its type beside it. */
interface Place {
  found: Found;
  nameAt?: number;
  typeAt?: number;
}

/** Which of the files that hold a line's text the line is, with the lines that say its name and its type. */
function placeOf(
  candidates: readonly Found[],
  parsed: readonly ValueLine[],
  at: number,
): Place | undefined {
  const line = parsed[at];
  if (line === undefined) return undefined;
  const siblings = siblingsOf(parsed, at);
  for (const found of candidates) {
    const record = found.record;
    if (record === undefined) continue;
    const says = (label: string, value: string): number | undefined =>
      siblings.find((index) => parsed[index]?.label === label && parsed[index].value === value);
    const nameAt = says(LABELS.name, record.name);
    const typeAt = says(LABELS.contentType, record.contentType);
    if (nameAt !== undefined && typeAt !== undefined && line.label === LABELS[record.member]) {
      return { found, nameAt, typeAt };
    }
  }
  // A line that holds a file's whole bytes is that file wherever it stands; a note says less, and is left as it reads.
  const whole = candidates.find((found) => found.file.base64 !== undefined);
  return whole === undefined ? undefined : { found: whole };
}

/** A file as a line of a message says it. */
export interface SaidFile {
  file: MessageFile;
  /** The label of the place the file fills, where the file is a value of its own. */
  label?: string;
}

/** What a message says, with the files it carries. */
export interface SaidWithFiles {
  /** The lines, a file's bytes said as the file's words. */
  lines: string[];
  /** The files, each by the line that says it. */
  files: ReadonlyMap<number, SaidFile>;
}

const NO_FILES: ReadonlyMap<number, SaidFile> = new Map();

/**
 * A message's lines with the files of its value told apart: the line
 * that held a file's bytes says the file in words, the lines of its
 * name and its content type beside it leave, since those words say
 * them, and the file is kept by the line that now says it. A line is a
 * file's where its value is the very text the record holds for the
 * file's bytes, so nothing is read from how a line is worded.
 *
 * @param lines - What the message says, as the trace view wrote the value.
 * @param value - The value itself, as the message's record holds it.
 * @example
 * withFiles(['Name: a.png', 'Content Type: image/png', 'Bytes: iVBORw0KGgoAAAAN'], { name: 'a.png', contentType: 'image/png', bytes: 'iVBORw0KGgoAAAAN' }).lines;
 * // ['a.png · PNG · 12 bytes']
 */
export function withFiles(lines: string[], value: unknown): SaidWithFiles {
  if (lines.length === 0 || value === undefined || value === null) {
    return { lines, files: NO_FILES };
  }
  const found: Found[] = [];
  find(value, found);
  if (found.length === 0) return { lines, files: NO_FILES };
  const byHeld = new Map<string, Found[]>();
  for (const one of found) {
    const held = byHeld.get(one.held);
    if (held === undefined) byHeld.set(one.held, [one]);
    else held.push(one);
  }
  const parsed = lines.map(valueLineOf);
  const dropped = new Set<number>();
  const said = new Map<number, Found>();
  /** The lines that take the dash of an item whose first line left. */
  const dashed = new Set<number>();
  parsed.forEach((line, at) => {
    if (dropped.has(at)) return;
    const candidates = byHeld.get(line.value);
    if (candidates === undefined) return;
    const place = placeOf(candidates, parsed, at);
    if (place === undefined) return;
    said.set(at, place.found);
    const gone = [place.nameAt, place.typeAt].filter((index) => index !== undefined);
    for (const index of gone) dropped.add(index);
    if (gone.some((index) => parsed[index]?.bullet === true)) {
      const first = siblingsOf(parsed, at).find((index) => !dropped.has(index));
      if (first !== undefined) dashed.add(first);
    }
  });
  if (said.size === 0) return { lines, files: NO_FILES };
  const out: string[] = [];
  const files = new Map<number, SaidFile>();
  parsed.forEach((line, at) => {
    if (dropped.has(at)) return;
    const bullet = line.bullet || dashed.has(at);
    const lead = `${' '.repeat(line.indent - (bullet ? 2 : 0))}${bullet ? '- ' : ''}`;
    const one = said.get(at);
    if (one === undefined) {
      const text = lines[at] ?? '';
      out.push(dashed.has(at) ? `${lead}${text.slice(line.indent)}` : text);
      return;
    }
    // A value of its own keeps the label of the place it fills; a record's own member says nothing more.
    const label = one.record === undefined ? line.label : undefined;
    files.set(out.length, label === undefined ? { file: one.file } : { file: one.file, label });
    out.push(`${lead}${label === undefined ? '' : `${label}: `}${fileWords(one.file)}`);
  });
  return { lines: out, files };
}
