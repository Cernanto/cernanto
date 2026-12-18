// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { excludedFromUpload } from '@cernanto/package-format/browser';
import { labelEntries, scanSource, setLabel } from './source.js';
import type { LabelName, Scope } from './source.js';

// THE FILES A SOURCE NAMES. A source grants its code a file or a folder
// (`file:prompts/judge.md`, `file:notes/`), may implement a document
// kept beside it (`openapi:orders/openapi.yaml`), and grants its tests
// files of their own. A file is no line of the source: it is bytes that
// travel with it. A compile takes them from what a deploy uploads, each
// at the place the source names it from, and the package the compile
// answers carries them. So a browser, which has no folder, sends with
// every deploy each file the source names: one chosen in it, which
// waits in the browser until then, or the one the agent's package
// already carries, read back from the plane.
//
// The rules of where a file stands are the compiler's and the cli's,
// read here the same way: a path is taken from the folder the source
// lies in, or from the workspace's root where it opens with a slash; a
// package carries a file under its own name and a folder's files under
// the folder's name, the code's under `files/` and the tests' under
// `tests/assets/`.

/** A file larger than this is refused by the compile, and by the screen before it. */
export const MAX_FILE_BYTES = 64 * 1024 * 1024;
/** What a deploy sends, all told, is held to what the cli sends of a workspace. */
export const MAX_UPLOAD_BYTES = 64 * 1024 * 1024;

const FILE_GRANT_PATH = /^\/?(?:[^/\\\0]+\/)*[^/\\\0]*$/;

/** Whether a written path is one a source may name a file by. */
export function isFileGrantPath(path: string): boolean {
  return FILE_GRANT_PATH.test(path) && path.replace(/\/+$/, '') !== '';
}

/** A line of a source that names a file or a folder. */
export interface NamedFile {
  /** The entry as the source writes it: `file:prompts/judge.md`. */
  entry: string;
  /** The path as written, after the kind's word. */
  written: string;
  scope: Scope;
  label: 'Uses' | 'Implements';
  /** Where it stands in a workspace, from its root; none where the path leaves the workspace. */
  place: string | undefined;
  /** The name a package carries it under: the last part of its place. */
  name: string;
}

/**
 * Where a written path stands in a workspace, from its root: taken from
 * the folder the agent's source lies in, or from the root where it
 * opens with a slash. None where the path leaves the workspace or names
 * nothing.
 */
export function placeOf(agentId: string, written: string): string | undefined {
  const parts = written.startsWith('/') ? [] : agentId.split('/').slice(0, -1);
  for (const part of written.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (parts.length === 0) return undefined;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.length === 0 ? undefined : parts.join('/');
}

/** The entry a path is named by under a label: a file, or the document an agent implements. */
export function entryOf(label: 'Uses' | 'Implements', written: string): string {
  return `${label === 'Implements' ? 'openapi' : 'file'}:${written}`;
}

/** The lines of a source that name a file or a folder, in the source's order. */
export function namedFiles(text: string, agentId: string): NamedFile[] {
  const labels = scanSource(text);
  const out: NamedFile[] = [];
  const take = (entry: string, scope: Scope, label: 'Uses' | 'Implements'): void => {
    const written = entry.slice(entry.indexOf(':') + 1);
    if (!isFileGrantPath(written)) return;
    const place = placeOf(agentId, written);
    const name = (place ?? written.replace(/\/+$/, '')).split('/').at(-1) ?? '';
    out.push({ entry, written, scope, label, place, name });
  };
  for (const entry of labels.head.uses)
    if (entry.startsWith('file:')) take(entry, 'source', 'Uses');
  // An agent implements one document; one that is no address is a file beside the source.
  const document = labels.head.implements.find((entry) => entry.startsWith('openapi:'));
  if (document !== undefined) take(document, 'source', 'Implements');
  for (const entry of labels.tests?.uses ?? []) {
    if (entry.startsWith('file:')) take(entry, 'tests', 'Uses');
  }
  return out;
}

/** What a package says it holds: each file's weight and its hash. */
export type PackageRecord = Record<string, { size: number; sha256: string }>;

/** A file a package carries for a line of its source. */
export interface CarriedFile {
  /** Its name in the package: `files/reply.md`. */
  inPackage: string;
  /** Its path under the folder the line names; empty for the file the line names itself. */
  rel: string;
  size: number;
  sha256: string;
}

/** The folder of a package that carries the files of a part of its source. */
function folderOf(scope: Scope): string {
  return scope === 'tests' ? 'tests/assets/' : 'files/';
}

/**
 * The name a package carries a file of a line under: the line's own
 * name in the folder of its part of the source, and a folder's file
 * under the folder's name.
 *
 * @param named - The line that names the file or the folder.
 * @param rel - The file's path under the folder the line names; empty for the file the line names itself.
 * @example inPackageOf({ scope: 'tests', name: 'notes' }, 'a.md'); // 'tests/assets/notes/a.md'
 */
export function inPackageOf(named: Pick<NamedFile, 'scope' | 'name'>, rel: string): string {
  return `${folderOf(named.scope)}${named.name}${rel === '' ? '' : `/${rel}`}`;
}

/** The files a package carries for a line of a source: the file of the
 * line's own name, or every file under a folder of that name. */
export function carriedOf(named: NamedFile, record: PackageRecord | undefined): CarriedFile[] {
  const folder = folderOf(named.scope);
  const out: CarriedFile[] = [];
  for (const [path, entry] of Object.entries(record ?? {})) {
    if (!path.startsWith(folder)) continue;
    const under = path.slice(folder.length);
    if (under === named.name) out.push({ inPackage: path, rel: '', ...entry });
    else if (under.startsWith(`${named.name}/`)) {
      out.push({ inPackage: path, rel: under.slice(named.name.length + 1), ...entry });
    }
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

/** A file chosen in this browser, which waits for the next deploy. Its
 * bytes are kept by the browser under its key; this is what a draft
 * holds of it. */
export interface WaitingFile {
  /** The key its bytes are kept under. */
  key: string;
  scope: Scope;
  /** The path of the line that names it, as written. */
  written: string;
  /** Its path under the folder the line names; empty for the file the line names itself. */
  rel: string;
  /** The file's own name, as it was chosen. */
  name: string;
  size: number;
  /** Its kind, as the browser read it. */
  type: string;
}

/** One file of a line, and where its bytes are. */
export interface StandingFile {
  /** Where a deploy sends it: its place in a workspace. */
  place: string;
  rel: string;
  name: string;
  size: number;
  from: { waiting: string } | { carried: string };
}

/**
 * How a line that names files stands: with files chosen in this browser
 * that wait for a deploy, with the files the agent's package carries,
 * with none at all, or naming a place outside the workspace; and, where
 * what the package carries is not known, `reading` while its record is
 * read and `unread` once that reading failed.
 */
export interface FileStanding {
  named: NamedFile;
  standing: 'waiting' | 'carried' | 'missing' | 'outside' | 'excluded' | 'reading' | 'unread';
  files: StandingFile[];
}

/** How the record of the package an agent runs is at hand: read, which
 * a package that does not exist is too; still being read; or not
 * readable. */
export type RecordAtHand = 'read' | 'reading' | 'failed';

/**
 * How every line of a source that names files stands. Files chosen in
 * this browser for a line are the line's files, whole: a folder chosen
 * again is the folder as it was chosen. A line with none chosen has the
 * files the package carries under its name. A RECORD THAT WAS NOT READ
 * IS NO EMPTY PACKAGE: a line that would stand on the package is then
 * said to wait for that reading, and never to have no file behind it,
 * which would tell its reader to choose one or to take the line away.
 *
 * @param record - What the package says it holds; nothing for an agent that has none, and where it was not read.
 * @param atHand - How that record is at hand.
 */
export function fileStandings(
  text: string,
  agentId: string,
  waiting: readonly WaitingFile[],
  record: PackageRecord | undefined,
  atHand: RecordAtHand = 'read',
): FileStanding[] {
  return namedFiles(text, agentId).map((named): FileStanding => {
    const { place } = named;
    if (place === undefined) return { named, standing: 'outside', files: [] };
    if (excludedFromUpload(place)) return { named, standing: 'excluded', files: [] };
    const at = (rel: string): string => (rel === '' ? place : `${place}/${rel}`);
    const chosen = waiting.filter(
      (file) => file.scope === named.scope && file.written === named.written,
    );
    if (chosen.length > 0) {
      return {
        named,
        standing: 'waiting',
        files: chosen.map((file) => ({
          place: at(file.rel),
          rel: file.rel,
          name: file.rel === '' ? named.name : (file.rel.split('/').at(-1) ?? file.name),
          size: file.size,
          from: { waiting: file.key },
        })),
      };
    }
    if (atHand !== 'read') {
      return { named, standing: atHand === 'reading' ? 'reading' : 'unread', files: [] };
    }
    const carried = carriedOf(named, record);
    return {
      named,
      standing: carried.length > 0 ? 'carried' : 'missing',
      files: carried.map((file) => ({
        place: at(file.rel),
        rel: file.rel,
        name: file.rel === '' ? named.name : (file.rel.split('/').at(-1) ?? named.name),
        size: file.size,
        from: { carried: file.inPackage },
      })),
    };
  });
}

/** Whether a line of a source names the path a chosen file waits for, in the file's own part of the source. */
function namedBy(named: readonly NamedFile[], file: WaitingFile): boolean {
  return named.some((one) => one.scope === file.scope && one.written === file.written);
}

/**
 * The files chosen in this browser that wait for a line of a source: a
 * deploy sends a file for the line that names it, so one that no line
 * names is sent by no deploy.
 *
 * @param text - The source.
 * @param agentId - Its agent's id.
 * @param waiting - The files that wait with the draft.
 */
export function waitingForALine(
  text: string,
  agentId: string,
  waiting: readonly WaitingFile[],
): WaitingFile[] {
  if (waiting.length === 0) return [];
  const named = namedFiles(text, agentId);
  return waiting.filter((file) => namedBy(named, file));
}

/**
 * THE FILES THAT A CHANGE OF A SOURCE LEAVES WITH NO LINE: each waited
 * for a line the source named before the change and names no more, a
 * line that was taken away or a document that an address took the place
 * of. They leave with their line. A file that no line named before the
 * change is no business of this change: a reader who is typing a line
 * may have it half written.
 *
 * @param before - The source before the change.
 * @param after - The source after it.
 * @param agentId - Its agent's id.
 * @param waiting - The files that wait with the draft, after the change's own choosing.
 */
export function leftWithNoLine(
  before: string,
  after: string,
  agentId: string,
  waiting: readonly WaitingFile[],
): WaitingFile[] {
  if (waiting.length === 0 || before === after) return [];
  const was = namedFiles(before, agentId);
  const is = namedFiles(after, agentId);
  return waiting.filter((file) => namedBy(was, file) && !namedBy(is, file));
}

function excludedWords(place: string): string {
  return `${place} is excluded from uploads. Choose a path without node_modules or dot-prefixed names.`;
}

/** A written grant or one of its files that a workspace upload would skip. */
export function excludedFile(line: FileStanding): string | undefined {
  if (line.standing === 'excluded') return excludedWords(line.named.written);
  const file = line.files.find((one) => excludedFromUpload(one.place));
  return file === undefined ? undefined : excludedWords(file.place);
}

/** Why a deploy of a source waits for its files, in words; none where every named file is at hand. */
export function filesTrouble(standings: readonly FileStanding[]): string | undefined {
  for (const line of standings) {
    const excluded = excludedFile(line);
    if (excluded) return excluded;
  }
  const outside = standings.find((one) => one.standing === 'outside');
  if (outside !== undefined) {
    return `${outside.named.entry} names a place outside the workspace: Deploy waits.`;
  }
  if (standings.some((one) => one.standing === 'unread')) {
    return 'The files this source names could not be read: Deploy waits.';
  }
  if (standings.some((one) => one.standing === 'reading')) {
    return 'The files this source names are being read: Deploy waits.';
  }
  const missing = standings.filter((one) => one.standing === 'missing');
  if (missing.length === 0) return undefined;
  const first = missing[0]?.named.entry ?? '';
  return missing.length === 1
    ? `${first} has no file behind it: choose its file, or remove the entry. Deploy waits.`
    : `${first} and ${String(missing.length - 1)} more have no file behind them: choose their files, or remove the entries. Deploy waits.`;
}

// A DEPLOY CARRIES ONE FILE AT A PLACE. A place of the workspace is
// claimed by every line that names it: by two drafts of one deploy,
// and by two lines of one source, its own and its tests' among them,
// which a compile reads from the one folder its source lies in. THE
// SOURCES OF A DEPLOY ARE FILES OF IT TOO, each at the place its agent's
// id names, so a file that a line names there is one more claim on that
// place. AND A FOLDER THAT A LINE NAMES GOES AS THAT LINE HOLDS IT: the
// line's files are its folder, whole, so a file that another line puts
// under the folder, and that the folder's own line does not hold, would
// make of it another folder than its reader chose or its package
// carries. WHAT GOES AT A PLACE IS DECIDED HERE AND NOWHERE ELSE: the
// judgement that lets a deploy begin and the gathering that sends its
// bytes both ask this, so neither can send what the other did not judge.

/** One file that a line of a source would send to a place of the workspace. */
export interface PlaceClaim {
  /** The draft whose line names it. */
  draft: string;
  /** The line that names it, among its draft's: the files of one line are one listing. */
  line: string;
  /** Its place in the workspace, from the root. */
  place: string;
  size: number;
  /** What its bytes hash to; unknown while they were not read. */
  sha256: string | undefined;
  /** The reader chose it in this browser: it stands over the copy a package carries. */
  chosen: boolean;
  /** The place of the folder its line names, where the line names one. */
  folder?: string | undefined;
  /** It is the draft's own source, which goes with every deploy of the draft. */
  source?: boolean | undefined;
}

/** The place a draft's own source stands at in a workspace. */
export function sourcePlace(agentId: string): string {
  return `${agentId}.cern.md`;
}

/** The claim a draft's own source makes on its place: the reader's own text, which stands over any copy of it that a package carries as a file. */
export function sourceClaim(agentId: string, source: { sha256: string; size: number }): PlaceClaim {
  return {
    draft: agentId,
    line: 'its source',
    place: sourcePlace(agentId),
    size: source.size,
    sha256: source.sha256,
    chosen: true,
    source: true,
  };
}

type PlaceTrouble = 'reading' | 'different' | 'folder' | 'file-and-folder' | 'excluded';

/** Every ancestor that must be a directory for this file to exist. */
function* parentsOf(place: string): Generator<string> {
  for (let i = place.indexOf('/'); i !== -1; i = place.indexOf('/', i + 1)) {
    yield place.slice(0, i);
  }
}

/** What a deploy carries at one place, or why it can carry nothing there. */
export type PlaceVerdict<C extends PlaceClaim = PlaceClaim> =
  | {
      place: string;
      /** The claim whose file goes. */
      goes: C;
      /** Every claim on the place. */
      claims: C[];
      /** The claims it stands over: copies that a package carries, of other bytes. */
      over: C[];
    }
  | {
      /** The place; for a folder, the folder's own. */
      place: string;
      /** `reading`: a file's bytes were not read yet. `different`: two files that cannot both
       * go. `folder`: a line puts a file under a folder that the folder's own line does not hold. */
      trouble: PlaceTrouble;
      claims: C[];
    };

/**
 * What goes at each place that some claims name, the places in their
 * order. One claim on a place goes. Several agree where their bytes are
 * the same, and the place goes once. A FILE THE READER CHOSE STANDS
 * OVER THE COPY A PACKAGE CARRIES, whose line then gets the chosen file
 * too, since the workspace holds one file there. Two chosen files of
 * different bytes cannot both go, and neither can two copies that
 * packages carry: nothing says which the reader means. Whether two
 * files are the same is told by their bytes alone, so a place that
 * several claim waits until every one of them was read. A folder that
 * a line names is told beside its files: where another line names a
 * place under it that the folder's own line does not hold, the folder
 * cannot go as either holds it.
 *
 * @param claims - Every file that every line of the sources would send, the sources themselves among them.
 */
export function placesOf<C extends PlaceClaim>(claims: readonly C[]): PlaceVerdict<C>[] {
  const byPlace = new Map<string, C[]>();
  for (const claim of claims) {
    const named = byPlace.get(claim.place);
    if (named === undefined) byPlace.set(claim.place, [claim]);
    else named.push(claim);
  }
  // Check ancestors before choosing whose bytes to send. A file blocks
  // every descendant, even when the two claims have identical bytes.
  const blocked = new Map<string, C[]>();
  for (const [place, named] of byPlace) {
    for (const parent of parentsOf(place)) {
      const file = byPlace.get(parent);
      if (!file) continue;
      const involved = blocked.get(parent) ?? [...file];
      involved.push(...named);
      blocked.set(parent, involved);
    }
  }
  const told: PlaceVerdict<C>[] = [...byPlace].map(([place, named]): PlaceVerdict<C> => {
    if (excludedFromUpload(place)) return { place, trouble: 'excluded', claims: named };
    const involved = blocked.get(place);
    if (involved) return { place, trouble: 'file-and-folder', claims: involved };
    const [only] = named;
    if (only !== undefined && named.length === 1) {
      return { place, goes: only, claims: named, over: [] };
    }
    if (named.some((one) => one.sha256 === undefined)) {
      return { place, trouble: 'reading', claims: named };
    }
    const chosen = named.filter((one) => one.chosen);
    const among = chosen.length > 0 ? chosen : named;
    const [goes] = among;
    if (goes === undefined || among.some((one) => one.sha256 !== goes.sha256)) {
      return { place, trouble: 'different', claims: named };
    }
    return { place, goes, claims: named, over: named.filter((one) => one.sha256 !== goes.sha256) };
  });
  // The folders, each as the lines that name it hold it.
  const folders = new Map<string, Map<string, C[]>>();
  for (const claim of claims) {
    if (claim.folder === undefined) continue;
    const lines = folders.get(claim.folder) ?? new Map<string, C[]>();
    const key = `${claim.draft}\n${claim.line}`;
    lines.set(key, [...(lines.get(key) ?? []), claim]);
    folders.set(claim.folder, lines);
  }
  for (const [folder, lines] of folders) {
    const involved = new Set<C>();
    for (const [key, own] of lines) {
      const holds = new Set(own.map((one) => one.place));
      const strangers = claims.filter(
        (one) =>
          `${one.draft}\n${one.line}` !== key &&
          one.place.startsWith(`${folder}/`) &&
          !holds.has(one.place),
      );
      if (strangers.length === 0) continue;
      for (const one of [...own, ...strangers]) involved.add(one);
    }
    if (involved.size > 0) told.push({ place: folder, trouble: 'folder', claims: [...involved] });
  }
  return told.sort((a, b) => a.place.localeCompare(b.place));
}

/**
 * Why a place that several claim holds a deploy, in words.
 *
 * @param place - The place; for a folder, the folder's own.
 * @param trouble - What is the matter there.
 * @param owners - The names of the drafts that claim it, each once.
 */
export function placeTroubleWords(
  place: string,
  trouble: PlaceTrouble,
  owners: readonly string[],
): string {
  const who = owners.length === 1 ? `two lines of ${owners[0] ?? ''}` : owners.join(' and ');
  if (trouble === 'excluded') return excludedWords(place);
  if (trouble === 'file-and-folder') {
    return `${place} is both a file and a folder for ${owners.join(' and ')}. Rename one before deploying.`;
  }
  if (trouble === 'folder') return `${place}/: ${who} name this folder with different files in it.`;
  return trouble === 'reading'
    ? `${place}: ${who} name it, and its files are being read.`
    : `${place}: ${who} name it with different files.`;
}

/** The place of the folder a line names, where the line names one: its files stand under it. */
export function folderOfLine(line: Pick<FileStanding, 'named' | 'files'>): string | undefined {
  return line.files.some((file) => file.rel !== '') ? line.named.place : undefined;
}

/** The name a line of a source goes by among the lines of its draft. */
export function lineOf(named: Pick<NamedFile, 'scope' | 'entry'>): string {
  return `${named.scope}:${named.entry}`;
}

/**
 * Whether the files of one source's lines may claim one place between
 * them: two files at one place, a file at the place of the source
 * itself, or a file of one line under the folder of another. Whether
 * they then agree is told by their bytes, which is asked only here.
 *
 * @param standings - How the lines of the source stand.
 * @param agentId - Its agent's id.
 */
export function namesAPlaceTwice(standings: readonly FileStanding[], agentId: string): boolean {
  const files = standings.flatMap((line) =>
    line.files.map((file) => ({ place: file.place, line })),
  );
  const places = new Set([sourcePlace(agentId), ...files.map((file) => file.place)]);
  if (places.size !== files.length + 1) return true;
  for (const place of places) {
    for (const parent of parentsOf(place)) if (places.has(parent)) return true;
  }
  return standings.some((line) => {
    const folder = folderOfLine(line);
    return (
      folder !== undefined &&
      files.some((file) => file.line !== line && file.place.startsWith(`${folder}/`))
    );
  });
}

/**
 * Why one source's own files hold its deploy, as its own line says it:
 * two of its lines name one place with files that cannot both go, a
 * line names a file at the place of the source itself, or two of its
 * lines hold one folder differently.
 *
 * @param claims - Every file the lines of the one source would send, and its source.
 * @returns The words, or nothing where every place has its one file.
 */
export function ownPlacesTrouble(claims: readonly PlaceClaim[]): string | undefined {
  const found = placesOf(claims).find((one) => 'trouble' in one);
  if (found === undefined || !('trouble' in found)) return undefined;
  if (found.trouble === 'excluded') return excludedWords(found.place);
  if (found.trouble === 'file-and-folder') {
    return `${found.place} is both a file and a folder. Rename one before deploying.`;
  }
  if (found.trouble === 'folder') {
    return `${found.place}/ is named by two lines with different files in it, and a deploy carries one folder at a place: Deploy waits.`;
  }
  if (found.trouble === 'reading') {
    return `${found.place} is named by two lines, and its files are being read: Deploy waits.`;
  }
  return found.claims.some((one) => one.source === true)
    ? `${found.place} is the place of this source itself, and a line names another file there: Deploy waits.`
    : `${found.place} is named by two lines with different files, and a deploy carries one file at a place: choose one file for both. Deploy waits.`;
}

/**
 * WHETHER A PACKAGE HOLDS WHAT A DEPLOY SENT OF ITS AGENT: the source
 * as it was sent, every file that went up for it, by its bytes, and in
 * each folder that went up nothing more than went. A source alone does
 * not tell it: a draft may change a file and no word of the source, and
 * another deploy of the same source with other files is then no deploy
 * of that draft. WHAT CANNOT BE TOLD DID NOT SHIP: where files chosen
 * in the browser went up and nothing was kept of what the package was
 * to carry, as with a deploy that an earlier form of this page kept,
 * the package is not taken to hold them.
 *
 * @param sent - The source that was sent; what the package was to carry, each file's name in the package to its hash; the folders of the package that went up whole; and how many files chosen in the browser went up.
 * @param held - The package's own source, and its record of the files it carries.
 */
export function holdsWhatWasSent(
  sent: {
    text: string;
    carries: Readonly<Record<string, string>> | undefined;
    folders?: readonly string[] | undefined;
    chosen?: number | undefined;
  },
  held: { source: string; record: PackageRecord | undefined },
): boolean {
  if (held.source !== sent.text) return false;
  if ((sent.chosen ?? 0) > 0 && sent.carries === undefined) return false;
  const carries = sent.carries ?? {};
  const record = held.record ?? {};
  for (const [inPackage, sha256] of Object.entries(carries)) {
    if (record[inPackage]?.sha256 !== sha256) return false;
  }
  // A folder went up whole: the package carries nothing in it that did not go.
  return (sent.folders ?? []).every((folder) =>
    Object.keys(record).every((name) => !name.startsWith(folder) || name in carries),
  );
}

/** The agent's own folder, named for it: the usual place of its files. */
function ownFolder(agentId: string): string {
  return agentId.split('/').at(-1) ?? agentId;
}

/** The path a chosen file is offered under: in the agent's own folder, by its name. */
export function offeredPath(agentId: string, name: string, folder = false): string {
  return `${ownFolder(agentId)}/${name}${folder ? '/' : ''}`;
}

/**
 * Why a file's or a folder's name cannot be named on a label's line;
 * none for one that can. A label's entries stand on one line, a comma
 * between two, so a name with a comma would read as two entries.
 */
export function nameTrouble(name: string): string | undefined {
  if (name.trim() === '' || name !== name.trim()) return `"${name}" is no name for an entry.`;
  if (excludedFromUpload(name)) return excludedWords(name);
  if (/[,\\\0\n]/.test(name)) {
    return `"${name}" holds a character a label's line cannot carry: give the file another name.`;
  }
  return undefined;
}

/** A file as it was chosen: the file, and its path under the folder it
 * was chosen in, empty for a file chosen by itself. */
export interface Chosen {
  rel: string;
  file: File;
}

/** What one choosing gave: files chosen by themselves, or a folder with the files under it. */
export interface Picked {
  folder: string | undefined;
  files: Chosen[];
}

/** A line that files chosen on the computer are written as, with the files behind it. */
export interface PickedLine {
  written: string;
  files: Chosen[];
}

/**
 * Why some chosen files cannot be taken, in words; none where they can.
 *
 * @param names - The names the lines would be written by.
 * @param files - The files chosen.
 * @param weigh - Writes a weight in words.
 */
export function pickedRefusal(
  names: readonly string[],
  files: readonly Chosen[],
  weigh: (bytes: number) => string,
): string | undefined {
  const named = names.map(nameTrouble).find((words) => words !== undefined);
  if (named !== undefined) return named;
  const excluded = files.find((one) => excludedFromUpload(one.rel));
  if (excluded) return excludedWords(excluded.rel);
  const heavy = files.find((one) => one.file.size > MAX_FILE_BYTES);
  return heavy === undefined
    ? undefined
    : `${heavy.file.name} weighs ${weigh(heavy.file.size)}: a deploy takes a file of ${weigh(MAX_FILE_BYTES)} at most.`;
}

/**
 * The lines that files chosen for a label are written as: each file a
 * line of its own, in the agent's own folder under its name, and a
 * folder chosen whole one line. A label that takes one document takes
 * the first file alone.
 *
 * @param agentId - The agent whose source the lines are written into.
 * @param label - The label the files were chosen for.
 * @param picked - What the choosing gave.
 * @param weigh - Writes a weight in words.
 * @returns The lines, or why the files cannot be taken, in words.
 */
export function linesOfPicked(
  agentId: string,
  label: 'Uses' | 'Implements',
  picked: Picked,
  weigh: (bytes: number) => string,
): { lines: PickedLine[] } | { refused: string } {
  const whole = picked.folder !== undefined && label === 'Uses' ? picked.folder : undefined;
  const files = label === 'Implements' ? picked.files.slice(0, 1) : picked.files;
  if (files.length === 0) return { refused: 'The folder holds no file.' };
  const refused = pickedRefusal(
    whole === undefined ? files.map((one) => one.file.name) : [whole],
    files,
    weigh,
  );
  if (refused !== undefined) return { refused };
  return {
    lines:
      whole === undefined
        ? files.map((one) => ({
            written: offeredPath(agentId, one.file.name),
            files: [{ rel: '', file: one.file }],
          }))
        : [{ written: offeredPath(agentId, whole, true), files }],
  };
}

/** A source with a line's entry written another way: the same line, the same place among its entries. */
export function withEntryAs(
  text: string,
  scope: Scope,
  name: LabelName,
  from: string,
  to: string,
): string {
  const held = labelEntries(text, scope, name);
  if (!held.includes(from) || held.includes(to)) return text;
  return setLabel(
    text,
    scope,
    name,
    held.map((entry) => (entry === from ? to : entry)),
  );
}

/** A source without one entry of a label. */
export function withoutEntry(text: string, scope: Scope, name: LabelName, entry: string): string {
  const held = labelEntries(text, scope, name);
  return held.includes(entry)
    ? setLabel(
        text,
        scope,
        name,
        held.filter((one) => one !== entry),
      )
    : text;
}

/** A file as it is shown: text to read, a picture, or neither. */
export type FileLook = 'text' | 'picture' | 'other';

/** How a file is shown, by its name: the kinds a source grants its code as text, and pictures. */
export function lookOf(name: string): FileLook {
  if (/\.(png|jpe?g|gif|webp|avif|bmp|ico)$/i.test(name)) return 'picture';
  if (
    /\.(md|markdown|txt|text|json|jsonl|ya?ml|toml|ini|env|csv|tsv|xml|html?|css|js|mjs|cjs|ts|tsx|jsx|sql|sh|py|rb|go|rs|java|kt|c|h|cpp|pem|crt|key|pub|log|conf|cfg|properties|graphql|proto|svg)$/i.test(
      name,
    ) ||
    !name.includes('.')
  ) {
    return 'text';
  }
  return 'other';
}

/** Whether bytes read as text: no byte a text never holds among its first. */
export function readsAsText(bytes: Uint8Array): boolean {
  const most = Math.min(bytes.length, 8192);
  for (let at = 0; at < most; at += 1) {
    // Below the tab stand the bytes a text never holds, the zero among them.
    if ((bytes[at] ?? 0) < 9) return false;
  }
  return true;
}
