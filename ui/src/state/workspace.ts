// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useSyncExternalStore } from 'react';

import { plane, unwrap } from '../api/plane.js';
import { readPackageFile } from '../api/queries.js';
import * as gateway from '../gateway/sdk.gen.js';
import type {
  AssistantChangesResult,
  AssistantMissing,
  AssistantResultDraft,
  AssistantResultFile,
} from '../gateway/types.gen.js';
import { fileStandings, inPackageOf, namedFiles } from '../model/files.js';
import type { PackageRecord, RecordAtHand, WaitingFile } from '../model/files.js';
import { MANIFEST, packageOf, SOURCE } from '../model/package.js';
import {
  actAtWrite,
  draftAsSent,
  fallsBack,
  holdsTold,
  linesToSend,
  planOf,
  sameAsSent,
  sentOf,
  withinBound,
} from '../model/workspace.js';
import type {
  Act,
  DraftLeft,
  DraftToSend,
  FileOfLine,
  Planned,
  SentDraft,
  Standing,
  TakenFile,
  TurnResult,
} from '../model/workspace.js';
import {
  currentDraft,
  currentDrafts,
  draftLocked,
  dropDraft,
  saveDraft,
  setAsideIf,
  shownDrafts,
  withFiles,
} from './drafts.js';
import type { Draft } from './drafts.js';
import { base64Of, drawFileKey, dropBytes, keepBytes, readBytes } from './files.js';
import { getPref, prefKept, prefKeys, setPref, usePref } from './prefs.js';
import { sha256Hex } from './sha256.js';

// THE DRAFTS GO TO THE CODING ASSISTANT'S FOLDER, AND WHAT IT LEFT COMES
// BACK INTO THEM. A message sends every draft of the page's namespace,
// each as the browser's own deploy would gather it; the turn's result
// is taken back draft by draft, each write looking at the draft in the
// same step, under the browser's lock of its id, so a draft the person
// changed since it was sent is never written over.

/** The word the files the pane took from a result are kept under, each by its key. */
const TAKEN = 'vibe.file.';
/** The word the marks on a draft are kept under, each by its agent's id. */
const MARK = 'vibe.mark.';

/** The file the pane took from a result, by the key its bytes are kept under. */
function takenFile(key: string): TakenFile | undefined {
  return getPref<TakenFile | undefined>(TAKEN + key, undefined);
}

/** What the pane tells of a draft beside its text: that the coding
 * assistant changed it too, and the lines it emptied. */
export interface DraftMark {
  conversation: string;
  turn: string;
  /** The coding assistant's version stands beside the person's draft. */
  beside?: boolean;
  /** The places of the lines the coding assistant left with no file. */
  emptied?: string[];
}

/** The mark on an agent's draft, heard as it changes. */
export function useDraftMark(agentId: string): DraftMark | undefined {
  return usePref<DraftMark | undefined>(MARK + agentId, undefined)[0];
}

/** Takes a mark off a draft: the person chose. */
export function dropDraftMark(agentId: string): void {
  setPref(MARK + agentId, undefined);
}

function markDraft(agentId: string, mark: DraftMark): void {
  setPref(MARK + agentId, mark);
}

/** The drafts whose files this window alone holds: the browser did not keep a taking whole. */
const alone = new Set<string>();
const aloneHeard = new Set<() => void>();

/** Whether this window alone holds the files a result wrote into a draft. */
export function useWindowAlone(agentId: string): boolean {
  return useSyncExternalStore(
    (heard) => {
      aloneHeard.add(heard);
      return () => {
        aloneHeard.delete(heard);
      };
    },
    () => alone.has(agentId),
  );
}

/**
 * Lets go of what the pane keeps for drafts that are gone: the record of
 * a file it took that no draft names, and a mark on a draft that stands
 * no more.
 */
export function sweepTaken(): void {
  const drafts = currentDrafts();
  const named = new Set(
    Object.values(drafts).flatMap((draft) => (draft.files ?? []).map((file) => file.key)),
  );
  for (const key of prefKeys(TAKEN)) {
    if (!named.has(key.slice(TAKEN.length))) setPref(key, undefined);
  }
  for (const key of prefKeys(MARK)) {
    if (drafts[key.slice(MARK.length)] === undefined) setPref(key, undefined);
  }
}

function textHash(text: string): string {
  return sha256Hex(new TextEncoder().encode(text));
}

/** What a message's fill is given, gathered from the browser's drafts. */
export interface Gathered {
  /** The drafts the fill carries, their own files' bytes not yet read. */
  drafts: DraftToSend[];
  /** The drafts that stay in the browser, with the words. */
  left: DraftLeft[];
  /** What the turn sent of each draft it carries. */
  sent: Record<string, SentDraft>;
  /** The bytes of each draft's own file, in base64, by its key. */
  bytes: Map<string, string>;
}

/** The record of a package, as the Source tab reads it. */
async function recordOf(
  digest: string,
): Promise<{ record: PackageRecord | undefined; atHand: RecordAtHand }> {
  try {
    const manifest = JSON.parse(await readPackageFile(digest, MANIFEST)) as {
      record?: PackageRecord;
    };
    return { record: manifest.record, atHand: 'read' };
  } catch {
    return { record: undefined, atHand: 'failed' };
  }
}

/**
 * Gathers every draft of the page's namespace for a message, as the
 * browser's own deploy would: the source, the package it was made over,
 * and every file of every line, the draft's own by their bytes, the
 * package's by their hashes, and the ones the pane took from a result
 * by that result. A draft that was discarded and can still be put back
 * is no draft. A draft that cannot be sent, or whose bytes no longer
 * fit beside the drafts before it, stays in the browser and is named.
 */
export async function gatherDrafts(signal: AbortSignal): Promise<Gathered> {
  const drafts = Object.values(shownDrafts(currentDrafts())).filter(
    (draft) => draft.discarded === undefined,
  );
  const hashes = new Map<string, string>();
  const blobs = new Map<string, Blob>();
  const ready: DraftToSend[] = [];
  const left: DraftLeft[] = [];
  const sent: Record<string, SentDraft> = {};
  for (const draft of drafts) {
    signal.throwIfAborted();
    const names = namedFiles(draft.text, draft.id);
    let record: PackageRecord | undefined;
    let atHand: RecordAtHand = 'read';
    if (names.length > 0 && draft.base !== undefined) {
      ({ record, atHand } = await recordOf(draft.base));
    }
    const waiting = draft.files ?? [];
    for (const file of waiting) {
      if (takenFile(file.key) !== undefined || hashes.has(file.key)) continue;
      const bytes = await readBytes(file.key);
      if (bytes === undefined) continue;
      blobs.set(file.key, bytes);
      hashes.set(file.key, sha256Hex(new Uint8Array(await bytes.arrayBuffer())));
    }
    const standings = fileStandings(draft.text, draft.id, waiting, record, atHand);
    const lines = linesToSend(standings, (key) => hashes.get(key), takenFile, record);
    if (typeof lines === 'string') {
      left.push({ agentId: draft.id, why: lines });
      continue;
    }
    ready.push({
      agentId: draft.id,
      ...(draft.base === undefined ? {} : { base: draft.base }),
      text: draft.text,
      lines,
    });
    sent[draft.id] = sentOf(draft, textHash(draft.text));
  }
  const within = withinBound(ready);
  const bytes = new Map<string, string>();
  for (const draft of within.sent) {
    for (const line of draft.lines) {
      for (const file of line.files) {
        if (file.from !== undefined || file.key === undefined) continue;
        const blob = blobs.get(file.key);
        if (blob !== undefined) bytes.set(file.key, await base64Of(blob));
      }
    }
  }
  return {
    drafts: within.sent,
    left: [...left, ...within.left],
    sent: sentOnly(sent, within.sent),
    bytes,
  };
}

/** What the turn sent of the drafts that go, and of no other. */
function sentOnly(
  sent: Readonly<Record<string, SentDraft>>,
  going: readonly DraftToSend[],
): Record<string, SentDraft> {
  const ids = new Set(going.map((draft) => draft.agentId));
  return Object.fromEntries(Object.entries(sent).filter(([agentId]) => ids.has(agentId)));
}

/**
 * Gathers again after the plane answered that a result no longer holds
 * some files: each goes with its bytes where the browser holds them,
 * and a draft whose bytes it does not hold, or that no longer fits,
 * stays in the browser with the words.
 */
export async function gatherAgain(
  gathered: Gathered,
  missing: readonly AssistantMissing[],
): Promise<Gathered> {
  const lost = new Map<string, Set<string>>();
  for (const one of missing) {
    const hashes = lost.get(one.agentId) ?? new Set<string>();
    hashes.add(one.sha256);
    lost.set(one.agentId, hashes);
  }
  const bytes = new Map(gathered.bytes);
  const left = [...gathered.left];
  const ready: DraftToSend[] = [];
  for (const draft of gathered.drafts) {
    const hashes = lost.get(draft.agentId);
    if (hashes === undefined) {
      ready.push(draft);
      continue;
    }
    let lacking: string | undefined;
    const lines = [];
    for (const line of draft.lines) {
      const files = [];
      for (const file of line.files) {
        if (file.from === undefined || !hashes.has(file.sha256) || file.key === undefined) {
          files.push(file);
          continue;
        }
        const blob = await readBytes(file.key);
        if (blob === undefined) {
          lacking = `this browser no longer keeps the file ${line.place}${file.path === '' ? '' : `/${file.path}`}`;
          break;
        }
        bytes.set(file.key, await base64Of(blob));
        files.push({ path: file.path, sha256: file.sha256, key: file.key, size: blob.size });
      }
      if (lacking !== undefined) break;
      lines.push({ ...line, files });
    }
    if (lacking !== undefined) left.push({ agentId: draft.agentId, why: lacking });
    else ready.push({ ...draft, lines });
  }
  const within = withinBound(ready);
  return {
    drafts: within.sent,
    left: [...left, ...within.left],
    sent: sentOnly(gathered.sent, within.sent),
    bytes,
  };
}

/** The drafts as the fill's body carries them. */
export function draftsOfFill(gathered: Gathered): ReturnType<typeof draftAsSent>[] {
  return gathered.drafts.map((draft) => draftAsSent(draft, (key) => gathered.bytes.get(key)));
}

/** A turn's result, every page of it asked. */
export type Changes =
  | { ended: false; state: string; call?: string; run?: string; stop: boolean }
  | { ended: true; own: true }
  | { ended: true; own: false; result: TakenResult };

/** A turn's result as the pane takes it: every part of it, every page asked. */
export type TakenResult = Required<
  Pick<AssistantChangesResult, 'outcomes' | 'deployed' | 'unresolved' | 'drafts'>
>;

/** The hashes of the files the pane took from results whose bytes the
 * browser can still read: a file named in the record and lost from the
 * database is asked of the plane again. */
async function readableTaken(): Promise<Set<string>> {
  const have = new Set<string>();
  for (const key of prefKeys(TAKEN)) {
    const sha = getPref<TakenFile | undefined>(key, undefined)?.sha256;
    if (sha === undefined || have.has(sha)) continue;
    if ((await readBytes(key.slice(TAKEN.length))) !== undefined) have.add(sha);
  }
  return have;
}

/**
 * Asks a turn's result, every page of it, the files the browser holds
 * already, readably, left out by their hashes.
 */
export async function changesOf(conversation: string, turn: string): Promise<Changes> {
  const have = await readableTaken();
  const bytes = new Map<string, string>();
  let first: AssistantChangesResult | undefined;
  for (let page = 0; page < 64; page += 1) {
    const answer = unwrap(
      await gateway.assistantChanges({
        client: plane,
        body: { conversation, turn, have: [...have] },
      }),
      "the turn's changes",
    );
    if (answer.state !== undefined) {
      return {
        ended: false,
        state: answer.state,
        ...(answer.call === undefined ? {} : { call: answer.call }),
        ...(answer.run === undefined ? {} : { run: answer.run }),
        stop: answer.stop === true,
      };
    }
    if (answer.own === true) return { ended: true, own: true };
    first ??= answer;
    for (const draft of answer.drafts ?? []) {
      for (const line of draft.lines ?? []) {
        for (const file of line.files) {
          if (file.bytes !== undefined) {
            bytes.set(file.sha256, file.bytes);
            have.add(file.sha256);
          }
        }
      }
    }
    if ((answer.left ?? []).length === 0) break;
  }
  const result = first ?? {};
  const drafts = (result.drafts ?? []).map((draft) => ({
    ...draft,
    ...(draft.lines === undefined
      ? {}
      : {
          lines: draft.lines.map((line) => ({
            ...line,
            files: line.files.map((file) => {
              const found = bytes.get(file.sha256);
              return found === undefined ? file : { ...file, bytes: found };
            }),
          })),
        }),
  }));
  return {
    ended: true,
    own: false,
    result: {
      outcomes: result.outcomes ?? [],
      deployed: result.deployed ?? [],
      unresolved: result.unresolved ?? [],
      drafts,
    },
  };
}

/** The bytes of a told file: from the answer, or from a file the pane took before with the same hash. */
async function toldBytes(
  file: AssistantResultFile,
): Promise<{ blob: Blob; key?: string } | undefined> {
  for (const key of prefKeys(TAKEN)) {
    const known = getPref<TakenFile | undefined>(key, undefined);
    if (known?.sha256 !== file.sha256) continue;
    const fileKey = key.slice(TAKEN.length);
    const blob = await readBytes(fileKey);
    if (blob !== undefined) return { blob, key: fileKey };
  }
  if (file.bytes === undefined) return undefined;
  const binary = atob(file.bytes);
  const out = new Uint8Array(binary.length);
  for (let at = 0; at < binary.length; at += 1) out[at] = binary.charCodeAt(at);
  return { blob: new Blob([out]) };
}

/** A told draft made ready for the browser: its files kept, and what the person is told of it. */
interface Prepared {
  files: WaitingFile[];
  /** Each of `files` by its line, its path and its hash, in the same order. */
  compared: FileOfLine[];
  /** The keys kept for it now, which are let go where it is not written. */
  fresh: string[];
  /** Whether every file was kept by the browser itself. */
  kept: boolean;
  /** The places of its lines that hold no file. */
  emptied: string[];
  /** The deployed text it was made over, where it is of an agent that ran. */
  baseText?: string;
  /** Whether a file could not be had at all. */
  lacking: boolean;
}

/**
 * The package the Source tab reads each agent's files from, by agent id:
 * the active version's, as the editor takes it (`packageOf`), so a
 * line falls back on the package only where that very package holds
 * its files.
 */
async function editorPackages(): Promise<Map<string, string>> {
  const shipped = unwrap(await gateway.agents({ client: plane }), 'the agents');
  const out = new Map<string, string>();
  for (const entry of shipped.agents) {
    const versions = shipped.versions.filter((one) => one.agentId === entry.agentId);
    const digest = packageOf({ entry }, versions);
    if (digest !== undefined) out.set(entry.agentId, digest);
  }
  return out;
}

/**
 * Makes a told draft's files ready, line by line: a line falls back on
 * the package where the package the Source tab reads for its agent now
 * holds exactly that line's files, and its files are kept whole
 * otherwise, the package's among them.
 *
 * @param editorDigest - The package the Source tab reads for the agent now; none for an agent that does not run.
 */
async function prepare(
  told: AssistantResultDraft,
  conversation: string,
  turn: string,
  editorDigest: string | undefined,
): Promise<Prepared> {
  const out: Prepared = {
    files: [],
    compared: [],
    fresh: [],
    kept: true,
    emptied: [],
    lacking: false,
  };
  const base = told.base;
  const record = editorDigest === undefined ? undefined : (await recordOf(editorDigest)).record;
  if (base !== undefined && told.kind === 'changed') {
    try {
      out.baseText = await readPackageFile(base, SOURCE);
    } catch {
      // The draft stands with no deployed text to hold it against.
    }
  }
  const names = namedFiles(told.text, told.agentId);
  for (const line of told.lines ?? []) {
    if (line.emptied === true) out.emptied.push(line.place);
    const named = names.find((one) => one.place === line.place);
    if (named === undefined) continue;
    const inPackage = (path: string): string => inPackageOf(named, line.folder ? path : '');
    if (fallsBack(line, inPackage, record, inPackageOf(named, ''))) continue;
    for (const file of line.files) {
      const found = await toldBytes(file);
      if (found === undefined) {
        out.lacking = true;
        continue;
      }
      let key = found.key;
      if (key === undefined) {
        key = drawFileKey();
        out.fresh.push(key);
        if (!(await keepBytes(key, found.blob))) out.kept = false;
        setPref(TAKEN + key, { sha256: file.sha256, conversation, turn } satisfies TakenFile);
        if (!prefKept(TAKEN + key)) out.kept = false;
      }
      const rel = line.folder ? file.path : '';
      out.files.push({
        key,
        scope: named.scope,
        written: named.written,
        rel,
        name: rel === '' ? named.name : (rel.split('/').at(-1) ?? named.name),
        size: file.size,
        type: '',
      });
      out.compared.push({ written: named.written, rel, sha256: file.sha256 });
    }
  }
  return out;
}

/** How a draft stands at the write. A draft holds what the result
 * brings only where its text and its files are exactly what a taking
 * of the result would write. */
function standingOf(
  draft: Draft | undefined,
  sent: SentDraft | undefined,
  told: AssistantResultDraft | undefined,
  ready: Prepared | undefined,
): Standing {
  if (draft === undefined || draft.discarded !== undefined) return 'none';
  const hash = textHash(draft.text);
  if (told !== undefined && ready !== undefined && draft.base === told.base) {
    const own = (draft.files ?? []).map((file): FileOfLine => ({
      written: file.written,
      rel: file.rel,
      sha256: takenFile(file.key)?.sha256,
    }));
    if (holdsTold(hash, textHash(told.text), own, ready.compared)) return 'holds-told';
  }
  if (sent !== undefined && sameAsSent(draft, sent, hash)) return 'as-sent';
  return 'other';
}

/** What a taking did, to tell the person. */
export interface Taken {
  /** Whether the browser kept the whole taking. */
  kept: boolean;
  /** Whether the answer was whole: it carried an outcome for every draft sent. */
  whole: boolean;
  /** The drafts whose version stands beside the person's own. */
  beside: string[];
  /** The drafts a file of which could not be had. */
  lacking: string[];
}

/**
 * TAKES A TURN'S RESULT INTO THE BROWSER'S DRAFTS, each part by its
 * outcome and by whether the draft is as the turn sent it, asked at its
 * write. A taking that the browser did not keep whole leaves the drafts
 * it wrote known to this window alone.
 *
 * @param sent - What the turn sent of each draft; none where the window no longer knows.
 */
export async function takeResult(
  conversation: string,
  turn: string,
  result: TurnResult,
  sent: Readonly<Record<string, SentDraft>>,
): Promise<Taken> {
  const { planned, whole } = planOf(result, new Set(Object.keys(sent)));
  const taken: Taken = { kept: true, whole, beside: [], lacking: [] };
  const wrote: string[] = [];
  const editors = planned.some((one) => one.told !== undefined)
    ? await editorPackages()
    : new Map<string, string>();
  for (const one of planned) {
    const act = await takeOne(
      one,
      conversation,
      turn,
      sent[one.agentId],
      taken,
      editors.get(one.agentId),
    );
    if (act === 'replace' || act === 'make' || act === 'bytes') wrote.push(one.agentId);
    if (act === 'beside') taken.beside.push(one.agentId);
  }
  for (const agentId of wrote) {
    if (!prefKept(`draft.${agentId}`)) taken.kept = false;
  }
  if (!taken.kept) {
    for (const agentId of wrote) alone.add(agentId);
    for (const heard of aloneHeard) heard();
  }
  return taken;
}

async function takeOne(
  one: Planned,
  conversation: string,
  turn: string,
  sent: SentDraft | undefined,
  taken: Taken,
  editorDigest: string | undefined,
): Promise<Act> {
  const { agentId, told } = one;
  if (one.plan === 'aside') {
    const done = await setAsideIf(
      agentId,
      (draft) => sent !== undefined && sameAsSent(draft, sent, textHash(draft.text)),
    );
    return done ? 'aside' : 'nothing';
  }
  if (one.plan === 'drop') {
    return draftLocked(agentId, (draft): Act => {
      const act = actAtWrite('drop', standingOf(draft, sent, undefined, undefined));
      if (act === 'drop' && draft !== undefined) {
        // It runs: its files went up with the deploy that shipped it.
        dropDraft(agentId);
        const keys = (draft.files ?? []).map((file) => file.key);
        if (keys.length > 0) void dropBytes(keys);
      }
      return act;
    });
  }
  if (told === undefined) return 'nothing';
  const ready = await prepare(told, conversation, turn, editorDigest);
  if (!ready.kept) taken.kept = false;
  if (ready.lacking) {
    // A draft is never written with the files that could be read alone:
    // it stays as it is, and the taking is not whole.
    taken.lacking.push(agentId);
    forgetFresh(ready);
    return 'nothing';
  }
  const act = await draftLocked(agentId, (draft): Act => {
    const chosen = actAtWrite(one.plan, standingOf(draft, sent, told, ready));
    const updatedAt = new Date().toISOString();
    if (chosen === 'replace' && draft !== undefined) {
      saveDraft(withFiles({ ...draft, text: told.text, updatedAt }, ready.files));
    } else if (chosen === 'make') {
      const made: Draft = withFiles(
        {
          id: agentId,
          text: told.text,
          ...(told.base === undefined ? {} : { base: told.base }),
          ...(ready.baseText === undefined ? {} : { baseText: ready.baseText }),
          updatedAt,
        },
        ready.files,
      );
      saveDraft(made);
    }
    return chosen;
  });
  // Taken before: the bytes the browser lost are kept again, under the
  // keys the draft names, and nothing else is done.
  if (act === 'bytes') await keepLost(agentId, told);
  if (act === 'beside') markDraft(agentId, { conversation, turn, beside: true });
  else if ((act === 'replace' || act === 'make') && ready.emptied.length > 0) {
    markDraft(agentId, { conversation, turn, emptied: ready.emptied });
  }
  // The files kept for a version that was not written are nobody's.
  if (act !== 'replace' && act !== 'make' && act !== 'bytes') forgetFresh(ready);
  return act;
}

/** Lets go of the files a preparing kept for a version that was not written. */
function forgetFresh(ready: Prepared): void {
  if (ready.fresh.length === 0) return;
  for (const key of ready.fresh) setPref(TAKEN + key, undefined);
  void dropBytes(ready.fresh);
}

/** Keeps again, under the keys a draft names, the bytes the browser lost of its files. */
async function keepLost(agentId: string, told: AssistantResultDraft): Promise<void> {
  const bySha = new Map<string, AssistantResultFile>();
  for (const line of told.lines ?? []) for (const file of line.files) bySha.set(file.sha256, file);
  for (const file of currentDraft(agentId)?.files ?? []) {
    if ((await readBytes(file.key)) !== undefined) continue;
    const sha = takenFile(file.key)?.sha256;
    const found = sha === undefined ? undefined : bySha.get(sha);
    const bytes = found === undefined ? undefined : await toldBytes(found);
    if (bytes !== undefined) await keepBytes(file.key, bytes.blob);
  }
}

/**
 * The coding assistant's version of a draft, read from the turn's
 * result, which the plane keeps with the conversation: what the Diff of
 * a draft that both changed shows, and what the person takes.
 */
export async function versionOf(
  mark: DraftMark,
  agentId: string,
): Promise<AssistantResultDraft | undefined> {
  const changes = await changesOf(mark.conversation, mark.turn);
  if (!changes.ended || changes.own) return undefined;
  return changes.result.drafts.find((draft) => draft.agentId === agentId);
}

/** How taking the coding assistant's version came out: taken; the
 * draft or its mark changed while the version was read, and nothing was
 * written; or the plane keeps the version no longer. */
export type VersionTaken = 'taken' | 'changed' | 'gone';

/**
 * Takes the coding assistant's version of a draft that both changed, in
 * the place of the person's own: its text and its files. THE DRAFT THE
 * PERSON LOOKED AT IS THE ONE REPLACED: it is captured at the press,
 * with the mark it carried, and held to both again under the draft's
 * lock at the write; where either changed while the version was read,
 * nothing is written, and the person looks again.
 */
export async function takeVersion(mark: DraftMark, agentId: string): Promise<VersionTaken> {
  const before = currentDraft(agentId);
  if (before === undefined) return 'changed';
  const seen = sentOf(before, textHash(before.text));
  const told = await versionOf(mark, agentId);
  if (told === undefined) return 'gone';
  const ready = await prepare(
    told,
    mark.conversation,
    mark.turn,
    (await editorPackages()).get(agentId),
  );
  if (ready.lacking) {
    forgetFresh(ready);
    return 'gone';
  }
  const done = await draftLocked(agentId, (draft) => {
    const now = getPref<DraftMark | undefined>(MARK + agentId, undefined);
    const markStands = now?.conversation === mark.conversation && now.turn === mark.turn;
    if (draft === undefined || !markStands || !sameAsSent(draft, seen, textHash(draft.text))) {
      return false;
    }
    saveDraft(
      withFiles({ ...draft, text: told.text, updatedAt: new Date().toISOString() }, ready.files),
    );
    return true;
  });
  if (!done) {
    forgetFresh(ready);
    return 'changed';
  }
  dropDraftMark(agentId);
  return 'taken';
}

/** Whether a draft stands under an id, as the browser holds it now. */
export function draftStands(agentId: string): boolean {
  return currentDraft(agentId) !== undefined;
}
