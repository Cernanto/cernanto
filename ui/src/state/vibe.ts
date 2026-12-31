// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { storagePrefix } from '../api/connection.js';
import { DEFAULT_NAMESPACE } from '@cernanto/package-format/browser';
import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

import { plane, unwrap, wordsOf } from '../api/plane.js';
import { readCall } from '../api/queries.js';
import { followCall, sendAsk } from '../api/streams.js';
import * as gateway from '../gateway/sdk.gen.js';
import type {
  AssistantAskBody,
  AssistantFillResult,
  AssistantHeld,
  AssistantTurnRef,
  TraceRecord,
} from '../gateway/types.gen.js';
import { BESIDE, columnShown, MAP_PANEL_FROM, SIDE_PANEL_FROM } from '../model/layout.js';
import type { ColumnShown } from '../model/layout.js';
import { PANE_BESIDE_FROM, TURN_FUNCTION, VIBE_AGENT } from '../model/vibe.js';
import type { About, Offered, OfferedCommand, RowChoice } from '../model/vibe.js';
import { afterThrough, recoveryOf } from '../model/workspace.js';
import type { DraftLeft, SentDraft, TakingState } from '../model/workspace.js';
import { useMedia } from './media.js';
import { ACTS_IN, keptIn } from './namespace.js';
import { getPref, prefKept, prefKeys, prefStored, setPref, usePref } from './prefs.js';
import {
  changesOf,
  draftsOfFill,
  gatherAgain,
  gatherDrafts,
  sweepTaken,
  takeResult,
} from './workspace.js';
import type { Gathered, Taken, TakenResult } from './workspace.js';

// One window owns a conversation at a time. It holds a browser lock and keeps the conversation
// ID in session storage so a reload can resume it. A new window picks the newest unclaimed
// conversation in the namespace. A duplicate tab starts its own. Only the owner writes the
// conversation's record.
//
// Each turn has three calls. The first prepares the conversation folder with the browser's
// drafts and checks that the conversation is free. The second runs the assistant there. The
// third reads its changes back into the drafts. A stop request starts in the window.

/** Where a turn stands. */
export type TurnState = 'sending' | 'working' | 'done' | 'failed' | 'stopped' | 'lost';

/** What a fill left out of the folder, which the person reads under the message. */
export interface FillWords {
  /** The drafts not in the folder: behind, unresolved, or kept in the browser. */
  drafts: { agentId: string; left: string; why?: string }[];
  /** The agents not in the folder, with the words. */
  agents: { agentId: string; why: string }[];
}

/** What a turn's result told, which the person reads under the message. */
export interface ResultWords {
  /** The drafts the turn did not write: behind or unresolved. */
  drafts: { agentId: string; outcome: string; why?: string }[];
  /** The sources of the folder that no agent can be read from. */
  unresolved: { path: string; why: string }[];
  /** The drafts whose coding assistant's version stands beside the person's own. */
  beside: string[];
  /** Whether the browser kept the taking whole. */
  kept: boolean;
  /** Whether the answer carried an outcome for every draft sent. */
  whole: boolean;
  /** The drafts left as they were because a file of their new version could not be read. */
  lacking?: string[];
}

/** One turn of the conversation. */
export interface VibeTurn {
  /** The turn's id, made here. */
  id: string;
  /** Its place in the conversation, counted by its window. */
  number: number;
  /** When the reader sent it. */
  at: string;
  message: string;
  about?: About;
  /** The names of the files handed with it. */
  files: string[];
  /** The call it became, once a copy took it. */
  callId?: string;
  state: TurnState;
  /** The call's lines so far, in their order. */
  lines: string[];
  /** Whether the lines were read: a turn of an earlier window is read
   * from the plane when it is first shown. */
  read: boolean;
  /** The coding assistant's last words, once the turn ended. */
  text?: string;
  /** The mode the turn ran in, as the plane answered it. */
  mode?: string;
  /** The mode the turn was sent with, where the row offered one. */
  asked?: 'auto' | 'bypass';
  /** Whether the turn began the coding assistant's session. */
  began?: boolean;
  /** The words of what failed. */
  error?: string;
  /** When it ended. */
  endedAt?: string;
  /** What it sent of each draft, to hold the draft to it at a write. */
  sent?: Record<string, SentDraft>;
  /** What its fill left out of the folder. */
  fill?: FillWords;
  /** What its result told. */
  result?: ResultWords;
  /** Whether the reader asked it to stop. */
  stop?: boolean;
  /** Whether the reader left it. */
  left?: boolean;
  /** Whether its call ended while the plane's record still holds it
   * running: its folder stays held, and the reader may leave it. */
  stranded?: boolean;
  /** Whether the message waits to be sent: an earlier turn's changes are offered. */
  waits?: boolean;
}

/** A result this window offers to take again. */
export interface Offer {
  conversation: string;
  turn: string;
  number: number;
  /** Why it still stands after the reader asked to take it. */
  trouble?: string;
}

/** The conversation the pane shows. */
export interface VibeConversation {
  id: string;
  turns: VibeTurn[];
  /** Whether a turn of it was left: the next message begins another. */
  left: boolean;
  /** The results offered to take again. */
  offers: Offer[];
}

/** What the browser keeps of a turn: everything but its lines. */
type KeptTurn = Omit<VibeTurn, 'lines' | 'read'>;

/** What the browser keeps of a conversation, under its own key. */
interface KeptConversation {
  id: string;
  turns: KeptTurn[];
  /** The last turn whose result this window took whole. */
  after: number;
  /** How the taking of each turn after `after` stands, by its number. */
  takings: Record<string, TakingState>;
  left?: boolean;
  updatedAt: string;
}

/** The word every conversation's key begins with; its id follows. */
const CONVERSATION = 'vibe.conversation.';
/** The one record every window wrote, before a conversation had a key of its own. */
const AS_ONE_RECORD = 'vibe.conversation';
/** How many turns of a conversation the browser keeps. */
const MOST = 100;

function freshId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

let conversation: VibeConversation = { id: freshId(), turns: [], left: false, offers: [] };
/** The last turn whose result the browser kept the taking of. */
let after = 0;
/** How the taking of each turn stands, by its number. */
let takings: Record<string, TakingState> = {};
/** The turns whose taking this window holds, the browser not having kept it whole. */
const takenHere = new Set<number>();
const listeners = new Set<() => void>();
let frame: number | undefined;
/** The fills under way, by the turn's id. */
const filling = new Map<string, AbortController>();
/** The turns the reader asked to stop. */
const stopAsked = new Set<string>();
/** The turns whose ask may have gone out. */
const asked = new Set<string>();
/** Lets go of the lock of the conversation this window holds. */
let release: (() => void) | undefined;
/** Who waits for the offers to be settled. */
const offersWaited = new Set<() => void>();

function keyOf(id: string): string {
  return CONVERSATION + id;
}

function keep(): void {
  const turns: KeptTurn[] = conversation.turns.slice(-MOST).map((turn) => {
    const kept: Partial<VibeTurn> = { ...turn };
    delete kept.lines;
    delete kept.read;
    return kept as KeptTurn;
  });
  const record: KeptConversation = {
    id: conversation.id,
    turns,
    after,
    takings,
    ...(conversation.left ? { left: true } : {}),
    updatedAt: new Date().toISOString(),
  };
  setPref(keyOf(conversation.id), record);
}

function tell(): void {
  for (const listener of listeners) listener();
}

/** Tells the readers at most once a frame: a turn's lines come many a moment. */
function tellSoon(): void {
  if (frame !== undefined) return;
  if (typeof requestAnimationFrame === 'undefined') {
    tell();
    return;
  }
  frame = requestAnimationFrame(() => {
    frame = undefined;
    tell();
  });
}

function patch(turnId: string, change: (turn: VibeTurn) => VibeTurn, kept: boolean): void {
  const at = conversation.turns.findIndex((turn) => turn.id === turnId);
  const turn = conversation.turns[at];
  if (turn === undefined) return;
  const turns = [...conversation.turns];
  turns[at] = change(turn);
  conversation = { ...conversation, turns };
  if (kept) {
    keep();
    tell();
  } else tellSoon();
}

function turnOf(turnId: string): VibeTurn | undefined {
  return conversation.turns.find((turn) => turn.id === turnId);
}

// ONE WINDOW, ONE CONVERSATION.

/** The name of the browser's lock a conversation's window holds. */
function lockName(id: string): string {
  return `${storagePrefix}${keptIn(keyOf(id))}`;
}

/** Where the window keeps the id of its conversation, which a reload keeps. */
function windowKey(): string {
  return `${storagePrefix}${keptIn('vibe.window')}`;
}

function windowConversation(): string | undefined {
  try {
    return window.sessionStorage.getItem(windowKey()) ?? undefined;
  } catch {
    return undefined;
  }
}

function setWindowConversation(id: string): void {
  try {
    window.sessionStorage.setItem(windowKey(), id);
  } catch {
    // A window that keeps nothing begins a conversation of its own at its next opening.
  }
}

/** Takes the lock of a conversation for as long as this window holds it; answers whether it got it. */
function holdLock(id: string): Promise<boolean> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (locks === undefined) return Promise.resolve(false);
  return new Promise((resolve) => {
    let free: () => void = () => undefined;
    const until = new Promise<void>((resolved) => {
      free = resolved;
    });
    locks
      .request(lockName(id), { ifAvailable: true }, (lock) => {
        if (lock === null) {
          resolve(false);
          return undefined;
        }
        release?.();
        release = free;
        resolve(true);
        return until;
      })
      .catch(() => {
        resolve(false);
      });
  });
}

function keptConversation(id: string): KeptConversation | undefined {
  const kept = getPref<KeptConversation | null>(keyOf(id), null);
  if (kept === null || typeof kept.id !== 'string' || !Array.isArray(kept.turns)) return undefined;
  return kept;
}

/** Makes a kept conversation the one the pane shows. */
function showKept(kept: KeptConversation): void {
  const turns = kept.turns
    .filter((turn) => typeof turn.id === 'string' && typeof turn.message === 'string')
    .map((turn): VibeTurn => {
      // A turn that worked when its window closed is one this window
      // cannot follow: the plane tells what became of it.
      const open = turn.state === 'sending' || turn.state === 'working';
      return { ...turn, state: open ? 'lost' : turn.state, lines: [], read: false };
    });
  conversation = { id: kept.id, turns, left: kept.left === true, offers: [] };
  after = typeof kept.after === 'number' ? kept.after : 0;
  takings = { ...kept.takings };
  takenHere.clear();
  setWindowConversation(kept.id);
  tell();
}

/** Begins a conversation of this window's own. */
function begin(id: string): void {
  conversation = { id, turns: [], left: false, offers: [] };
  after = 0;
  takings = {};
  takenHere.clear();
  setWindowConversation(id);
  tell();
}

/**
 * Opens this window's conversation: its own, which a reload keeps; or
 * the newest of the namespace that no open window holds; or a new one.
 * Where the browser gives the page no lock, every page begins one of its
 * own, and offers what the browser keeps untaken of every conversation.
 */
/**
 * Carries the one conversation every window kept, before a conversation
 * had a key of its own, into a record of its own. Its turns stand as
 * history, every one counted taken, so nothing of them is asked of the
 * plane, and its next message begins a session of the coding assistant
 * afresh. The old key goes only once the browser kept the new record.
 */
function carryOldConversation(): void {
  const old = getPref<{ id?: unknown; turns?: unknown } | null>(AS_ONE_RECORD, null);
  if (old === null) return;
  if (
    typeof old.id === 'string' &&
    Array.isArray(old.turns) &&
    keptConversation(old.id) === undefined
  ) {
    const turns = (old.turns as Partial<KeptTurn>[])
      .filter((turn) => typeof turn.id === 'string' && typeof turn.message === 'string')
      .map((turn, index): KeptTurn => {
        const open = turn.state === 'sending' || turn.state === 'working';
        return {
          ...(turn as KeptTurn),
          number: index + 1,
          state: open ? 'lost' : (turn.state ?? 'done'),
        };
      });
    const last = turns.at(-1);
    setPref(keyOf(old.id), {
      id: old.id,
      turns,
      after: turns.length,
      takings: {},
      updatedAt: last?.endedAt ?? last?.at ?? new Date().toISOString(),
    } satisfies KeptConversation);
    if (!prefKept(keyOf(old.id))) return;
  }
  setPref(AS_ONE_RECORD, undefined);
}

async function open(): Promise<void> {
  carryOldConversation();
  sweepTaken();
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (locks === undefined) {
    begin(freshId());
    void offerEverywhere();
    return;
  }
  const mine = windowConversation();
  const own = mine === undefined ? undefined : keptConversation(mine);
  if (own !== undefined) {
    if (await holdLock(own.id)) {
      showKept(own);
      void recover();
      return;
    }
    // Its conversation is another open window's, a copied tab's: this one begins its own.
    await newConversationNow();
    return;
  }
  const kept = prefKeys(CONVERSATION)
    .map((key) => keptConversation(key.slice(CONVERSATION.length)))
    .filter((one): one is KeptConversation => one !== undefined && one.left !== true)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  for (const one of kept) {
    if (await holdLock(one.id)) {
      showKept(one);
      void recover();
      return;
    }
  }
  await newConversationNow();
}

async function newConversationNow(): Promise<void> {
  const id = freshId();
  await holdLock(id);
  begin(id);
}

const opened: Promise<void> =
  typeof window === 'undefined' ? Promise.resolve() : open().catch(() => undefined);

/** The conversation, heard as it changes. */
export function useVibeConversation(): VibeConversation {
  const subscribe = useCallback((listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return useSyncExternalStore(subscribe, () => conversation);
}

/** Whether a turn of the conversation still runs. */
export function vibeWorking(held: VibeConversation): boolean {
  return held.turns.some(
    (turn) => turn.left !== true && (turn.state === 'sending' || turn.state === 'working'),
  );
}

// THE TAKINGS, AND `after`.

/** The turns whose taking is not settled: sent, and neither kept nor let be. */
function unsettled(): Set<number> {
  const numbers = new Set<number>();
  for (const turn of conversation.turns) {
    const state = takings[String(turn.number)];
    if (turn.number > after && state !== 'kept' && state !== 'let') numbers.add(turn.number);
  }
  for (const one of conversation.offers) numbers.add(one.number);
  return numbers;
}

/** Moves `after` through the turns in a row whose taking was kept or let be. */
function advance(): void {
  const moved = afterThrough(after, takings, unsettled());
  if (moved !== after) {
    const next: Record<string, TakingState> = {};
    for (const [number, state] of Object.entries(takings)) {
      if (Number(number) > moved) next[number] = state;
    }
    takings = next;
    after = moved;
  }
  keep();
  tell();
}

/** The `after` a fill is sent: the browser's, or this window's where it
 * holds a taking the browser did not keep whole. */
function afterSent(): number {
  const here: Record<string, TakingState> = { ...takings };
  for (const number of takenHere) here[String(number)] = 'kept';
  const waiting = unsettled();
  for (const number of takenHere) waiting.delete(number);
  return afterThrough(after, here, waiting);
}

function settle(number: number, state: TakingState): void {
  takings = { ...takings, [String(number)]: state };
  advance();
}

/** What a result told, for the person to read under the message. */
function resultWords(result: TakenResult, taken: Taken): ResultWords {
  return {
    drafts: result.outcomes
      .filter((one) => one.outcome === 'behind' || one.outcome === 'unresolved')
      .map((one) => ({
        agentId: one.agentId,
        outcome: one.outcome,
        ...(one.why === undefined ? {} : { why: one.why }),
      })),
    unresolved: result.unresolved,
    beside: taken.beside,
    kept: taken.kept,
    whole: taken.whole,
    ...(taken.lacking.length === 0 ? {} : { lacking: taken.lacking }),
  };
}

/** What became of reading and taking one turn's result: taken (kept,
 * held by this window, or nothing to take); offered to the reader;
 * let be, the plane holding no such turn; still running; apart, nothing
 * applied, the turn being settled meanwhile or the conversation another;
 * or failed, the result not read or not written, the turn staying
 * pending. */
type Settled =
  | { settled: 'taken' | 'offered' | 'let' | 'apart' }
  | { settled: 'running'; call?: string }
  | { settled: 'failed'; words: string };

/** How a turn stands in the conversation that owns it: this window's,
 * or another's, which a page with no lock offers. */
function standingOfTurn(conversationId: string, number: number): 'open' | 'settled' | 'apart' {
  if (conversationId === conversation.id) {
    const state = takings[String(number)];
    const settled = number <= after || state === 'kept' || state === 'let' || takenHere.has(number);
    return settled ? 'settled' : 'open';
  }
  const kept = keptConversation(conversationId);
  if (kept === undefined) return 'apart';
  const state = kept.takings[String(number)];
  return number <= kept.after || state === 'kept' || state === 'let' ? 'settled' : 'open';
}

/** The state the browser kept of a turn's taking, in the conversation that owns it. */
function takingStateOf(conversationId: string, number: number): TakingState | undefined {
  if (conversationId === conversation.id) return takings[String(number)];
  return keptConversation(conversationId)?.takings[String(number)];
}

/** What a turn sent of each draft, as the conversation that owns it keeps it. */
function sentOfTurn(conversationId: string, turnId: string): Record<string, SentDraft> {
  const turns =
    conversationId === conversation.id
      ? conversation.turns
      : (keptConversation(conversationId)?.turns ?? []);
  return turns.find((turn) => turn.id === turnId)?.sent ?? {};
}

/**
 * Keeps the state of a turn's taking in the conversation that owns it.
 * This window's own goes through `settle`; another's record is written
 * where it is, its `after` moved by the same rule, nothing else of it
 * changed.
 */
function settleIn(conversationId: string, number: number, state: TakingState): void {
  if (conversationId === conversation.id) {
    if (state === 'started') {
      takings = { ...takings, [String(number)]: 'started' };
      keep();
    } else settle(number, state);
    return;
  }
  const kept = keptConversation(conversationId);
  if (kept === undefined) return;
  const states: Record<string, TakingState> = { ...kept.takings, [String(number)]: state };
  const waiting = new Set(
    kept.turns
      .filter((turn) => {
        const one = states[String(turn.number)];
        return turn.number > kept.after && one !== 'kept' && one !== 'let';
      })
      .map((turn) => turn.number),
  );
  const moved = afterThrough(kept.after, states, waiting);
  const left = Object.fromEntries(
    Object.entries(states).filter(([one]) => Number(one) > moved),
  ) as Record<string, TakingState>;
  setPref(keyOf(conversationId), {
    ...kept,
    after: moved,
    takings: left,
    updatedAt: new Date().toISOString(),
  });
}

/** The readings and takings under way, by conversation and turn. */
const settlingNow = new Map<string, Promise<Settled>>();

/** Every reading and taking under way, ended. */
function settlingsEnded(): Promise<void> {
  return Promise.all(settlingNow.values()).then(() => undefined);
}

/**
 * READS AND TAKES ONE TURN'S RESULT, ONCE. The reading and the taking
 * are one act, deduplicated by the turn's conversation and its id, so a
 * reload's recovery, a stream's end and a fill's held answer that meet
 * on one turn do it once. After every wait the turn is held again to
 * the conversation that owns it: a late answer applies nothing to a turn
 * that was settled meanwhile, and a taking that outlived its window's
 * conversation settles in the record of the conversation it is of.
 *
 * @param mode - `end`, at the turn's own end; `recover`, at an opening or at a fill's held answer, by the state the browser kept of the taking; `again`, at the reader's word on an offer.
 */
function settleTurn(
  conversationId: string,
  ref: AssistantTurnRef,
  mode: 'end' | 'recover' | 'again',
): Promise<Settled> {
  const key = `${conversationId} ${ref.turn}`;
  const under = settlingNow.get(key);
  if (under !== undefined) return under;
  const settling = settleOnce(conversationId, ref, mode).finally(() => {
    settlingNow.delete(key);
  });
  settlingNow.set(key, settling);
  return settling;
}

async function settleOnce(
  conversationId: string,
  ref: AssistantTurnRef,
  mode: 'end' | 'recover' | 'again',
): Promise<Settled> {
  if (standingOfTurn(conversationId, ref.number) !== 'open') return { settled: 'apart' };
  const before = takingStateOf(conversationId, ref.number);
  let changes;
  try {
    changes = await changesOf(conversationId, ref.turn);
  } catch (error) {
    const words = wordsOf(error);
    // A turn the conversation's record never held began nothing, and has nothing to take.
    if (words.includes(`no turn ${ref.turn} in the conversation`)) {
      if (standingOfTurn(conversationId, ref.number) === 'open') {
        settleIn(conversationId, ref.number, 'let');
      }
      return { settled: 'let' };
    }
    return { settled: 'failed', words };
  }
  if (standingOfTurn(conversationId, ref.number) !== 'open') return { settled: 'apart' };
  if (!changes.ended) {
    return { settled: 'running', ...(changes.call === undefined ? {} : { call: changes.call }) };
  }
  if (changes.own) {
    settleIn(conversationId, ref.number, 'kept');
    return { settled: 'taken' };
  }
  if (mode === 'recover') {
    const statesKept = conversationId !== conversation.id || prefStored(keyOf(conversationId));
    const how = recoveryOf(before, statesKept);
    if (how === 'pass') return { settled: 'taken' };
    if (how === 'offer') {
      offer({ conversation: conversationId, turn: ref.turn, number: ref.number });
      return { settled: 'offered' };
    }
  }
  settleIn(conversationId, ref.number, 'started');
  let taken: Taken;
  try {
    taken = await takeResult(
      conversationId,
      ref.turn,
      changes.result,
      sentOfTurn(conversationId, ref.turn),
    );
  } catch (error) {
    // The taking stays begun and not kept: it is offered again.
    const words = wordsOf(error);
    if (conversationId === conversation.id) {
      patch(
        ref.turn,
        (one) => ({ ...one, error: `Its changes could not be taken: ${words}` }),
        true,
      );
    }
    offer({ conversation: conversationId, turn: ref.turn, number: ref.number });
    return { settled: 'failed', words };
  }
  const here = conversationId === conversation.id;
  if (here)
    patch(ref.turn, (one) => ({ ...one, result: resultWords(changes.result, taken) }), true);
  // A TAKING THAT COULD NOT READ A FILE IS NOT WHOLE: its drafts stay as
  // they were, and the turn is offered to be taken again.
  if (taken.lacking.length > 0) {
    offer({ conversation: conversationId, turn: ref.turn, number: ref.number });
    return { settled: 'offered' };
  }
  if (!here) settleIn(conversationId, ref.number, 'kept');
  else if (taken.kept && prefKept(keyOf(conversation.id))) settle(ref.number, 'kept');
  else {
    takenHere.add(ref.number);
    tell();
  }
  return { settled: 'taken' };
}

/** Offers a turn's result to be taken again. */
function offer(one: Offer): void {
  if (conversation.offers.some((held) => held.turn === one.turn)) return;
  conversation = { ...conversation, offers: [...conversation.offers, one] };
  tell();
}

function unoffer(turn: string): void {
  conversation = {
    ...conversation,
    offers: conversation.offers.filter((one) => one.turn !== turn),
  };
  tell();
  if (conversation.offers.length === 0) {
    for (const waited of offersWaited) waited();
    offersWaited.clear();
  }
}

/** Says on an offer why it still stands. */
function offerTrouble(turn: string, words: string): void {
  conversation = {
    ...conversation,
    offers: conversation.offers.map((one) =>
      one.turn === turn ? { ...one, trouble: words } : one,
    ),
  };
  tell();
}

/** Takes an offered result again, by the rules of a first taking, the
 * reader having seen what stands now. An offer whose result cannot be
 * read or taken whole stays, with the words. */
export async function takeOffer(one: Offer): Promise<void> {
  const done = await settleTurn(one.conversation, { turn: one.turn, number: one.number }, 'again');
  if (done.settled === 'failed') {
    offerTrouble(one.turn, `Its changes could not be read: ${done.words}`);
    return;
  }
  if (done.settled === 'running') {
    offerTrouble(one.turn, 'Its turn still runs on the platform.');
    return;
  }
  if (done.settled === 'offered') {
    offerTrouble(one.turn, "Some files couldn't be read. Try applying the changes again later.");
    return;
  }
  unoffer(one.turn);
}

/** Lets an offered result be: it stays on the plane, and its turn is
 * settled in the conversation it is of. */
export function letOfferBe(one: Offer): void {
  unoffer(one.turn);
  settleIn(one.conversation, one.number, 'let');
}

/** Waits until every offer is taken or let be. */
function offersSettled(): Promise<void> {
  if (conversation.offers.length === 0) return Promise.resolve();
  return new Promise((resolve) => {
    offersWaited.add(resolve);
  });
}

/**
 * At the window's opening: every turn after `after` that ended is taken
 * by itself where its taking never began, offered where it began and was
 * not kept, and passed where it was kept. A turn that still runs is
 * followed by its lines, and its end takes its result.
 */
async function recover(): Promise<void> {
  const id = conversation.id;
  const pending = conversation.turns
    .filter((turn) => turn.number > after)
    .sort((a, b) => a.number - b.number);
  for (const turn of pending) {
    if (conversation.id !== id) return;
    // A result that cannot be read now stays pending: the next fill asks again.
    await settleTurn(id, { turn: turn.id, number: turn.number }, 'recover');
  }
}

/** Where the browser gives the page no lock: what it keeps untaken of
 * every conversation of the namespace is offered. */
async function offerEverywhere(): Promise<void> {
  for (const key of prefKeys(CONVERSATION)) {
    const kept = keptConversation(key.slice(CONVERSATION.length));
    if (kept === undefined || kept.id === conversation.id) continue;
    for (const turn of kept.turns) {
      if (turn.number <= kept.after) continue;
      const state = kept.takings[String(turn.number)];
      if (state === 'kept' || state === 'let') continue;
      try {
        const changes = await changesOf(kept.id, turn.id);
        if (changes.ended && !changes.own) {
          offer({ conversation: kept.id, turn: turn.id, number: turn.number });
        }
      } catch {
        // A turn the plane does not name has nothing to offer.
      }
    }
  }
}

// A MESSAGE.

/** Whether a record of a turn's call is a line the turn tells: a line
 * of the vibe agent's own console. Its debug lines, kept where its
 * traces stand at debug, are the agent's own and no part of a turn. */
function told(record: TraceRecord): record is TraceRecord & { kind: 'log'; message: string } {
  return record.kind === 'log' && record.agentId === VIBE_AGENT && record.level !== 'debug';
}

/** A file handed with a message. */
export interface HandedFile {
  name: string;
  text: string;
}

/** Ends a turn here, with nothing of it to take. */
function endedHere(turnId: string, state: TurnState, error?: string): void {
  patch(
    turnId,
    (one) => ({
      ...one,
      state,
      endedAt: new Date().toISOString(),
      ...(error === undefined ? {} : { error }),
    }),
    true,
  );
  const number = turnOf(turnId)?.number;
  if (number !== undefined) settle(number, 'let');
}

/** What the fill left out, for the person to read under the message. */
function fillWords(answer: AssistantFillResult, left: readonly DraftLeft[]): FillWords | undefined {
  const drafts = [
    ...(answer.drafts ?? [])
      .filter((one) => one.left !== 'written')
      .map((one) => ({
        agentId: one.agentId,
        left: one.left,
        ...(one.why === undefined ? {} : { why: one.why }),
      })),
    ...left
      .filter((one) => !(answer.drafts ?? []).some((told) => told.agentId === one.agentId))
      .map((one) => ({ agentId: one.agentId, left: 'unresolved', why: one.why })),
  ];
  const agents = (answer.notLaid ?? []).map((one) => ({ agentId: one.agentId, why: one.why }));
  return drafts.length === 0 && agents.length === 0 ? undefined : { drafts, agents };
}

/**
 * Sends one turn: the reader's message, what the screen shows, the
 * files handed with it and what the row under the box holds. The turn
 * stands in the conversation at once, and is told as its call runs.
 */
export function sendTurn(
  message: string,
  about: About | undefined,
  files: HandedFile[],
  choice: RowChoice,
): void {
  // A TURN IS OF ONE NAMESPACE: the coding assistant works in that
  // namespace's own folder and its commands act there. A page that
  // stands in none sends no turn.
  if (ACTS_IN === undefined) return;
  const first: VibeTurn = {
    id: freshId(),
    number: 0,
    at: new Date().toISOString(),
    message,
    ...(about === undefined ? {} : { about }),
    files: files.map((file) => file.name),
    state: 'sending',
    lines: [],
    read: true,
    ...(choice.mode === undefined ? {} : { asked: choice.mode }),
  };
  void opened.then(() => send(first, about, files, choice));
}

async function send(
  first: VibeTurn,
  about: About | undefined,
  files: HandedFile[],
  choice: RowChoice,
): Promise<void> {
  // A conversation that was left takes no more messages: this one begins another.
  if (conversation.left) await newConversationNow();
  const number = Math.max(after, ...conversation.turns.map((turn) => turn.number), 0) + 1;
  conversation = { ...conversation, turns: [...conversation.turns, { ...first, number }] };
  keep();
  tell();
  if (!(await fill(first.id))) return;
  if (stopAsked.has(first.id)) {
    endedHere(first.id, 'stopped');
    return;
  }
  ask(first.id, about, files, choice);
}

/**
 * Makes the conversation's folder ready for a turn. The fill answers
 * what the conversation is: in use, with turns whose results wait, left,
 * gone past, short of a result's file, or ready. A stop holds every step.
 *
 * @returns Whether the folder is ready; false where the turn ended here.
 */
async function fill(turnId: string): Promise<boolean> {
  const controller = new AbortController();
  filling.set(turnId, controller);
  let gathered: Gathered | undefined;
  const stopped = (): boolean => {
    if (!stopAsked.has(turnId)) return false;
    endedHere(turnId, 'stopped');
    return true;
  };
  try {
    for (let round = 0; round < 32; round += 1) {
      if (stopped()) return false;
      gathered ??= await gatherDrafts(controller.signal);
      if (stopped()) return false;
      const turn = turnOf(turnId);
      if (turn === undefined) return false;
      const answer = unwrap(
        await gateway.assistantFill({
          client: plane,
          body: {
            conversation: conversation.id,
            turn: turnId,
            number: turn.number,
            after: afterSent(),
            drafts: draftsOfFill(gathered),
            ...(gathered.left.length === 0 ? {} : { left: gathered.left }),
          },
          signal: controller.signal,
        }),
        "the coding assistant's folder",
      );
      if (stopped()) return false;
      if (answer.held !== undefined) {
        if ((await whenHeld(turnId, answer.held)) !== 'again') return false;
        // A RECOVERY MAY HAVE WRITTEN THE DRAFTS: they are gathered again,
        // so the fill sends them as they stand now.
        gathered = undefined;
        continue;
      }
      if (answer.stale !== undefined) {
        const number = answer.stale.number + 1;
        patch(turnId, (one) => ({ ...one, number }), true);
        continue;
      }
      if (answer.missing !== undefined && answer.missing.length > 0) {
        gathered = await gatherAgain(gathered, answer.missing);
        continue;
      }
      const words = fillWords(answer, gathered.left);
      const sent = gathered.sent;
      patch(
        turnId,
        (one) => ({ ...one, sent, ...(words === undefined ? {} : { fill: words }) }),
        true,
      );
      return true;
    }
    endedHere(turnId, 'failed', "Couldn't prepare the folder. Send the message again.");
    return false;
  } catch (error) {
    if (stopped()) return false;
    endedHere(turnId, 'failed', wordsOf(error));
    return false;
  } finally {
    filling.delete(turnId);
  }
}

/** The words of a message held back because an earlier result could not be read. */
function notRead(number: number, words: string): string {
  return `Message not sent. The browser couldn’t load the changes from message ${String(number)} (${words}). Send your message again to retry. The browser will try to load those changes first.`;
}

/** What a fill answered `held` with: what the pane does before it fills again, if it does. */
async function whenHeld(turnId: string, held: AssistantHeld): Promise<'again' | 'ended'> {
  if (held.state === 'left') {
    // The conversation was left: its last result is taken where it was
    // not, and the message goes to a conversation of its own.
    const done = await settleTurn(
      conversation.id,
      { turn: held.turn, number: held.number },
      'recover',
    );
    if (done.settled === 'failed') {
      endedHere(turnId, 'failed', notRead(held.number, done.words));
      return 'ended';
    }
    const turn = turnOf(turnId);
    await newConversationNow();
    if (turn !== undefined) {
      conversation = { ...conversation, turns: [{ ...turn, number: 1 }] };
      keep();
      tell();
    }
    return 'again';
  }
  if (held.ended.length > 0) {
    // A reading or a taking under way ends first: what it writes is what the next fill sends.
    await settlingsEnded();
    for (const one of [...held.ended].sort((a, b) => a.number - b.number)) {
      const done = await settleTurn(conversation.id, one, 'recover');
      // A RESULT THAT CANNOT BE READ IS NEVER LET BE BY ITSELF: the
      // message is not sent, and the result is asked again with the next.
      if (done.settled === 'failed') {
        endedHere(turnId, 'failed', notRead(one.number, done.words));
        return 'ended';
      }
    }
    if (conversation.offers.length > 0) {
      patch(turnId, (one) => ({ ...one, waits: true }), false);
      await offersSettled();
      patch(turnId, (one) => ({ ...one, waits: false }), false);
    }
    // A turn of this window below the last that the fill named, which it
    // did not name, never ended on the plane: its message did not reach
    // it, and it is let be.
    const named = new Set(held.ended.map((one) => one.number));
    const top = Math.max(...named);
    for (const turn of conversation.turns) {
      if (turn.id === turnId || turn.number <= after || turn.number >= top) continue;
      if (named.has(turn.number) || turn.state === 'working' || turn.state === 'sending') continue;
      const state = takings[String(turn.number)];
      if (state !== 'kept' && state !== 'let') settle(turn.number, 'let');
    }
    return 'again';
  }
  // A fill of this very turn is under way elsewhere, a request the browser made again.
  if (held.turn === turnId) return 'again';
  // ANOTHER TURN OF THIS CONVERSATION HAS NOT ENDED: the pane follows it, and offers to stop it.
  let known = turnOf(held.turn);
  if (known === undefined) {
    known = {
      id: held.turn,
      number: held.number,
      at: new Date().toISOString(),
      message: '',
      files: [],
      state: 'lost',
      lines: [],
      read: true,
      ...(held.call === undefined ? {} : { callId: held.call }),
      ...(held.stop ? { stop: true } : {}),
    };
    const turns = [...conversation.turns];
    turns.splice(turns.length - 1, 0, known);
    conversation = { ...conversation, turns };
    keep();
    tell();
  }
  if (held.call !== undefined && known.state !== 'working')
    followAgain(held.turn, held.call, false);
  endedHere(
    turnId,
    'failed',
    'Message not sent. The coding assistant is still working on an earlier message in this conversation. Stop it or wait for it to finish, then send your message again.',
  );
  return 'ended';
}

/** Runs the coding assistant in the folder the fill made ready. */
function ask(
  turnId: string,
  about: About | undefined,
  files: HandedFile[],
  choice: RowChoice,
): void {
  const turn = turnOf(turnId);
  if (turn === undefined) return;
  const settings = {
    ...(choice.model === undefined ? {} : { model: choice.model }),
    ...(choice.effort === undefined ? {} : { effort: choice.effort }),
    ...(choice.mode === undefined ? {} : { mode: choice.mode }),
  };
  // The turn is of the namespace the page stands in. A page in `default` says none.
  const screen: About & { namespace?: string } = {
    ...(ACTS_IN === undefined || ACTS_IN === DEFAULT_NAMESPACE ? {} : { namespace: ACTS_IN }),
    ...(about ?? {}),
  };
  const body: AssistantAskBody = {
    message: turn.message,
    conversation: conversation.id,
    turn: turnId,
    ...(Object.keys(screen).length === 0 ? {} : { about: screen }),
    ...(files.length === 0 ? {} : { files }),
    ...(Object.keys(settings).length === 0 ? {} : { settings }),
  };
  asked.add(turnId);
  void sendAsk(body, {
    onAccepted: (callId) => {
      patch(turnId, (one) => ({ ...one, callId, state: 'working' }), true);
    },
    onRecord: (record) => {
      if (!told(record)) return;
      const added = record.message.split('\n');
      patch(turnId, (one) => ({ ...one, lines: [...one.lines, ...added] }), false);
    },
  }).then(async (outcome) => {
    const endedAt = new Date().toISOString();
    const wasStopped = stopAsked.has(turnId);
    patch(
      turnId,
      (one) => {
        const withCall = outcome.state !== 'refused' && outcome.callId !== undefined;
        const base: VibeTurn = {
          ...one,
          endedAt,
          ...(withCall ? { callId: outcome.callId as string } : {}),
        };
        if (outcome.state === 'completed') {
          const answer = outcome.result;
          const failed = answer.status === 'failed';
          return {
            ...base,
            state: wasStopped ? 'stopped' : failed ? 'failed' : 'done',
            ...(failed ? { error: answer.text } : { text: answer.text }),
            ...(answer.mode === '' ? {} : { mode: answer.mode }),
            ...(answer.began ? { began: true } : {}),
          };
        }
        if (wasStopped) return { ...base, state: 'stopped' };
        if (outcome.state === 'failed')
          return { ...base, state: 'failed', error: outcome.error.message };
        if (outcome.state === 'refused')
          return { ...base, state: 'failed', error: wordsOf(outcome.error) };
        return { ...base, state: 'lost', error: wordsOf(outcome.error) };
      },
      true,
    );
    await afterEnd(turnId);
  });
}

/**
 * Takes a turn's result once its call ended, or follows it again where
 * the plane says it has not ended: a stream that broke ends no turn.
 */
async function afterEnd(turnId: string): Promise<void> {
  const turn = turnOf(turnId);
  if (turn === undefined) return;
  // A turn whose taking began, was kept or was let be is taken by no end of a stream.
  if (takings[String(turn.number)] !== undefined || takenHere.has(turn.number)) return;
  const id = conversation.id;
  const done = await settleTurn(id, { turn: turnId, number: turn.number }, 'end');
  if (conversation.id !== id) return;
  if (done.settled === 'failed') {
    // The result stays pending: the next message asks for it first.
    patch(
      turnId,
      (one) => ({ ...one, error: `Its changes could not be read: ${done.words}` }),
      true,
    );
    return;
  }
  if (done.settled !== 'running') return;
  const now = turnOf(turnId);
  if (now === undefined) return;
  if (now.state === 'lost' && done.call !== undefined) {
    followAgain(turnId, done.call, false);
    return;
  }
  // THE TURN'S CALL ENDED, AND THE PLANE'S RECORD STILL HOLDS IT RUNNING:
  // the run that held its coding assistant ended with no answer. The
  // folder stays held until the reader leaves the turn.
  if (now.state !== 'working' && now.state !== 'sending') {
    patch(turnId, (one) => ({ ...one, stranded: true }), true);
  }
}

/**
 * Stops a turn. THE STOP IS FIRST THE WINDOW'S: it is recorded at once,
 * and holds every step of the message, so nothing of it reaches the
 * plane after it. Once the ask may have gone out, the stop is asked of
 * the plane as well, and the turn ends itself once its coding assistant
 * did.
 */
export async function stopTurn(turn: VibeTurn): Promise<void> {
  stopAsked.add(turn.id);
  patch(turn.id, (one) => ({ ...one, stop: true }), true);
  filling.get(turn.id)?.abort();
  const out = asked.has(turn.id) || turn.callId !== undefined || turn.state === 'lost';
  if (!out) return;
  try {
    unwrap(
      await gateway.assistantStop({
        client: plane,
        body: { conversation: conversation.id, turn: turn.id },
      }),
      'the stop',
    );
  } catch (error) {
    patch(turn.id, (one) => ({ ...one, error: wordsOf(error) }), true);
  }
}

/**
 * Leaves a turn that will not end: its result is made from the folder
 * as it lies and taken, and the conversation takes no more messages.
 */
export async function leaveTurn(turn: VibeTurn): Promise<void> {
  try {
    unwrap(
      await gateway.assistantStop({
        client: plane,
        body: { conversation: conversation.id, turn: turn.id, leave: true },
      }),
      'the leave',
    );
  } catch (error) {
    patch(turn.id, (one) => ({ ...one, error: wordsOf(error) }), true);
    return;
  }
  patch(
    turn.id,
    (one) => ({ ...one, left: true, state: 'stopped', endedAt: new Date().toISOString() }),
    true,
  );
  conversation = { ...conversation, left: true };
  keep();
  tell();
  await afterEnd(turn.id);
}

/** Empties the pane and starts another conversation, which holds
 * nothing of the earlier one: offered where no turn works, and once a
 * turn was left. */
export function newConversation(): void {
  if (vibeWorking(conversation) && !conversation.left) return;
  void newConversationNow();
}

/**
 * Reads the lines of a turn of an earlier window from the plane, once:
 * the call's own lines, and how it ended where this browser did not
 * hear its end. Where the plane keeps the call no longer, the turn
 * stands by what the browser kept of it.
 */
export async function readTurnLines(turn: VibeTurn, utc: boolean): Promise<void> {
  if (turn.read) return;
  patch(turn.id, (one) => ({ ...one, read: true }), false);
  if (turn.callId === undefined) return;
  const callId = turn.callId;
  try {
    const call = await readCall(callId, { debug: false, utc });
    const said = toldOf(call.records);
    patch(
      turn.id,
      (one) => (one.state === 'lost' ? endedBy(one, said) : { ...one, lines: said.lines }),
      true,
    );
    // A turn whose call still runs is followed again, to its end.
    if (turn.state === 'lost' && !said.over && call.call.status === 'running') {
      followAgain(turn.id, callId, utc);
    }
  } catch {
    // The plane keeps the call no longer: the turn stands as it is kept.
  }
}

/** What a turn's call tells of it: its lines, and how it ended once it did. */
interface Told {
  lines: string[];
  answered?: { text?: unknown; status?: unknown; began?: unknown };
  failure?: string;
  /** Whether the call said its end. */
  over: boolean;
}

function toldOf(records: readonly TraceRecord[]): Told {
  const said: Told = { lines: [], over: false };
  for (const record of records) tellOne(said, record);
  return said;
}

function tellOne(said: Told, record: TraceRecord): void {
  if (told(record)) said.lines.push(...record.message.split('\n'));
  else if (
    record.kind === 'function' &&
    record.function === TURN_FUNCTION &&
    record.agentId === VIBE_AGENT
  ) {
    said.over = true;
    if (record.error !== undefined) said.failure = record.error;
    else said.answered = Object(record.output) as NonNullable<Told['answered']>;
  }
}

/** A turn without the words of what failed: what a closed window said
 * of its lost request is no word of the turn's own end. */
function cleared(turn: VibeTurn): VibeTurn {
  const next = { ...turn };
  delete next.error;
  return next;
}

/** A turn this window did not see end, as its call tells its end; a
 * turn whose call does not say its end stays unknown. */
function endedBy(turn: VibeTurn, said: Told): VibeTurn {
  const base = { ...(said.over ? cleared(turn) : turn), lines: said.lines };
  if (said.answered !== undefined) {
    const text = typeof said.answered.text === 'string' ? said.answered.text : '';
    const began = said.answered.began === true ? { began: true } : {};
    return said.answered.status === 'failed'
      ? { ...base, ...began, state: 'failed', error: text }
      : { ...base, ...began, state: 'done', text };
  }
  if (said.failure !== undefined) return { ...base, state: 'failed', error: said.failure };
  return base;
}

/**
 * Follows again a turn whose call still runs: its lines from the
 * call's start, and its end, at which its result is taken. Stop is
 * asked of the turn here too.
 */
function followAgain(turnId: string, callId: string, utc: boolean): void {
  const said: Told = { lines: [], over: false };
  patch(turnId, (one) => ({ ...cleared(one), callId, state: 'working' }), true);
  followCall(
    callId,
    {
      debug: false,
      utc,
      onEnd: (error) => {
        const wasStopped = stopAsked.has(turnId);
        patch(
          turnId,
          (one) => {
            const now = { ...one, endedAt: new Date().toISOString() };
            if (said.over) return endedBy(now, said);
            if (wasStopped) return { ...now, lines: said.lines, state: 'stopped' };
            return {
              ...now,
              lines: said.lines,
              state: 'lost',
              ...(error === undefined ? {} : { error: wordsOf(error) }),
            };
          },
          true,
        );
        void afterEnd(turnId);
      },
    },
    (event) => {
      if (event.record === undefined) return;
      const before = said.lines.length;
      tellOne(said, event.record);
      if (said.lines.length !== before) {
        const lines = [...said.lines];
        patch(turnId, (one) => ({ ...one, lines }), false);
      }
    },
  );
}

/** What the coding assistant offers the box: its commands, and what the
 * row under the box may hold. */
export interface VibeOffers {
  commands: OfferedCommand[];
  offered: Offered;
}

const NO_OFFERS: VibeOffers = { commands: [], offered: { models: [], efforts: [] } };

/** What the coding assistant offers, asked when the pane is open: the
 * two lists are asked side by side, each of its own operation, and a
 * list that cannot be had is an empty one. */
export function useVibeOffers(
  enabled: boolean,
  assistant: string | undefined,
): UseQueryResult<VibeOffers> {
  return useQuery({
    queryKey: ['vibe', 'offers', assistant ?? ''],
    enabled,
    staleTime: 300_000,
    queryFn: async (): Promise<VibeOffers> => {
      const [commands, offered] = await Promise.all([
        gateway
          .assistantCommands({ client: plane })
          .then((result) => unwrap(result, "the coding assistant's commands").commands)
          .catch((): OfferedCommand[] => NO_OFFERS.commands),
        gateway
          .assistantModels({ client: plane })
          .then((result): Offered => unwrap(result, "the coding assistant's models"))
          .catch((): Offered => NO_OFFERS.offered),
      ]);
      return { commands, offered };
    },
  });
}

/** Where the browser keeps what the right column holds. */
const COLUMN = 'column.shown';

/**
 * What the right column holds, and the way to change it: the open
 * agent's info, the coding assistant, or nothing. It is one choice of
 * the reader's, kept in the browser, so the column is one or the other
 * or closed: opening one thing takes the other's place, and closing
 * what is open leaves the column closed.
 */
export function useColumn(minWidth = SIDE_PANEL_FROM): [ColumnShown, (next: ColumnShown) => void] {
  const [chosen, setChosen] = usePref<ColumnShown | null>(COLUMN, null);
  // What a reader chose with the info's button while it was the column's one thing.
  const [info] = usePref<boolean | null>('panel.shown', null);
  const wide = useMedia(`(min-width: ${String(minWidth)}px)`);
  return [columnShown(chosen, info, wide), setChosen];
}

/** Whether the coding assistant's pane stands open, and the way to open and close it. */
export function useVibeOpen(): [boolean, (open: boolean) => void] {
  const [shown, show] = useColumn();
  const set = useCallback(
    (open: boolean): void => {
      show(open ? 'assistant' : 'none');
    },
    [show],
  );
  return [shown === 'assistant', set];
}

/**
 * Whether the list of agents and an agent stand side by side. They do
 * on a window wide enough for the two; while the pane is open they do
 * only where the window has room for all three, and on a narrower one
 * they are the screen one at a time, the form a narrow window has.
 */
export function useListBeside(): boolean {
  const beside = useMedia(BESIDE);
  const roomy = useMedia(`(min-width: ${String(PANE_BESIDE_FROM)}px)`);
  const [open] = useVibeOpen();
  return beside && (roomy || !open);
}

/** Whether the open agent's info stands open, and the way to open and close it. */
export function useAgentPanel(mapSelection = false): [boolean, (shown: boolean) => void] {
  const [shown, show] = useColumn(mapSelection ? MAP_PANEL_FROM : SIDE_PANEL_FROM);
  const set = useCallback(
    (open: boolean): void => {
      show(open ? 'info' : 'none');
    },
    [show],
  );
  return [shown === 'info', set];
}

/** Whether the pane is laid over the middle: its wide form. */
export function useVibeWide(): [boolean, (wide: boolean) => void] {
  return usePref<boolean>('vibe.wide', false);
}

/** What the row under the box holds, as the reader chose it for the
 * coding assistant the plane binds: each coding assistant keeps its own
 * choice, so a model chosen under one is never sent to another. */
export function useRowChoice(
  assistant: string | undefined,
): [RowChoice, (next: RowChoice) => void] {
  const [choice, setChoice] = usePref<RowChoice>(`vibe.row.${assistant ?? 'none'}`, NO_CHOICE);
  return [choice, setChoice];
}

const NO_CHOICE: RowChoice = {};

/** What a way into the pane asks it to be about, until the reader sends
 * a message or takes it off: an agent, a call or a failure they chose
 * `Ask the coding assistant` on. */
let pinned: About | undefined;
/** How many times the pane was opened in this window. */
let openings = 0;
const pinListeners = new Set<() => void>();

function hearPins(listener: () => void): () => void {
  pinListeners.add(listener);
  return () => {
    pinListeners.delete(listener);
  };
}

/** Opens the pane, with the cursor in its box. */
export function openVibe(): void {
  openings += 1;
  setPref(COLUMN, 'assistant');
  for (const listener of pinListeners) listener();
}

/** Opens the pane on a thing: the request is about it. A thing with
 * nothing named is a request about nothing on the screen, as one for a
 * new agent is. */
export function openVibeOn(about: About): void {
  pinned = about;
  openVibe();
}

/** Lets go of what a way in pinned. */
export function unpinVibe(): void {
  if (pinned === undefined) return;
  pinned = undefined;
  for (const listener of pinListeners) listener();
}

/** What a way in pinned, heard as it changes. */
export function useVibePinned(): About | undefined {
  return useSyncExternalStore(hearPins, () => pinned);
}

/** The count of the pane's openings: each one puts the cursor in its box. */
export function useVibeOpenings(): number {
  return useSyncExternalStore(hearPins, () => openings);
}
