// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { DEFAULT_NAMESPACE } from '@cernanto/package-format/browser';
import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

import { plane, unwrap, wordsOf } from '../api/plane.js';
import { readCall } from '../api/queries.js';
import { followCall, sendAsk } from '../api/streams.js';
import * as gateway from '../gateway/sdk.gen.js';
import type { AssistantAskBody, TraceRecord } from '../gateway/types.gen.js';
import { BESIDE, columnShown, SIDE_PANEL_FROM } from '../model/layout.js';
import type { ColumnShown } from '../model/layout.js';
import { PANE_BESIDE_FROM, TURN_FUNCTION, VIBE_AGENT } from '../model/vibe.js';
import type { About, Offered, OfferedCommand, RowChoice } from '../model/vibe.js';
import { useMedia } from './media.js';
import { ACTS_IN } from './namespace.js';
import { getPref, setPref, usePref } from './prefs.js';

// The coding assistant's pane as this browser holds it: the
// conversation and its turns. A turn is one call of the plane's vibe
// agent, and what the coding assistant did in it is the call's own
// lines, read from the call's stream while it runs and from the plane
// again after a reload, for as long as the plane keeps them. What the
// browser itself keeps of a turn is what the reader wrote, the call it
// became and how it ended.

/** Where a turn stands. */
export type TurnState = 'sending' | 'working' | 'done' | 'failed' | 'stopped' | 'lost';

/** One turn of the conversation. */
export interface VibeTurn {
  /** The turn's id, made here. */
  id: string;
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
  /** Whether the turn began the coding assistant's session: true of a
   * conversation's first turn, and of a later one where the session of
   * the turns before it was not there to go on with. */
  began?: boolean;
  /** The words of what failed. */
  error?: string;
  /** When it ended. */
  endedAt?: string;
}

/** The conversation the pane shows. */
export interface VibeConversation {
  id: string;
  turns: VibeTurn[];
}

/** What the browser keeps of a turn: everything but its lines. */
type KeptTurn = Omit<VibeTurn, 'lines' | 'read'>;

const KEY = 'vibe.conversation';
/** How many turns of a conversation the browser keeps. */
const MOST = 100;

function freshId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

function load(): VibeConversation {
  const kept = getPref<{ id?: unknown; turns?: unknown } | null>(KEY, null);
  if (kept === null || typeof kept.id !== 'string' || !Array.isArray(kept.turns)) {
    return { id: freshId(), turns: [] };
  }
  const turns = (kept.turns as KeptTurn[])
    .filter((turn) => typeof turn.id === 'string' && typeof turn.message === 'string')
    .map((turn): VibeTurn => {
      // A turn that worked when its window closed is one this window
      // cannot follow: the plane tells what became of it.
      const open = turn.state === 'sending' || turn.state === 'working';
      return { ...turn, state: open ? 'lost' : turn.state, lines: [], read: false };
    });
  return { id: kept.id, turns };
}

let conversation: VibeConversation = load();
const listeners = new Set<() => void>();
let frame: number | undefined;
/** The requests of the turns that run, by the turn's id. */
const running = new Map<string, AbortController>();
/** The turns the reader stopped. */
const stopped = new Set<string>();

function keep(): void {
  const turns: KeptTurn[] = conversation.turns.slice(-MOST).map((turn) => {
    const kept: Partial<VibeTurn> = { ...turn };
    delete kept.lines;
    delete kept.read;
    return kept as KeptTurn;
  });
  setPref(KEY, { id: conversation.id, turns });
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
  return held.turns.some((turn) => turn.state === 'sending' || turn.state === 'working');
}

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
  // stands in none sends no turn, so none ever goes to `default`
  // because its page named no namespace.
  if (ACTS_IN === undefined) return;
  const turn: VibeTurn = {
    id: freshId(),
    at: new Date().toISOString(),
    message,
    ...(about === undefined ? {} : { about }),
    files: files.map((file) => file.name),
    state: 'sending',
    lines: [],
    read: true,
    ...(choice.mode === undefined ? {} : { asked: choice.mode }),
  };
  conversation = { ...conversation, turns: [...conversation.turns, turn] };
  keep();
  tell();
  const controller = new AbortController();
  running.set(turn.id, controller);
  const settings = {
    ...(choice.model === undefined ? {} : { model: choice.model }),
    ...(choice.effort === undefined ? {} : { effort: choice.effort }),
    ...(choice.mode === undefined ? {} : { mode: choice.mode }),
  };
  // The turn is of the namespace the page stands in: the coding
  // assistant works in that namespace's own folder, and its commands
  // act there. A page in `default` says none, as it always did.
  const screen: About & { namespace?: string } = {
    ...(ACTS_IN === DEFAULT_NAMESPACE ? {} : { namespace: ACTS_IN }),
    ...(about ?? {}),
  };
  const body: AssistantAskBody = {
    message,
    conversation: conversation.id,
    turn: turn.id,
    ...(Object.keys(screen).length === 0 ? {} : { about: screen }),
    ...(files.length === 0 ? {} : { files }),
    ...(Object.keys(settings).length === 0 ? {} : { settings }),
  };
  void sendAsk(body, {
    signal: controller.signal,
    onAccepted: (callId) => {
      patch(turn.id, (one) => ({ ...one, callId, state: 'working' }), true);
    },
    onRecord: (record) => {
      if (!told(record)) return;
      const added = record.message.split('\n');
      patch(turn.id, (one) => ({ ...one, lines: [...one.lines, ...added] }), false);
    },
  }).then((outcome) => {
    running.delete(turn.id);
    const endedAt = new Date().toISOString();
    const wasStopped = stopped.delete(turn.id);
    patch(
      turn.id,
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
            state: failed ? 'failed' : 'done',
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
  });
}

/**
 * Stops a turn: the cancel of its call, which ends the coding
 * assistant's session with it. A turn no copy took yet is let go by
 * ending its request.
 */
export async function stopTurn(turn: VibeTurn): Promise<void> {
  stopped.add(turn.id);
  if (turn.callId === undefined) {
    running.get(turn.id)?.abort();
    return;
  }
  try {
    unwrap(await gateway.cancel({ client: plane, path: { callId: turn.callId } }), 'the stop');
  } catch (error) {
    stopped.delete(turn.id);
    patch(turn.id, (one) => ({ ...one, error: wordsOf(error) }), true);
  }
}

/** Empties the pane and starts another conversation, which holds
 * nothing of the earlier one. The earlier turns stay in the vibe
 * agent's own Trace for as long as the plane keeps them. */
export function newConversation(): void {
  if (vibeWorking(conversation)) return;
  conversation = { id: freshId(), turns: [] };
  keep();
  tell();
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
      (one) => (one.state === 'lost' ? ended(one, said) : { ...one, lines: said.lines }),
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
function ended(turn: VibeTurn, said: Told): VibeTurn {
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
 * Follows again a turn that worked when its window closed and whose
 * call still runs: its lines from the call's start, and its end. Stop
 * is the cancel of the call here too.
 */
function followAgain(turnId: string, callId: string, utc: boolean): void {
  const said: Told = { lines: [], over: false };
  patch(turnId, (one) => ({ ...cleared(one), state: 'working' }), true);
  followCall(
    callId,
    {
      debug: false,
      utc,
      onEnd: (error) => {
        const wasStopped = stopped.delete(turnId);
        patch(
          turnId,
          (one) => {
            const now = { ...one, endedAt: new Date().toISOString() };
            if (said.over) return ended(now, said);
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
export function useColumn(): [ColumnShown, (next: ColumnShown) => void] {
  const [chosen, setChosen] = usePref<ColumnShown | null>(COLUMN, null);
  // What a reader chose with the info's button while it was the column's one thing.
  const [info] = usePref<boolean | null>('panel.shown', null);
  const wide = useMedia(`(min-width: ${String(SIDE_PANEL_FROM)}px)`);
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
export function useAgentPanel(): [boolean, (shown: boolean) => void] {
  const [shown, show] = useColumn();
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

/** What the row under the box holds, as the reader chose it. */
export function useRowChoice(): [RowChoice, (next: RowChoice) => void] {
  const [choice, setChoice] = usePref<RowChoice>('vibe.row', NO_CHOICE);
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
