// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// THE CODING ASSISTANT'S WORKSPACE, AS THE BROWSER SEES IT. Before a
// turn the pane sends the browser's drafts, and the vibe agent writes
// them into a folder that holds every agent of the namespace as it
// runs; after the turn it answers what the coding assistant left, and
// the pane takes that into the browser's drafts. This file holds the
// rules of both ways that need no browser: what a draft is sent as,
// which drafts fit in one message, what is done with each part of a
// turn's result, when a line falls back on the package, and how the
// results of a conversation are taken in their order.

import type {
  AssistantDraft,
  AssistantDraftFile,
  AssistantOutcome,
  AssistantResultDraft,
  AssistantResultLine,
} from '../gateway/types.gen.js';
import { excludedFile, folderOfLine } from './files.js';
import type { FileStanding, PackageRecord } from './files.js';

/** The most bytes of its own that one message carries to the plane. */
export const MAX_MESSAGE_BYTES = 64 * 1024 * 1024;

/** A file the pane took from a turn's result: its hash, and the result
 * that holds it, by which a later message sends it. */
export interface TakenFile {
  sha256: string;
  conversation: string;
  turn: string;
}

/** What a turn sent of a draft: what the browser's draft held then. */
export interface SentDraft {
  /** The sha256 of its text. */
  text: string;
  /** The package it was made over. */
  base?: string;
  /** The keys of the files chosen in this browser that it held. */
  keys: string[];
}

/** The part of a draft that tells whether it is as it was sent. */
export interface DraftShape {
  text: string;
  base?: string;
  files?: readonly { key: string }[];
}

/** What a draft holds, as a turn records what it sent of it. */
export function sentOf(draft: DraftShape, textHash: string): SentDraft {
  return {
    text: textHash,
    ...(draft.base === undefined ? {} : { base: draft.base }),
    keys: (draft.files ?? []).map((file) => file.key).sort(),
  };
}

/**
 * Whether a draft is as a turn sent it: the same text, over the same
 * package, with the same files chosen in this browser. A file chosen
 * again is another key, so a draft whose file was chosen anew is
 * another draft. Asked of the draft as the browser holds it at the
 * write, with nothing waited for.
 */
export function sameAsSent(draft: DraftShape, sent: SentDraft, textHash: string): boolean {
  if (textHash !== sent.text || draft.base !== sent.base) return false;
  const keys = (draft.files ?? []).map((file) => file.key).sort();
  return keys.length === sent.keys.length && keys.every((key, at) => key === sent.keys[at]);
}

/** A file of a line as the pane sends it, before its bytes are read. */
export interface FileToSend {
  path: string;
  sha256: string;
  /** The key the browser keeps its bytes under, where it is the draft's own. */
  key?: string;
  /** Its size, where it is the draft's own. */
  size?: number;
  /** The result that holds it, where the pane took it from one. */
  from?: { conversation: string; turn: string };
}

/** A draft as the pane sends it, its own files' bytes still to read. */
export interface DraftToSend {
  agentId: string;
  base?: string;
  text: string;
  lines: { place: string; folder: boolean; files: FileToSend[] }[];
}

/**
 * The lines of a draft as a message sends them: every line that names
 * a file or a folder, with every file the browser holds for it. A file
 * chosen in this browser goes with its bytes, or by its hash and its
 * turn where the pane took it from a result; a file of the package goes
 * by its hash alone, which the plane finds in what runs. A line with no
 * file behind it goes with none.
 *
 * @param standings - How the draft's lines stand, as the Source tab reads them.
 * @param hashOf - The hash of a chosen file's bytes, by its key; none where the browser no longer holds them.
 * @param taken - The file the pane took from a result, by its key.
 * @param record - The record of the package the draft was made over.
 * @returns The lines, or the words of why the draft stays in the browser.
 */
export function linesToSend(
  standings: readonly FileStanding[],
  hashOf: (key: string) => string | undefined,
  taken: (key: string) => TakenFile | undefined,
  record: PackageRecord | undefined,
): DraftToSend['lines'] | string {
  const lines: DraftToSend['lines'] = [];
  for (const line of standings) {
    const excluded = excludedFile(line);
    if (excluded) return excluded;
    const place = line.named.place;
    if (place === undefined) return `${line.named.entry} names a path outside the workspace`;
    if (line.standing === 'reading' || line.standing === 'unread') {
      return 'the package it was made over could not be read';
    }
    const files: FileToSend[] = [];
    for (const file of line.files) {
      if ('waiting' in file.from) {
        const key = file.from.waiting;
        const known = taken(key);
        const sha256 = known?.sha256 ?? hashOf(key);
        if (sha256 === undefined) {
          return `this browser no longer keeps the file chosen for ${line.named.entry}`;
        }
        files.push(
          known === undefined
            ? { path: file.rel, sha256, key, size: file.size }
            : {
                path: file.rel,
                sha256,
                key,
                size: file.size,
                from: { conversation: known.conversation, turn: known.turn },
              },
        );
      } else {
        const sha256 = record?.[file.from.carried]?.sha256;
        if (sha256 === undefined) return 'the package it was made over could not be read';
        files.push({ path: file.rel, sha256 });
      }
    }
    lines.push({ place, folder: folderOfLine(line) !== undefined, files });
  }
  return lines;
}

/** How many bytes of its own a draft carries in a message: the files
 * the plane holds nowhere. */
export function bytesOf(draft: DraftToSend): number {
  let sum = 0;
  for (const line of draft.lines) {
    for (const file of line.files) {
      if (file.from === undefined && file.key !== undefined) sum += file.size ?? 0;
    }
  }
  return sum;
}

/** A draft that stays in the browser, with the words the fill is told. */
export interface DraftLeft {
  agentId: string;
  why: string;
}

/**
 * Which drafts one message carries: in the order of their ids, while
 * their own bytes fit. A draft that no longer fits stays in the
 * browser, and is named.
 */
export function withinBound(
  drafts: readonly DraftToSend[],
  bound: number = MAX_MESSAGE_BYTES,
): { sent: DraftToSend[]; left: DraftLeft[] } {
  const sent: DraftToSend[] = [];
  const left: DraftLeft[] = [];
  let used = 0;
  for (const draft of [...drafts].sort((a, b) => compare(a.agentId, b.agentId))) {
    const own = bytesOf(draft);
    if (used + own > bound) {
      left.push({
        agentId: draft.agentId,
        why: 'its files do not fit in one message beside the drafts before it',
      });
      continue;
    }
    used += own;
    sent.push(draft);
  }
  return { sent, left };
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * A draft as the gateway's document takes it. A file of the draft's
 * own goes with its bytes; one the pane took from a result goes by that
 * result, unless the plane answered that the result no longer holds it,
 * and then with its bytes.
 *
 * @param bytesOfKey - The bytes of a chosen file in base64, by its key.
 * @param byBytes - The hashes of the files to send with their bytes, whatever result holds them.
 */
export function draftAsSent(
  draft: DraftToSend,
  bytesOfKey: (key: string) => string | undefined,
  byBytes: ReadonlySet<string> = new Set(),
): AssistantDraft {
  return {
    agentId: draft.agentId,
    ...(draft.base === undefined ? {} : { base: draft.base }),
    text: draft.text,
    lines: draft.lines.map((line) => ({
      place: line.place,
      folder: line.folder,
      files: line.files.map((file): AssistantDraftFile => {
        const own = file.key === undefined ? undefined : bytesOfKey(file.key);
        if (file.from !== undefined && !byBytes.has(file.sha256)) {
          return { path: file.path, sha256: file.sha256, from: file.from };
        }
        if (own !== undefined) return { path: file.path, sha256: file.sha256, bytes: own };
        return { path: file.path, sha256: file.sha256 };
      }),
    })),
  };
}

/** The result of a turn, as the pane takes it. */
export interface TurnResult {
  outcomes: AssistantOutcome[];
  drafts: AssistantResultDraft[];
}

/** What a part of a result asks of a draft, before the draft is looked at. */
export interface Planned {
  agentId: string;
  plan: 'replace' | 'drop' | 'aside' | 'make' | 'beside';
  told?: AssistantResultDraft;
}

/**
 * What each part of a turn's result asks of the browser's drafts, BY
 * ITS OUTCOME. A changed draft is replaced by the coding assistant's
 * version; a deployed one is dropped, since it runs; a removed or
 * discarded one is set aside; a source the coding assistant made or
 * changed where no draft was sent is made a draft; and an edit at the
 * place of a draft that was not written stands beside it. AN ANSWER
 * WITH NO OUTCOME FOR A DRAFT THAT WAS SENT IS NOT WHOLE, and nothing is
 * dropped or set aside by it.
 *
 * @param sent - The drafts the turn's fill was sent, by agent id.
 */
export function planOf(
  result: TurnResult,
  sent: ReadonlySet<string>,
): { planned: Planned[]; whole: boolean } {
  const told = new Map<string, AssistantResultDraft>();
  for (const draft of result.drafts) if (draft.beside !== true) told.set(draft.agentId, draft);
  const outcomes = new Map(result.outcomes.map((one) => [one.agentId, one.outcome]));
  const whole = [...sent].every((agentId) => outcomes.has(agentId));
  const planned: Planned[] = [];
  for (const [agentId, outcome] of outcomes) {
    const version = told.get(agentId);
    if (outcome === 'changed' && version !== undefined) {
      planned.push({ agentId, plan: 'replace', told: version });
    } else if (outcome === 'deployed' && whole) planned.push({ agentId, plan: 'drop' });
    else if ((outcome === 'discarded' || outcome === 'removed') && whole) {
      planned.push({ agentId, plan: 'aside' });
    }
  }
  for (const draft of result.drafts) {
    if (draft.beside === true)
      planned.push({ agentId: draft.agentId, plan: 'beside', told: draft });
    else if (!outcomes.has(draft.agentId)) {
      planned.push({ agentId: draft.agentId, plan: 'make', told: draft });
    }
  }
  return { planned, whole };
}

/** How the browser's draft stands at the write: none; as the turn sent
 * it; holding what the result brings already, taken before; or another,
 * which the person changed since it was sent. */
export type Standing = 'none' | 'as-sent' | 'holds-told' | 'other';

/** What the write does. */
export type Act = 'replace' | 'drop' | 'aside' | 'make' | 'beside' | 'bytes' | 'nothing';

/**
 * WHAT IS DONE TO A DRAFT, ASKED AT ITS WRITE. A draft the person
 * changed since it was sent is theirs: nothing of it is replaced,
 * dropped or set aside, and the coding assistant's version stands beside
 * it. A draft that already holds what the result brings was taken
 * before, and only the bytes the browser lost are kept again. A draft
 * that is gone was dropped or set aside meanwhile, and the outcome finds
 * none.
 */
export function actAtWrite(planned: Planned['plan'], standing: Standing): Act {
  if (standing === 'holds-told') return 'bytes';
  switch (planned) {
    case 'replace':
      return standing === 'as-sent' ? 'replace' : standing === 'other' ? 'beside' : 'nothing';
    case 'drop':
      return standing === 'as-sent' ? 'drop' : 'nothing';
    case 'aside':
      return standing === 'as-sent' ? 'aside' : 'nothing';
    case 'make':
    case 'beside':
      return standing === 'none' ? 'make' : 'beside';
  }
}

/** A file of a draft's line, as a taking compares it: the line it is
 * of, its path under that line, and its hash, where the pane knows it. */
export interface FileOfLine {
  /** The path of the line that names it, as written. */
  written: string;
  /** Its path under the folder the line names; empty for the file the line names itself. */
  rel: string;
  sha256: string | undefined;
}

/**
 * Whether a draft holds exactly what a taking of a result would write:
 * the same text, and the same files line by line, each by its path and
 * its hash, no file more and none less, an emptied line among them. A
 * file whose hash the pane does not know holds nothing.
 *
 * @param draftFiles - The draft's own files, as the browser holds them.
 * @param toldFiles - The files a taking of the result writes into the draft.
 */
export function holdsTold(
  textHash: string,
  toldTextHash: string,
  draftFiles: readonly FileOfLine[],
  toldFiles: readonly FileOfLine[],
): boolean {
  if (textHash !== toldTextHash || draftFiles.length !== toldFiles.length) return false;
  const named = (file: FileOfLine): string | undefined =>
    file.sha256 === undefined ? undefined : `${file.written}\n${file.rel}\n${file.sha256}`;
  const counts = new Map<string, number>();
  for (const file of toldFiles) {
    const name = named(file);
    if (name === undefined) return false;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  for (const file of draftFiles) {
    const name = named(file);
    const left = name === undefined ? undefined : counts.get(name);
    if (name === undefined || left === undefined || left === 0) return false;
    counts.set(name, left - 1);
  }
  return true;
}

/**
 * Whether a line of a told draft falls back on the package: where the
 * package the browser reads for it at the write holds exactly that
 * line's files, every file told is carried, and no file of the package
 * for that line is missing from them. Otherwise the line's files are
 * kept whole by the browser.
 *
 * @param line - The line as the result tells it.
 * @param inPackage - Each told file's name in the package, by its path under the line's place.
 * @param record - The record of the package the browser reads for the agent now; none where it cannot be read.
 * @param prefix - The name the line's own file has in the package, which a folder's files begin with.
 */
export function fallsBack(
  line: AssistantResultLine,
  inPackage: (path: string) => string,
  record: PackageRecord | undefined,
  prefix: string,
): boolean {
  if (record === undefined || line.files.length === 0) return false;
  for (const file of line.files) {
    if (!file.carried) return false;
    if (record[inPackage(file.path)]?.sha256 !== file.sha256) return false;
  }
  const told = new Set(line.files.map((file) => inPackage(file.path)));
  for (const name of Object.keys(record)) {
    if ((name === prefix || name.startsWith(`${prefix}/`)) && !told.has(name)) return false;
  }
  return true;
}

/** How the taking of a turn stands in this browser: begun, kept whole,
 * or let be by the reader. */
export type TakingState = 'started' | 'kept' | 'let';

/** What a window does with a turn that ended after its `after`. */
export type Recovery = 'take' | 'offer' | 'pass';

/**
 * What is done with a turn that ended after the browser's `after`, by
 * the state the browser kept of its taking: one never begun is taken
 * by itself; one begun and not kept is offered, since a draft that
 * taking made may have been discarded since; one kept or let be is
 * passed over. Where the browser keeps no state at all, every turn is
 * offered.
 */
export function recoveryOf(state: TakingState | undefined, statesKept: boolean): Recovery {
  if (!statesKept) return 'offer';
  if (state === 'kept' || state === 'let') return 'pass';
  if (state === 'started') return 'offer';
  return 'take';
}

/**
 * How far `after` moves: through the turns in a row, from the one after
 * it, whose taking was kept whole or let be, up to the last such turn. A
 * number the window holds no turn of that waits, one whose message never
 * reached the plane, is passed: only a turn that waits for its taking
 * holds `after` back.
 *
 * @param after - The last turn whose taking the browser kept.
 * @param states - The state of each turn's taking, by its number.
 * @param waiting - The numbers of the turns whose taking is not settled.
 */
export function afterThrough(
  after: number,
  states: Readonly<Record<string, TakingState | undefined>>,
  waiting: ReadonlySet<number> = new Set(),
): number {
  const settled = Object.entries(states)
    .filter(([, state]) => state === 'kept' || state === 'let')
    .map(([number]) => Number(number));
  const top = Math.max(after, ...settled);
  let at = after;
  while (at < top) {
    const next = at + 1;
    const state = states[String(next)];
    if (state !== 'kept' && state !== 'let' && waiting.has(next)) break;
    at = next;
  }
  return at;
}
