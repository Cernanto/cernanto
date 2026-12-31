// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { storagePrefix } from '../api/connection.js';
import { waitingForALine } from '../model/files.js';
import type { WaitingFile } from '../model/files.js';
import { entriesNaming, renamedIn, withEntryAt, withoutAgent } from '../model/source.js';
import type { LabelName, Scope } from '../model/source.js';
import {
  dropBytes,
  filesNamedBy,
  giveBack,
  releaseBytes,
  sweepBytes,
  withholdBytes,
} from './files.js';
import { useMemo, useSyncExternalStore } from 'react';

import { keptIn } from './namespace.js';
import {
  getPref,
  getPrefs,
  prefKept,
  prefKeys,
  prefsOfEveryNamespace,
  prefStored,
  setPref,
  usePrefKept,
  usePrefs,
} from './prefs.js';

// A draft is an edit that was not deployed. It is kept in this
// browser's storage, not in its memory alone, so the reader goes to
// other agents, reloads the window or closes it, and the draft is there
// at the return. A draft is this browser's: another browser, another
// machine and another reader do not see it, and clearing the browser's
// data loses it. A draft is on the plane only in the folder of a
// conversation with the coding assistant, where a message carries it,
// and it compiles nothing: a compile starts when the reader presses
// Deploy, or when the coding assistant deploys it.
//
// Each draft is kept under a key of its own. A window that saves one
// draft writes that draft and no other, so two windows that edit two
// agents never write over each other, and what one window holds of a
// draft the browser did not take is not replaced by another window's
// save of another draft.

/** One draft: an agent's source as the reader left it. */
export interface Draft {
  /** The agent's id; free while the agent was never deployed. */
  id: string;
  text: string;
  /** The package the draft was opened on; none for a new agent. */
  base?: string;
  /** The deployed text it was opened on: one step back, and what "changed" is held against. */
  baseText?: string;
  /** The files chosen in this browser for the source, which wait for
   * the next deploy: what is known of each, its bytes kept apart. A
   * draft may hold files and the very text the agent runs: a file
   * chosen in the place of one the agent carries changes no line. */
  files?: WaitingFile[];
  updatedAt: string;
  /** Set on a draft that was discarded and can still be put back: it is
   * no draft to any screen but the one that offers to put it back, and
   * it keeps its id and its files for as long as it is offered. */
  discarded?: Discarded;
}

/** An entry a discard took out of another draft, with where it stood. */
export interface TakenEntry {
  /** The draft the entry was taken out of. */
  from: string;
  scope: Scope;
  label: LabelName;
  /** The entry as the source wrote it. */
  entry: string;
  /** Its place among its label's entries, from zero. */
  place: number;
}

/** What a discarded draft keeps of its discard. */
export interface Discarded {
  /** When it was discarded. */
  at: string;
  /** The entries that named it in the other drafts, which left with it. */
  took: TakenEntry[];
}

/** The word every draft's key begins with; its agent's id follows. */
const FAMILY = 'draft.';
/** The one record every window rewrote, before a draft had its own key. */
const AS_ONE_RECORD = 'drafts';

/** Whether a draft stands under an id. */
export function draftHeld(drafts: Record<string, Draft>, agentId: string): boolean {
  return Object.hasOwn(drafts, agentId);
}

/** The draft kept under an id as it stands now, or none. */
export function currentDraft(agentId: string): Draft | undefined {
  return getPref<Draft | undefined>(FAMILY + agentId, undefined);
}

/** Every draft the browser keeps as it stands now, by agent id, outside
 * a component: the discarded ones that can still be put back among
 * them, since each still stands under its id. */
export function currentDrafts(): Record<string, Draft> {
  return getPrefs<Draft>(FAMILY);
}

/** The drafts a screen shows and counts: a discarded one is none, to
 * every screen but the one that offers to put it back. */
export function shownDrafts(drafts: Record<string, Draft>): Record<string, Draft> {
  const marked = Object.values(drafts).some((draft) => draft.discarded !== undefined);
  if (!marked) return drafts;
  return Object.fromEntries(
    Object.entries(drafts).filter(([, draft]) => draft.discarded === undefined),
  );
}

/** Keeps a draft as it stands now, over what was kept under its id. */
export function saveDraft(draft: Draft): void {
  setPref(FAMILY + draft.id, draft);
}

/** Forgets the draft under an id. The bytes of the files that waited
 * with it are left: a draft given another id leaves its old one so. */
export function dropDraft(agentId: string): void {
  setPref(FAMILY + agentId, undefined);
}

/** Forgets a draft for good, the files that waited with it among it. */
export function discardDraft(agentId: string): void {
  const draft = currentDraft(agentId);
  // A draft this window offered to put back is offered no more.
  unhold(agentId);
  dropDraft(agentId);
  const keys = (draft?.files ?? []).map((file) => file.key);
  if (keys.length > 0) void dropBytes(keys);
}

/** A draft with the files that wait for it, and no word of files where none does. */
export function withFiles(draft: Draft, files: readonly WaitingFile[]): Draft {
  const rest: Draft = { ...draft };
  delete rest.files;
  return files.length === 0 ? rest : { ...rest, files: [...files] };
}

// A DRAFT IS PLACED UNDER AN ID BY ONE WINDOW AT A TIME. Placing one, a
// new draft or a draft given another id, is a look at the id's key and
// a write to it, and for a move the removal of the old key after. A
// browser's storage has no transaction between its windows, and a
// window reads its own write back before another window's has reached
// it, so two windows that place two drafts under one id at the same
// instant would each find it free, each write it, and the draft of one
// would be gone, its old key removed with it. So a window first takes
// the browser's own lock on the id, which the browser gives to one
// window of the two, and holds it a while after it wrote: long past
// the time a write takes to show in the other windows, which from then
// on find the id held when they look. A window that is not given the
// lock places nothing.
//
// Where the browser offers a page no lock between its windows, one not
// served securely, the look and the write are made as they are, and
// NOTHING IS REMOVED: a draft given another id there stays under its
// old one as well. Two windows that give two drafts one id at the same
// instant then leave the last under that id, and each draft where it
// was. The reader discards the one under the old id from its own
// screen, where they see what they discard.

/** How long a window goes on holding an id's lock after it placed a
 * draft under it. */
const CLAIM_HELD_MS = 2000;

/** The ids this window holds the lock of. */
const claims = new Set<string>();

/** The lock of an id's key, among the browser's own: the key as the
 * page's namespace keeps it, so two namespaces' agents of one id each
 * have a lock. */
function lockOf(agentId: string): string {
  return `${storagePrefix}${keptIn(`${FAMILY}${agentId}`)}`;
}

/**
 * Does one thing to an id's key while no other window of the browser
 * places a draft under that id. Answers what the thing answered, and
 * `undefined`, the thing not done, where another window holds the id.
 * The thing is told whether this window holds the id alone: it does
 * not where the browser offers the page no lock, and what it does then
 * is done beside whatever another window does at that instant.
 */
function claimed<T>(agentId: string, act: (alone: boolean) => T): Promise<T | undefined> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  // This window holds the id's own lock already.
  if (claims.has(agentId)) return Promise.resolve(act(true));
  if (locks === undefined) return Promise.resolve(act(false));
  return new Promise((resolve, reject) => {
    let answered = false;
    locks
      .request(lockOf(agentId), { ifAvailable: true }, async (lock) => {
        answered = true;
        if (lock === null) {
          resolve(undefined);
          return;
        }
        claims.add(agentId);
        try {
          resolve(act(true));
          await new Promise((held) => {
            window.setTimeout(held, CLAIM_HELD_MS);
          });
        } finally {
          claims.delete(agentId);
        }
      })
      .catch((error: unknown) => {
        // The browser refused the asking itself, before it gave or
        // withheld the lock: the thing is done as where it offers none.
        // A failure of the thing itself is the caller's to hear.
        if (answered) {
          reject(error instanceof Error ? error : new Error(String(error)));
          return;
        }
        try {
          resolve(act(false));
        } catch (failure) {
          reject(failure instanceof Error ? failure : new Error(String(failure)));
        }
      });
  });
}

/**
 * WRITES A DRAFT BY A TURN'S RESULT UNDER THE BROWSER'S LOCK OF ITS ID,
 * WAITED FOR, and hands the write the draft as it stands at that
 * moment: the look and the write are one step, with nothing waited for
 * between them, so two windows never write one draft by a result at
 * once, and a placing of a draft under the id waits for it. Where the
 * browser offers the page no lock the write is made as it is.
 */
export function draftLocked<T>(agentId: string, act: (draft: Draft | undefined) => T): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  const now = (): T => act(currentDraft(agentId));
  if (claims.has(agentId) || locks === undefined) return Promise.resolve(now());
  return new Promise<T>((resolve, reject) => {
    let answered = false;
    const answer = (): void => {
      try {
        resolve(now());
      } catch (failure) {
        reject(failure instanceof Error ? failure : new Error(String(failure)));
      }
    };
    locks
      .request(lockOf(agentId), {}, () => {
        answered = true;
        answer();
      })
      .catch(() => {
        // The browser refused the asking itself: the write is made as it is.
        if (!answered) answer();
      });
  });
}

/**
 * Sets a draft aside by a turn's result, as "Discard changes" does, only
 * where it is as expected at the write. Its files are read into this
 * window first, as a discard reads them; the draft is then looked at
 * again under its id's lock, and set aside only where it holds no file
 * that was not read and is still what was expected.
 *
 * @param expected - Whether the draft as it stands is the one to set aside.
 * @returns Whether it was set aside.
 */
export async function setAsideIf(
  agentId: string,
  expected: (draft: Draft) => boolean,
): Promise<boolean> {
  const taken = new Set<string>();
  for (;;) {
    const before = currentDraft(agentId);
    if (before?.discarded !== undefined || before === undefined || !expected(before)) {
      releaseBytes([...taken]);
      return false;
    }
    const fresh = (before.files ?? []).map((file) => file.key).filter((key) => !taken.has(key));
    for (const key of fresh) taken.add(key);
    if (fresh.length > 0) await withholdBytes(fresh);
    const done = await draftLocked(agentId, (draft) => {
      if (draft === undefined || draft.discarded !== undefined || !expected(draft)) return false;
      const keys = (draft.files ?? []).map((file) => file.key);
      // A file chosen meanwhile is read first, and the draft looked at again.
      if (keys.some((key) => !taken.has(key))) return undefined;
      releaseBytes([...taken].filter((key) => !keys.includes(key)));
      forgetAside(agentId);
      aside.set(agentId, draft);
      dropDraft(agentId);
      tellAside();
      return true;
    });
    if (done !== undefined) {
      if (!done) releaseBytes([...taken]);
      return done;
    }
  }
}

/** How a draft's move to another id came out: it was moved; it stands
 * under the new id and under the old one too, the browser offering the
 * page no lock; the id is taken, by a draft that stands under it or by
 * a window placing one there at that moment; the browser did not keep
 * the draft under the new id; or there was no draft to move. */
export type Moved = 'moved' | 'copied' | 'taken' | 'unkept' | 'gone';

/** The drafts this window left under their old id when it gave them
 * another: the new id, and the old one beside it. */
const leftUnder = new Map<string, string>();

/** The id a draft stands under as well, where this window gave it the
 * id it has without removing it from the one it had; none otherwise. */
export function alsoUnder(agentId: string): string | undefined {
  return leftUnder.get(agentId);
}

/** Keeps a new draft where no draft stands under its id. */
function place(draft: Draft): boolean {
  if (currentDraft(draft.id) !== undefined) return false;
  saveDraft(draft);
  return true;
}

/**
 * Moves a draft to an id no draft stands under, its old key removed
 * only once the browser holds it under the new one, and only by a
 * window that holds the new id alone: without the id's lock another
 * window may place a draft there at this instant, its look showing
 * nothing of this one's write, and whichever write came first would be
 * gone with the key it was moved from.
 */
function move(from: string, to: string, alone: boolean): Moved {
  const draft = currentDraft(from);
  if (draft === undefined) return 'gone';
  if (from === to || currentDraft(to) !== undefined) return 'taken';
  // Under the new id first: a window closed between the two leaves both, never neither.
  saveDraft({ ...draft, id: to });
  if (!prefKept(FAMILY + to) && prefStored(FAMILY + from)) {
    dropDraft(to);
    return 'unkept';
  }
  if (!alone) {
    leftUnder.set(to, from);
    return 'copied';
  }
  dropDraft(from);
  leftUnder.delete(to);
  return 'moved';
}

/** Keeps a new draft; answers false, and keeps nothing, where a draft
 * stands under its id or another window places one there at that
 * moment: a new one never takes the place of another. */
export async function createDraft(draft: Draft): Promise<boolean> {
  return (await claimed(draft.id, () => place(draft))) ?? false;
}

/**
 * Gives a draft another id, and says how that came out. Nothing is
 * moved where there is none to move, where the id is taken, and where
 * the browser did not keep the draft under the new id while it holds
 * it under the old one: a draft leaves the key the browser holds it
 * under only once the browser holds it under another, so a rename
 * never leaves it kept nowhere. And it leaves that key only where the
 * browser gave this window the new id's lock: where it offers none,
 * the draft stands under both ids after.
 */
export async function renameDraft(from: string, to: string): Promise<Moved> {
  const moved = (await claimed(to, (alone) => move(from, to, alone))) ?? 'taken';
  // THE ENTRIES FOLLOW THE ID THE READER TYPED. Whoever named the draft
  // by its old id names it by the new one, in the same act, and where
  // the move was refused nothing is written.
  if (moved === 'moved' || moved === 'copied') carryEntries(from, to);
  return moved;
}

/**
 * Writes a draft's new id into every other draft that names it: on
 * `Uses`, `Implements` and `Mocks`, entry by entry, so whatever else an
 * entry carries stays on it. What a discarded draft remembers of the
 * entries it took follows too.
 */
function carryEntries(from: string, to: string): void {
  for (const other of Object.values(currentDrafts())) {
    if (other.id === to || other.id === from) continue;
    const text = renamedIn(other.text, from, to);
    const took = other.discarded?.took.map((taken) =>
      taken.from === from ? { ...taken, from: to } : taken,
    );
    const moved = took?.some((taken, index) => taken !== other.discarded?.took[index]) === true;
    if (text === other.text && !moved) continue;
    saveDraft({
      ...other,
      text,
      ...(other.discarded === undefined || took === undefined
        ? {}
        : { discarded: { ...other.discarded, took } }),
    });
  }
}

// A DISCARD THAT CAN BE PUT BACK. A draft that was never deployed and
// is discarded on the Map stops being a draft at once: no screen shows
// it, no count holds it, no deploy sends it, and the entries that name
// it leave the other drafts. Its record is not removed. It is marked,
// with the entries that left with it, so it still stands under its id,
// where no window can place another draft, and still names its files,
// which the browser therefore keeps. The window that offers to put it
// back holds the browser's own lock on its id for as long as it does,
// so a window that opens later tells a mark some window still offers
// from one a closed window left behind.
//
// A MARKED DRAFT STILL STANDS, AND IS A DRAFT TO EVERY OTHER DISCARD
// AND PUT BACK. A discard takes the entries that name its draft out of
// every other draft, the marked ones among them, and a put back gives
// them to every draft that still stands, marked or not. So two drafts
// of which one names the other come back as they were in whatever
// order they were discarded and put back, and a draft that is put back
// alone names nobody who is still discarded.

/** The marked drafts this window offers to put back, each with what lets its id's lock go. */
const offered = new Map<string, () => void>();

/** Holds the lock of a marked draft's id for as long as this window offers to put it back. */
function hold(agentId: string): void {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (offered.has(agentId)) return;
  if (locks === undefined) {
    offered.set(agentId, () => undefined);
    return;
  }
  let release: () => void = () => undefined;
  const until = new Promise<void>((resolve) => {
    release = resolve;
  });
  offered.set(agentId, release);
  // The lock is waited for, never given up on: this window may hold it
  // itself for a moment more, having just placed the draft under the id.
  void locks.request(lockOf(agentId), {}, () => until).catch(() => undefined);
}

/** Lets go of a marked draft's id. */
function unhold(agentId: string): void {
  offered.get(agentId)?.();
  offered.delete(agentId);
}

/**
 * Discards a draft so that it can be put back: marks it, and takes the
 * entries that name it out of the other drafts, remembering each with
 * the draft, the label and the place it stood at. A draft that names
 * nothing else than what its agent runs once the entry is gone is no
 * draft any more, and leaves.
 *
 * @returns Whether a draft stood under the id.
 */
export function discardKept(agentId: string): boolean {
  const draft = currentDraft(agentId);
  if (draft === undefined) return false;
  if (draft.discarded !== undefined) return true;
  const took: TakenEntry[] = [];
  for (const other of Object.values(currentDrafts())) {
    if (other.id === agentId) continue;
    const naming = entriesNaming(other.text, agentId);
    if (naming.length === 0) continue;
    for (const one of naming) took.push({ from: other.id, ...one });
    const text = withoutAgent(other.text, agentId);
    // A draft that says what its agent runs again is none; a marked one keeps its mark.
    const unchanged =
      other.discarded === undefined && text === other.baseText && (other.files ?? []).length === 0;
    if (unchanged) dropDraft(other.id);
    else saveDraft({ ...other, text, updatedAt: new Date().toISOString() });
  }
  saveDraft({ ...draft, discarded: { at: new Date().toISOString(), took } });
  hold(agentId);
  return true;
}

/**
 * Puts a discarded draft back: takes its mark off, and puts each entry
 * the discard took back into the draft it was taken from, at its own
 * place, where that draft does not hold it. Whatever was typed into
 * those drafts in between stays: no draft is set back to an earlier
 * text. A draft that was itself discarded meanwhile takes its entry
 * back under its mark, and has it when it is put back in its turn.
 *
 * @returns The entries whose draft stands no more, for whoever knows the source that agent runs to lay them over; nothing where the draft itself is gone.
 */
export function putBackDraft(agentId: string): TakenEntry[] | undefined {
  const draft = currentDraft(agentId);
  if (draft === undefined) return undefined;
  if (draft.discarded === undefined) return [];
  const left: TakenEntry[] = [];
  for (const taken of draft.discarded.took) {
    const other = currentDraft(taken.from);
    if (other === undefined) {
      left.push(taken);
      continue;
    }
    const text = withEntryAt(other.text, taken.scope, taken.label, taken.entry, taken.place);
    if (text !== other.text) saveDraft({ ...other, text, updatedAt: new Date().toISOString() });
  }
  const rest: Draft = { ...draft };
  delete rest.discarded;
  saveDraft(rest);
  unhold(agentId);
  return left;
}

/** The source an agent runs, with the package it is the source of. */
export interface RanSource {
  text: string;
  digest: string;
}

/** How a putting back came out: done; the draft was let go meanwhile;
 * or the source of an agent that is owed an entry could not be read,
 * and nothing was put back. */
export type PutBack =
  { done: true; drafted: string[] } | { done: false; gone: true } | { done: false; unread: string };

/**
 * PUTS A DISCARDED DRAFT BACK WHOLE, OR NOT AT ALL. A discard takes the
 * entries that name its draft out of the other drafts and remembers
 * them. Putting the draft back gives each entry back: to the draft it
 * was taken from, where one still stands, and otherwise over the source
 * that agent runs, which has to be read. THAT READING COMES FIRST, and
 * the mark with what the discard took is used up only once every such
 * source was read: where one cannot be read nothing is changed, the
 * draft stays discarded and offered, and the same press does all of it
 * once the plane answers again. A draft that came back without the
 * entry of an agent that used it could never get that entry again.
 *
 * @param agentId - The discarded draft.
 * @param runs - Whether an agent of the plane stands under an id.
 * @param ranOf - Reads the source an agent runs; nothing where it cannot be read.
 * @returns How it came out; where it is done, the agents a draft was made for, the entry laid over the source each runs.
 */
export async function putBackWhole(
  agentId: string,
  runs: (agentId: string) => boolean,
  ranOf: (agentId: string) => Promise<RanSource | undefined>,
): Promise<PutBack> {
  const read = new Map<string, RanSource | undefined>();
  for (;;) {
    const draft = currentDraft(agentId);
    if (draft === undefined) return { done: false, gone: true };
    const took = draft.discarded?.took ?? [];
    // The agents an entry is owed to that no draft stands for: each needs the source it runs.
    const owed = [
      ...new Set(
        took
          .filter((taken) => currentDraft(taken.from) === undefined && runs(taken.from))
          .map((taken) => taken.from),
      ),
    ];
    const unasked = owed.filter((from) => !read.has(from));
    if (unasked.length > 0) {
      for (const from of unasked) read.set(from, await ranOf(from));
      // The drafts are asked again once the sources came: more may have changed meanwhile.
      continue;
    }
    const unread = owed.find((from) => read.get(from) === undefined);
    if (unread !== undefined) return { done: false, unread };
    // From here nothing waits: the mark is used up and every entry laid in one go.
    const left = putBackDraft(agentId) ?? [];
    const drafted = new Set<string>();
    for (const taken of left) {
      const ran = read.get(taken.from);
      // A draft that was never deployed and is gone for good left nobody to give the entry back to.
      if (ran === undefined) continue;
      const stands = currentDraft(taken.from);
      const before = stands?.text ?? ran.text;
      const text = withEntryAt(before, taken.scope, taken.label, taken.entry, taken.place);
      if (text === before) continue;
      const updatedAt = new Date().toISOString();
      saveDraft(
        stands === undefined
          ? { id: taken.from, text, base: ran.digest, baseText: ran.text, updatedAt }
          : { ...stands, text, updatedAt },
      );
      drafted.add(taken.from);
    }
    return { done: true, drafted: [...drafted] };
  }
}

/**
 * Lets the discarded drafts this window offers to put back go for good,
 * each with the files that waited with it: at a deploy from the Map,
 * and when the Map is left. A draft another window offers is that
 * window's to let go, and one a closed window left behind is swept.
 *
 * @param only - The drafts to let go; every one this window offers where none is named.
 */
export function forgetDiscarded(only?: readonly string[]): void {
  for (const draft of Object.values(currentDrafts())) {
    if (draft.discarded === undefined) continue;
    if (only === undefined ? !offered.has(draft.id) : !only.includes(draft.id)) continue;
    discardDraft(draft.id);
  }
}

/** How long a discarded draft is left alone where the browser offers
 * the page no lock: as long as a file no draft names. */
const MARK_LEFT_ALONE_MS = 10 * 60 * 1000;
/** How long a mark is left alone wherever it stands: the window that
 * made it takes the lock of its id a moment after it wrote the mark. */
const MARK_JUST_MADE_MS = 5000;

/**
 * Lets go of the discarded drafts no window offers to put back any
 * more: the ones a window that closed left behind. A mark some window
 * still offers is told by the lock on its id; where the browser offers
 * the page no lock, by the mark's age.
 */
export function sweepDiscarded(now: number = Date.now()): Promise<void> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  const waits: Promise<unknown>[] = [];
  for (const draft of Object.values(currentDrafts())) {
    const mark = draft.discarded;
    if (mark === undefined || offered.has(draft.id)) continue;
    if (now - Date.parse(mark.at) < MARK_JUST_MADE_MS) continue;
    if (locks === undefined) {
      if (now - Date.parse(mark.at) > MARK_LEFT_ALONE_MS) discardDraft(draft.id);
      continue;
    }
    waits.push(
      locks
        .request(lockOf(draft.id), { ifAvailable: true }, (lock) => {
          // The lock is free: no window offers this draft.
          if (lock !== null && currentDraft(draft.id)?.discarded !== undefined) {
            discardDraft(draft.id);
          }
        })
        .catch(() => undefined),
    );
  }
  return Promise.all(waits).then(() => undefined);
}

// A DISCARD OF CHANGES THAT CAN BE PUT BACK. The draft of an agent the
// plane runs is no draft the moment it is discarded: its record is
// removed, so every screen and every act reads the deployed source
// again. The window that discarded it remembers it, with the files
// that waited with it, for as long as its reader stays at that source
// and leaves it as it stands: put back, it is the draft again, as it
// was. It is let go for good, its files with it, where the reader
// changes the source anew, leaves it, or the agent is deployed. It is
// in this window's memory alone, never in the browser's storage: an id
// the plane holds needs no mark to stay taken, and a record under it
// that is no draft would be read as one by whoever asks for the
// agent's draft. So a reload offers nothing back, and the files it
// named are swept as any file no draft names. WHILE IT IS OFFERED,
// ITS FILES ARE KEPT BY THIS WINDOW ITSELF, their bytes in its memory:
// no draft names them, so any window that opens may let go of what the
// browser keeps of them, and the draft that is put back gets them
// written anew.

/** The drafts this window discarded and offers to put back, by agent id. */
const aside = new Map<string, Draft>();
/** Who hears that one was set aside, put back or let go. */
const asideHeard = new Set<() => void>();

function tellAside(): void {
  for (const heard of asideHeard) heard();
}

/**
 * Discards the draft of an agent the plane runs so that it can be put
 * back by this window. THE FILES ARE READ INTO THIS WINDOW BEFORE THE RECORD
 * GOES: while the record stands they are a draft's, and no window lets
 * them go; once this window has their bytes, nothing that happens to
 * what the browser keeps can lose them.
 *
 * @returns Whether a draft stood under the id.
 */
export async function setAside(agentId: string): Promise<boolean> {
  const taken = new Set<string>();
  for (;;) {
    const draft = currentDraft(agentId);
    const stands = draft !== undefined && draft.discarded === undefined;
    const keys = stands ? (draft.files ?? []).map((file) => file.key) : [];
    if (keys.some((key) => !taken.has(key))) {
      const fresh = keys.filter((key) => !taken.has(key));
      for (const key of fresh) taken.add(key);
      await withholdBytes(fresh);
      // The draft is asked again once its files were read: more may
      // have been chosen for it meanwhile.
      continue;
    }
    // What was read on the way and the draft names no more is nobody's to offer.
    releaseBytes([...taken].filter((key) => !keys.includes(key)));
    // No draft stands, another press having taken it: its offer is that press's own.
    if (!stands) return false;
    // One that was set aside before it is let go: one is offered at a time.
    forgetAside(agentId);
    aside.set(agentId, draft);
    dropDraft(agentId);
    tellAside();
    return true;
  }
}

/**
 * Puts back the draft this window set aside, as it was. Nothing is put
 * back over a draft that stands under the id by now: what the reader
 * wrote since is theirs, and the one set aside is let go.
 *
 * @returns Whether it was put back.
 */
export function putBackAside(agentId: string): boolean {
  const draft = aside.get(agentId);
  if (draft === undefined) return false;
  if (currentDraft(agentId) !== undefined) {
    forgetAside(agentId);
    return false;
  }
  // It is offered no more before it stands again: whoever lets go of an
  // offer where a draft stands finds none, and its files are its own.
  aside.delete(agentId);
  saveDraft(draft);
  // The draft names its files again, and they are written anew from this window's memory.
  void giveBack((draft.files ?? []).map((file) => file.key));
  tellAside();
  return true;
}

/** Lets the draft this window set aside go for good, with the files that waited with it. */
export function forgetAside(agentId: string): void {
  const draft = aside.get(agentId);
  if (draft === undefined) return;
  aside.delete(agentId);
  const keys = (draft.files ?? []).map((file) => file.key);
  releaseBytes(keys);
  // A file that a draft names now, or that another offer of this window
  // still holds, is theirs: the letting go asks, and leaves it.
  if (keys.length > 0) void dropBytes(keys);
  tellAside();
}

/** Whether this window offers to put back a draft of the agent. */
export function asideHeld(agentId: string): boolean {
  return aside.has(agentId);
}

/** Whether this window offers to put back a draft of the agent, heard as it changes. */
export function useAside(agentId: string): boolean {
  return useSyncExternalStore(
    (heard) => {
      asideHeard.add(heard);
      return () => {
        asideHeard.delete(heard);
      };
    },
    () => aside.has(agentId),
  );
}

/**
 * A draft after a deploy of it shipped. The draft that was sent is the
 * deployed source now, and leaves: undefined. What was typed after the
 * press is the next draft: it stays, on the ground of what shipped, so
 * it is held against the reader's own deploy and not against the one
 * before it.
 *
 * A file that went up with the deploy waits no more: it is in the
 * package the agent runs. One chosen after the press still waits, and
 * keeps the draft with it. A FILE THAT NO LINE OF WHAT SHIPPED NAMES
 * KEEPS NO DRAFT: a deploy sends a file for the line that names it, so
 * such a file would wait for good, and the draft with it, each deploy
 * leaving it as it found it. Where more was typed after the press the
 * draft stays whole, such a file among it: a line that is half typed
 * is no line yet.
 *
 * @param shippedDigest - The package the deploy shipped, where the plane named it.
 * @param sent - The keys of the files that went up with the deploy.
 */
export function afterShip(
  draft: Draft,
  shippedText: string,
  shippedDigest: string | undefined,
  sent: readonly string[] = [],
): Draft | undefined {
  const waited = draft.files ?? [];
  const left = waited.filter((file) => !sent.includes(file.key));
  if (draft.text === shippedText && waitingForALine(draft.text, draft.id, left).length === 0) {
    return undefined;
  }
  const rest = left.length === waited.length ? draft : withFiles(draft, left);
  if (shippedDigest === undefined) return rest;
  return { ...rest, base: shippedDigest, baseText: shippedText };
}

/** Settles an agent's draft after a deploy of it shipped. */
export function settleDraft(
  agentId: string,
  shippedText: string,
  shippedDigest: string | undefined,
  sent: readonly string[] = [],
): void {
  // What went up is the package's now, whatever became of the draft.
  if (sent.length > 0) void dropBytes(sent);
  const draft = currentDraft(agentId);
  if (draft === undefined) return;
  const next = afterShip(draft, shippedText, shippedDigest, sent);
  if (next === undefined) {
    dropDraft(agentId);
    // What it still held waited for no line: it goes with the draft.
    const rest = (draft.files ?? []).map((file) => file.key).filter((key) => !sent.includes(key));
    if (rest.length > 0) void dropBytes(rest);
  } else if (next !== draft) saveDraft(next);
}

/** This browser's drafts, by agent id, and the functions that keep and drop one. */
export function useDrafts(): {
  drafts: Record<string, Draft>;
  /** Every draft the browser keeps, the discarded ones that can be put
   * back among them: who holds an id, and what the Map draws. */
  every: Record<string, Draft>;
  save: (draft: Draft) => void;
  create: (draft: Draft) => Promise<boolean>;
  drop: (agentId: string) => void;
  /** Forgets a draft for good, with the files that waited with it. */
  discard: (agentId: string) => void;
  rename: (from: string, to: string) => Promise<Moved>;
} {
  const every = usePrefs<Draft>(FAMILY);
  const drafts = useMemo(() => shownDrafts(every), [every]);
  return {
    drafts,
    every,
    save: saveDraft,
    create: createDraft,
    drop: dropDraft,
    discard: discardDraft,
    rename: renameDraft,
  };
}

/**
 * Whether the browser kept a draft as it was last written. Where it did
 * not, its storage full or closed to this page, the draft lasts as long
 * as the window, and the reader is told while the text can still be
 * copied.
 */
export function useDraftKept(agentId: string): boolean {
  return usePrefKept(FAMILY + agentId);
}

/** An id no agent and no draft holds, for a new agent: `new-agent-1`, then 2. */
export function freeId(taken: (agentId: string) => boolean): string {
  for (let n = 1; ; n += 1) {
    const id = `new-agent-${String(n)}`;
    if (!taken(id)) return id;
  }
}

/**
 * Carries the drafts kept as one record under a key a draft, the newer
 * of the two where both stand, and forgets the record once the browser
 * took every one of them.
 */
export function carryOver(): void {
  const old = getPref<unknown>(AS_ONE_RECORD, undefined);
  if (typeof old !== 'object' || old === null) return;
  let kept = true;
  for (const entry of Object.values(old as Record<string, unknown>)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const draft = entry as Partial<Draft>;
    if (typeof draft.id !== 'string' || typeof draft.text !== 'string') continue;
    const held = currentDraft(draft.id);
    const newer = held === undefined || held.updatedAt < (draft.updatedAt ?? '');
    // One the window holds and the browser did not take is written again.
    if (newer) saveDraft({ updatedAt: '', ...draft, id: draft.id, text: draft.text });
    else if (!prefKept(FAMILY + draft.id)) saveDraft(held);
    kept &&= prefKept(FAMILY + draft.id);
  }
  if (kept) setPref(AS_ONE_RECORD, undefined);
}

/**
 * The keys of the files the drafts of this browser name, as they stand
 * when it is asked. The files are kept once for the browser and the
 * drafts by namespace, so the drafts of every namespace are read: a
 * page of one namespace never lets go of another's files.
 */
function namedFiles(): ReadonlySet<string> {
  // Each record is read as the browser holds it at this moment, key by
  // key, and never from what this window last gathered of the family:
  // another window's write shows in the browser before this window
  // hears of it. The drafts this window alone holds, the browser having
  // kept none of them, are among the page's own.
  const own = prefKeys(FAMILY).map((key) => getPref<Partial<Draft> | undefined>(key, undefined));
  const every = prefsOfEveryNamespace<Partial<Draft>>(FAMILY);
  return new Set(
    [...own, ...every].flatMap((draft) => (draft?.files ?? []).map((file) => file.key)),
  );
}

// Whoever lets a kept file go asks the drafts first, as they stand at that moment.
filesNamedBy(namedFiles);

if (typeof window !== 'undefined') {
  carryOver();
  // A discarded draft that no window offers to put back is let go
  // before the files are swept, so its files go with it; and the files
  // no draft names any more are let go of.
  void sweepDiscarded().then(() => sweepBytes());
}
