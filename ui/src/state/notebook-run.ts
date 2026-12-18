// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  configValueOfWord,
  ensureNamespace,
  functionParameters,
  parseNotebook,
} from '@cernanto/package-format/browser';
import type {
  ContractRead,
  NotebookCell,
  NotebookCommand,
  NotebookPart,
} from '@cernanto/package-format/browser';

import { prepareCall } from '../model/call-form.js';
import { plane, PlaneError, wordsOf } from '../api/plane.js';
import type { GatewayResult } from '../api/plane.js';
import { followCall, refusalOfAnswer, sendCall, sendGitAct } from '../api/streams.js';
import type { StreamHandle } from '../api/streams.js';
import * as gateway from '../gateway/sdk.gen.js';
import type {
  AgentCrashResult,
  AgentEntry,
  GitCloneResult,
  LandedPackage,
  TraceRecord,
} from '../gateway/types.gen.js';
import { Conversation } from '../model/conversation.js';
import {
  cellsByPlace,
  continued,
  isOpen,
  keptAttempt,
  nextNumber,
  nextStep,
  OPEN_CALLS_MOST,
  openCalls,
  placesAfterEdit,
  readCell,
  runItems,
  withAttempt,
} from '../model/notebook.js';
import type {
  Attempt,
  AttemptState,
  CellReading,
  NotebookPage,
  Origin,
  PlaceMap,
  Run,
  RunAll,
  Step,
} from '../model/notebook.js';
import { queryClient, refreshWorkspace } from '../api/queries.js';
import type { LegacyFile } from './notebooks.js';
import { readDraftInput, drawId, forgetRun, keepRun, openRun, releaseRun } from './notebooks.js';
import { sha256Hex } from './sha256.js';

// ONE WINDOW'S RUN OF A NOTEBOOK, AND WHAT RUNS ITS CELLS. A cell is a
// `cernanto` command that the page itself turns into the operation of
// the gateway's document that the UI's screens already use: a landing,
// a call that is followed, a reading, a setting. Nothing is started
// anywhere else. What a cell did is kept as its attempt, by the
// browser; what it showed is this window's, for this visit, and is read
// again from the plane where the plane still has it.

/** What a deploy cell left: which agents ran already, and what landed. */
export interface DeployShown {
  ran: { agentId: string; version?: number | undefined }[];
  landed: LandedPackage[];
  resolved: LandedPackage[];
  warnings: string[];
}

/** What a clone cell left: the namespace it brought a repository into,
 * whether it made that namespace, the lines the act told as it ran, and
 * the act's own answer once it ended. */
export interface CloneShown {
  namespace: string;
  /** The cell made the namespace: the plane had none of that name. */
  made: boolean;
  /** The lines the act told, as they came: a line for each agent and each notebook. */
  lines: string[];
  /** What the clone answered, once it ended. */
  result?: GitCloneResult | undefined;
}

/** What a call cell holds of its call. */
export interface CallShown {
  agent: string;
  fn: string;
  conversation: Conversation;
  /** Whether the call's answer was heard or read. */
  answered: boolean;
  result?: unknown;
}

/** What a cell that reads an agent's package was answered. */
export interface ReadShown {
  agent: string;
  entry: AgentEntry;
  contract?: string | undefined;
}

/** What a config cell was answered. */
export interface ConfigShown {
  agent: string;
  /** The agent's settings, where the cell names none. */
  settings?: Record<string, unknown> | undefined;
  /** The one setting the cell names, with the value it has or was set to. */
  setting?: string | undefined;
  value?: unknown;
  /** Whether the cell set the value. */
  set?: boolean | undefined;
}

/** What a trace cell shows: an agent's newest call, or one call. */
export interface TraceShown {
  agent?: string | undefined;
  callId?: string | undefined;
  conversation: Conversation;
}

/** What this window holds of a cell beside its attempt, for this visit. */
export interface CellView {
  /** A failure's words. */
  error?: string | undefined;
  /** What the plane no longer holds of the cell, or does not hold yet. */
  note?: string | undefined;
  deploy?: DeployShown | undefined;
  crash?: AgentCrashResult | undefined;
  clone?: CloneShown | undefined;
  call?: CallShown | undefined;
  read?: ReadShown | undefined;
  config?: ConfigShown | undefined;
  trace?: TraceShown | undefined;
}

/** A notebook as its run reads it: one Markdown revision. */
export interface RunNotebook {
  parsed?: ReturnType<typeof parseNotebook>;
  files?: readonly LegacyFile[] | undefined;
  origin: Origin;
  name: string;
  revision: string;
  text: string;
}

/** What a run asks of the page around it. */
export interface RunSurroundings {
  page: NotebookPage;
  /** Clocks in UTC rather than this machine's zone. */
  utc: boolean;
  /** Read a workspace path or a public URL on demand. */
  fileBytes: (path: string, signal: AbortSignal) => Promise<Uint8Array>;
  /** The plane's agents changed: the screens ask for them again. */
  planeChanged: () => void;
}

/** How a run stands, for whoever draws it. */
export interface RunSnapshot {
  run: Run | undefined;
  parts: readonly NotebookPart[];
  readings: ReadonlyMap<number, CellReading>;
  views: ReadonlyMap<number, CellView>;
  all: RunAll | undefined;
  /** Where Run all stands still, or that it is done. */
  step: Step | undefined;
  /** Why something the reader asked was not done. */
  trouble: string | undefined;
}

/** How an answer of the gateway's client ended. */
type Ended<T> =
  | { how: 'ok'; data: T }
  | { how: 'refused'; words: string }
  | { how: 'failed'; words: string }
  | { how: 'unseen'; words: string };

/**
 * How a request that acts ended, told from its answer: an answer of the
 * gateway's own in the document's form says the plane refused it or
 * failed at it; anything else, and no answer at all, says only that the
 * outcome was not seen.
 */
function endOf<T>(result: GatewayResult<T>, what: string): Ended<T> {
  const response = result.response;
  if (response === undefined) {
    return {
      how: 'unseen',
      words: `The plane did not answer ${what}: it may have taken the request.`,
    };
  }
  if (response.ok && result.error === undefined) return { how: 'ok', data: result.data as T };
  const own = refusalOfAnswer(response.status, result.error, what);
  if (own === undefined) {
    return {
      how: 'unseen',
      words: `What came back for ${what} is no answer of the plane's gateway (${String(response.status)}): the request may have been taken.`,
    };
  }
  return { how: response.status >= 500 ? 'failed' : 'refused', words: own.message };
}

/** The answer of a call, as its own records tell it; nothing where they hold none. */
function answerOf(
  records: readonly TraceRecord[],
  callId: string,
): { output: unknown } | undefined {
  for (let at = records.length - 1; at >= 0; at -= 1) {
    const record = records[at];
    if (record?.kind === 'function' && record.callId === callId && record.error === undefined) {
      return { output: record.output };
    }
  }
  return undefined;
}

function commandKey(cell: NotebookCell): string {
  return sha256Hex(new TextEncoder().encode(cell.command));
}

/** An async operation belongs to an attempt, even when its cell moves. */
interface Operation {
  id: string;
  place: number;
  request: AbortController;
  dispatched: boolean;
  follow?: StreamHandle | undefined;
}

/**
 * One window's run of a notebook in one namespace.
 * It is made when the notebook is opened and let go when the reader
 * leaves it; the calls it started go on, on the plane.
 */
export class NotebookRunner {
  private run: Run | undefined;
  private parts: readonly NotebookPart[];
  private cells: ReadonlyMap<number, NotebookCell>;
  private readings = new Map<number, CellReading>();
  private views = new Map<number, CellView>();
  private all: RunAll | undefined;
  private step: Step | undefined;
  private trouble: string | undefined;
  private storageFailed = false;
  private readonly listeners = new Set<() => void>();
  private shot: RunSnapshot | undefined;
  private readonly active = new Map<string, Operation>();
  private gone = false;
  private told = false;
  private notebook: RunNotebook;
  private readonly around: RunSurroundings;

  constructor(notebook: RunNotebook, around: RunSurroundings) {
    this.notebook = notebook;
    this.around = { ...around };
    const parsed = notebook.parsed ?? parseNotebook(notebook.text);
    this.parts = parsed.parts;
    this.trouble = parsed.error;
    this.cells = cellsByPlace(this.parts);
    for (const [place, cell] of this.cells) this.readings.set(place, readCell(cell, around.page));
  }

  matches(text: string): boolean {
    return !this.gone && this.run !== undefined && this.notebook.text === text;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  snapshot = (): RunSnapshot => {
    this.shot ??= {
      run: this.run,
      parts: this.parts,
      readings: this.readings,
      views: this.views,
      all: this.all,
      step: this.step,
      trouble: this.run?.recoveryBlocked
        ? 'An earlier revision had unfinished operations. Check their outcomes before clearing the results to enable Run all.'
        : this.storageFailed
          ? 'This browser could not save the run. Check unfinished operations before retrying. Run all is paused.'
          : this.trouble,
    };
    return this.shot;
  };

  /** Tells whoever draws the run that it moved: once for all that moved in one turn. */
  private tell(): void {
    this.shot = undefined;
    if (this.told) return;
    this.told = true;
    queueMicrotask(() => {
      this.told = false;
      if (this.gone) return;
      for (const listener of this.listeners) listener();
    });
  }

  private live(op: Operation): boolean {
    return !this.gone && this.active.get(op.id) === op && this.attempt(op.place)?.id === op.id;
  }

  private operation(attempt: Attempt): Operation {
    const op = {
      id: attempt.id,
      place: attempt.place,
      request: new AbortController(),
      dispatched: false,
    };
    this.active.set(op.id, op);
    return op;
  }

  private retire(op: Operation): void {
    this.active.delete(op.id);
    op.follow?.stop();
    op.request.abort();
  }

  private view(op: Operation, change: Partial<CellView>): void {
    if (!this.live(op)) return;
    const place = op.place;
    this.views = new Map(this.views).set(place, { ...this.views.get(place), ...change });
    this.tell();
  }

  /** Keeps the run as it stands; answers whether the browser took it. */
  private keep(previous?: Run): boolean {
    if (this.run === undefined) return false;
    const kept: Run = { ...this.run, attempts: {} };
    for (const [place, one] of Object.entries(this.run.attempts)) {
      const own = this.cells.get(Number(place))?.own !== undefined;
      kept.attempts[place] = keptAttempt(one, own);
    }
    const took = keepRun(kept, previous);
    this.storageFailed = !took;
    if (!took) this.endAll();
    return took;
  }

  /** Lays an attempt into the run and keeps the run; answers whether the browser took it. */
  private note(attempt: Attempt): boolean {
    if (this.run === undefined) return false;
    this.run = withAttempt(this.run, attempt);
    const took = this.keep();
    this.tell();
    this.advance(attempt.place);
    return took;
  }

  /** A revision remaps attempts and their live callbacks together. A changed
   * command cannot inherit an old result, even if a caller gives a stale map. */
  revise(notebook: RunNotebook, mapping: PlaceMap | undefined, utc: boolean): void {
    if (this.gone) return;
    this.around.utc = utc;
    if (notebook.revision === this.notebook.revision) return;
    const previous = this.run;
    const parsed = notebook.parsed ?? parseNotebook(notebook.text);
    // Even an incomplete Raw edit owns a revision. It has no runnable
    // cells, so keep its unresolved operations for repair after reload.
    const placeOf = mapping ?? placesAfterEdit(this.parts, parsed.parts);
    const cells = cellsByPlace(parsed.parts);
    const attempts: Run['attempts'] = {};
    const displaced = new Map(Object.entries(previous?.displaced ?? {}));
    const views = new Map<number, CellView>();
    for (const attempt of Object.values(previous?.attempts ?? {})) {
      const place = placeOf(attempt.place);
      const cell = place === undefined ? undefined : cells.get(place);
      const old = this.cells.get(attempt.place);
      const op = this.active.get(attempt.id);
      if (
        place === undefined ||
        !cell ||
        !old ||
        old.command !== cell.command ||
        old.own !== cell.own ||
        old.waits !== cell.waits
      ) {
        if (
          old &&
          !attempt.reads &&
          !attempt.counted &&
          (attempt.state === 'unknown' || (isOpen(attempt) && op?.dispatched !== false))
        ) {
          const key = commandKey(old);
          const lost = keptAttempt({ ...attempt, state: 'unknown' }, old.own !== undefined);
          displaced.set(key, [...(displaced.get(key) ?? []), lost]);
        }
        if (op) this.retire(op);
        continue;
      }
      attempts[String(place)] = { ...attempt, place };
      if (op) op.place = place;
      const view = this.views.get(attempt.place);
      if (view) views.set(place, view);
    }
    if (notebook.text !== this.notebook.text) this.endAll();
    this.notebook = notebook;
    this.parts = parsed.parts;
    this.cells = cells;
    this.readings = new Map(
      [...cells].map(([place, cell]) => [place, readCell(cell, this.around.page)]),
    );
    this.views = views;
    this.trouble = parsed.error;
    if (previous) {
      // Undo can bring an absent command back. Only reattach an attempt
      // when there is exactly one possible match on both sides.
      if (displaced.size) {
        const candidates = new Map<string, number | null>();
        for (const [place, cell] of cells) {
          const key = commandKey(cell);
          candidates.set(key, candidates.has(key) ? null : place);
        }
        for (const [key, lost] of displaced) {
          const place = candidates.get(key);
          const attempt = lost[0];
          if (place == null || attempts[String(place)] || lost.length !== 1 || !attempt) continue;
          attempts[String(place)] = { ...attempt, place };
          displaced.delete(key);
        }
      }
      this.run = {
        ...previous,
        revision: notebook.revision,
        attempts,
        displaced: Object.fromEntries(displaced),
      };
      this.keep(previous);
    }
    this.tell();
  }

  /**
   * Changes the places of what two cells show, for two cells alike that
   * changed places in a text they left as it was. A cell at work stays
   * where it is.
   */
  swap(one: number, other: number): void {
    if (this.run === undefined) return;
    const first = this.attempt(one);
    const second = this.attempt(other);
    if (isOpen(first) || isOpen(second)) return;
    const attempts = { ...this.run.attempts };
    Reflect.deleteProperty(attempts, String(one));
    Reflect.deleteProperty(attempts, String(other));
    if (first !== undefined) attempts[String(other)] = { ...first, place: other };
    if (second !== undefined) attempts[String(one)] = { ...second, place: one };
    this.run = { ...this.run, attempts };
    const moved = <T>(map: Map<number, T>): void => {
      const a = map.get(one);
      const b = map.get(other);
      map.delete(one);
      map.delete(other);
      if (a !== undefined) map.set(other, a);
      if (b !== undefined) map.set(one, b);
    };
    moved(this.views);
    if (first) {
      const op = this.active.get(first.id);
      if (op) op.place = other;
    }
    if (second) {
      const op = this.active.get(second.id);
      if (op) op.place = one;
    }
    this.keep();
    this.tell();
  }

  private attempt(place: number): Attempt | undefined {
    return this.run?.attempts[String(place)];
  }

  /** Changes the attempt of a cell, where it is still the one that was begun. */
  private change(place: number, id: string, patch: Partial<Attempt>): void {
    const now = this.attempt(place);
    if (now === undefined || now.id !== id) return;
    this.note({ ...now, ...patch });
  }

  private end(op: Operation, state: AttemptState, error?: string): void {
    if (!this.live(op)) return;
    if (error !== undefined) this.view(op, { error });
    this.active.delete(op.id);
    this.change(op.place, op.id, {
      state,
      endedAt: new Date().toISOString(),
      ...(error === undefined ? {} : { error }),
    });
  }

  /**
   * Opens the window's run: the one it held before a reload, as a page
   * loaded anew finds it, or a run begun now. A call that was open is
   * followed again by its id; nothing is sent again.
   */
  async open(): Promise<void> {
    if (this.disposed() || this.run) return;
    // A run is of one namespace. The page of every namespace acts in none, and shows the run of none.
    const run = await openRun(
      this.notebook.origin,
      this.notebook.name,
      this.notebook.revision,
      this.around.page.all ? '*' : this.around.page.namespace,
    );
    if (run.revision !== this.notebook.revision) {
      releaseRun(run);
      await this.open();
      return;
    }
    if (this.gone) {
      releaseRun(run);
      return;
    }
    this.run = run;
    this.tell();
    for (const attempt of Object.values(this.run.attempts)) {
      if (attempt.kind !== 'call' || attempt.callId === undefined) continue;
      this.follow(this.operation(attempt), attempt.callId);
    }
  }

  private disposed(): boolean {
    return this.gone;
  }

  /** Lets the window's hold of its streams go; the calls go on, on the plane. */
  dispose(): void {
    this.gone = true;
    this.all = undefined;
    this.step = undefined;
    for (const op of this.active.values()) this.retire(op);
    if (this.run) releaseRun(this.run);
    this.listeners.clear();
  }

  /**
   * Runs one cell, at its reader's own press or as Run all reaches it.
   *
   * @param place - The cell.
   * @param typed - The command its reader typed, for a cell that is the reader's own to run.
   */
  start(place: number, typed?: string): void {
    const cell = this.cells.get(place);
    if (this.gone || cell === undefined || this.run === undefined) return;
    if (isOpen(this.attempt(place))) return;
    this.trouble = undefined;
    const reading =
      typed === undefined
        ? this.readings.get(place)
        : readCell({ command: typed }, this.around.page);
    if (reading === undefined) return;
    const command = reading.command;
    const attempt: Attempt = {
      id: drawId(),
      place,
      kind: command.kind,
      state: 'sending',
      at: new Date().toISOString(),
      n: nextNumber(this.run),
      ...(reading.reads ? { reads: true } : {}),
    };
    this.views = new Map(this.views);
    this.views.delete(place);
    const prior = this.active.get(this.attempt(place)?.id ?? '');
    if (prior) this.retire(prior);
    const refuse = (words: string): void => {
      this.note({ ...attempt, state: 'refused', endedAt: attempt.at, error: words });
    };
    if (reading.refusal !== undefined) {
      refuse(reading.refusal);
      return;
    }
    if (command.kind === 'call' && openCalls(this.run) >= OPEN_CALLS_MOST) {
      refuse(
        `${String(OPEN_CALLS_MOST)} calls of this window are open, the most it follows at once: stop one first.`,
      );
      return;
    }
    // AN ATTEMPT IS NOTED BEFORE ANYTHING IS SENT, and a cell that acts
    // is sent only where the browser took the note: a page loaded anew
    // in the middle must find that something went out.
    const took = this.note(attempt);
    if (!took && !reading.reads) {
      refuse(
        'The browser did not keep the note of this attempt, its storage full or closed to this page, so nothing was sent: a reload would show this cell as not run while it had acted.',
      );
      return;
    }
    const op = this.operation(attempt);
    const done = (work: Promise<void>): void => {
      work.catch((error: unknown) => {
        this.end(op, op.dispatched ? 'unknown' : 'failed', wordsOf(error));
      });
    };
    switch (command.kind) {
      case 'deploy':
        done(this.deploy(op, command));
        return;
      case 'crash':
        done(this.crash(op, command.agent));
        return;
      case 'clone':
        done(this.clone(op, command));
        return;
      case 'call':
        done(this.call(op, command));
        return;
      case 'config':
        done(this.config(op, command));
        return;
      case 'trace':
        done(this.trace(op, command));
        return;
      case 'source':
      case 'contract':
      case 'compiled':
      case 'tests':
        done(this.read(op, command.agent));
        return;
      case 'refused':
        refuse(command.why);
    }
  }

  /** A lost answer leaves the crash uncertain. Repeating it could end the replacement. */
  private async crash(op: Operation, agentId: string): Promise<void> {
    this.change(op.place, op.id, { state: 'running' });
    if (!this.live(op)) return;
    op.dispatched = true;
    const response = await gateway.agentCrash({
      client: plane,
      path: { agentId },
      signal: op.request.signal,
    });
    if (!this.live(op)) return;
    this.around.planeChanged();
    const result = endOf(response, `the crash of ${agentId}`);
    if (result.how === 'ok') {
      this.view(op, { crash: result.data });
      this.end(op, 'done');
      return;
    }
    // A failed recovery check can arrive after the process has already
    // been stopped. The response alone cannot establish a safe retry.
    this.end(op, 'unknown', result.words);
  }

  /** A deploy cell makes sure its agents run: one that runs is left as it is, and one that does not is landed from the registry by its id. */
  private async deploy(
    op: Operation,
    command: Extract<NotebookCommand, { kind: 'deploy' }>,
  ): Promise<void> {
    this.change(op.place, op.id, { state: 'running' });
    const standing = await gateway.agents({ client: plane, signal: op.request.signal });
    if (!this.live(op)) return;
    const read = endOf(standing, "the namespace's agents");
    if (read.how !== 'ok') {
      // Nothing was landed yet: the look at the namespace is a reading.
      this.end(op, 'failed', read.words);
      return;
    }
    const ran: DeployShown['ran'] = [];
    const missing: string[] = [];
    for (const target of command.targets) {
      if (!read.data.agents.some((entry) => entry.agentId === target)) {
        missing.push(target);
        continue;
      }
      const version = read.data.versions
        .filter((entry) => entry.agentId === target)
        .sort((a, b) => b.version - a.version)
        .find((entry) => entry.status === 'active');
      ran.push({ agentId: target, version: version?.version });
    }
    if (missing.length === 0) {
      this.view(op, { deploy: { ran, landed: [], resolved: [], warnings: [] } });
      this.end(op, 'done');
      return;
    }
    if (!this.live(op)) return;
    op.dispatched = true;
    const landing = endOf(
      await gateway.land({
        client: plane,
        signal: op.request.signal,
        body: missing.length === 1 ? { target: missing[0] ?? '' } : { targets: missing },
      }),
      'the landing',
    );
    this.around.planeChanged();
    if (landing.how === 'ok') {
      this.view(op, {
        deploy: {
          ran,
          landed: landing.data.landed,
          resolved: landing.data.resolved,
          warnings: landing.data.warnings,
        },
      });
      this.end(op, 'done');
      return;
    }
    this.end(op, landing.how === 'unseen' ? 'unknown' : landing.how, landing.words);
  }

  /**
   * A clone cell brings a repository into a namespace: the one the
   * command names, or the page's own. The namespace is made first where
   * the plane has none of that name, by the kit's own step, the one the
   * cli's verb makes. Then the git agent's clone is made as an act and
   * followed: each line it tells is shown as it comes, and its answer
   * when it ends. Nobody is there to answer a login's ask from a cell,
   * so a repository that asks for one ends the act in the git agent's
   * words.
   */
  private async clone(
    op: Operation,
    command: Extract<NotebookCommand, { kind: 'clone' }>,
  ): Promise<void> {
    this.change(op.place, op.id, { state: 'running' });
    const namespace = command.namespace ?? this.around.page.namespace;
    // Whether the cell still shows this attempt: the page was not left, and the cell was not run again or cleared.
    const live = (): boolean => this.live(op);
    let made: boolean;
    try {
      made = (
        await ensureNamespace(
          {
            namespaces: async () => {
              const read = endOf(
                await gateway.namespaces({ client: plane, signal: op.request.signal }),
                "the plane's namespaces",
              );
              if (read.how !== 'ok') throw new Error(read.words);
              return read.data.namespaces;
            },
            namespaceCreate: async (name) => {
              op.request.signal.throwIfAborted();
              op.dispatched = true;
              const created = endOf(
                await gateway.namespaceCreate({
                  client: plane,
                  body: { name },
                  signal: op.request.signal,
                }),
                `the making of the namespace ${name}`,
              );
              if (created.how !== 'ok') throw new Error(created.words);
            },
          },
          namespace,
        )
      ).made;
    } catch (error) {
      // The namespace was not made, and nothing was cloned.
      if (live()) this.end(op, 'failed', wordsOf(error));
      return;
    }
    if (!live()) return;
    const lines: string[] = [];
    const show = (result?: GitCloneResult): void => {
      if (live()) this.view(op, { clone: { namespace, made, lines: [...lines], result } });
    };
    show();
    // The request is the cell's own to stop, as a call's is: a stop before the plane took the act ends
    // the request, and one after it cancels the act, whose end this same stream then tells.
    const request = op.request;
    op.dispatched = true;
    const outcome = await sendGitAct<GitCloneResult>(
      'clone',
      {
        address: command.address,
        ...(command.branch === undefined ? {} : { branch: command.branch }),
        ...(command.follow ? { follow: true } : {}),
        attended: false,
      },
      {
        namespace,
        signal: request.signal,
        onAccepted: (callId) => {
          if (this.live(op)) this.change(op.place, op.id, { callId });
        },
        onRecord: (record) => {
          if (record.kind !== 'log' || record.level === 'debug') return;
          lines.push(record.message);
          show();
        },
      },
    );
    this.around.planeChanged();
    if (namespace === this.around.page.namespace) refreshWorkspace(queryClient);
    if (!live()) return;
    if (outcome.state === 'completed') {
      show(outcome.result);
      this.end(op, 'done');
      return;
    }
    if (outcome.state === 'lost') {
      this.end(
        op,
        'unknown',
        request.signal.aborted
          ? `The request was stopped before the plane was heard to take the clone. It may have begun: look at the Git screen of the namespace ${namespace}.`
          : `${wordsOf(outcome.error)} The clone may still go on in the plane: look at the Git screen of the namespace ${namespace}.`,
      );
      return;
    }
    this.end(op, outcome.state === 'refused' ? 'refused' : 'failed', outcome.error.message);
  }

  /** A call cell is sent as the Trace tab's send box sends a call, and followed as it runs. */
  private async call(
    op: Operation,
    command: Extract<NotebookCommand, { kind: 'call' }>,
  ): Promise<void> {
    const refuse = (words: string): void => {
      this.end(op, 'refused', words);
    };
    // Its arguments are read against the agent's contract, which the
    // page asks for first: a contract that cannot be read stops the
    // cell with nothing sent.
    const files = this.notebook.files;
    const described = endOf(
      await gateway.describe({
        client: plane,
        path: { agentId: command.agent },
        signal: op.request.signal,
      }),
      `the contract of ${command.agent}`,
    );
    if (!this.live(op)) return;
    if (described.how !== 'ok') {
      refuse(`${described.words} Nothing was sent.`);
      return;
    }
    const contract = described.data.contract;
    if (contract === undefined) {
      refuse(`The plane holds no contract of ${command.agent}: nothing was sent.`);
      return;
    }
    const parameters = functionParameters(contract, command.fn, described.data.agent.functions);
    const read: ContractRead = {
      ...(parameters === undefined ? {} : { parameters }),
      contractHash: sha256Hex(new TextEncoder().encode(contract)),
    };
    let args: unknown;
    try {
      args = await prepareCall(command, read, (path) => {
        const draft = files?.find((file) => file.path === path);
        return draft
          ? readDraftInput(draft, op.request.signal)
          : this.around.fileBytes(path, op.request.signal);
      });
    } catch (error) {
      refuse(wordsOf(error));
      return;
    }
    if (!this.live(op)) return;
    if (!this.live(op)) return;
    const conversation = new Conversation();
    const records: TraceRecord[] = [];
    this.view(op, {
      call: { agent: command.agent, fn: command.fn, conversation, answered: false },
    });
    const request = op.request;
    op.dispatched = true;
    let callId: string | undefined;
    const outcome = await sendCall(command.agent, command.fn, args, {
      utc: this.around.utc,
      debug: false,
      in: command.in,
      contractHash: read.contractHash,
      signal: request.signal,
      onAccepted: (accepted) => {
        callId = accepted;
        if (this.live(op)) this.change(op.place, op.id, { state: 'running', callId: accepted });
      },
      onStarted: () => {
        this.around.planeChanged();
      },
      onRecord: (record, lines) => {
        records.push(record);
        conversation.add(record, lines);
        this.view(op, {});
      },
    });
    if (!this.live(op)) return;
    const shown = this.views.get(op.place)?.call;
    if (outcome.state === 'completed') {
      if (shown !== undefined) {
        this.view(op, { call: { ...shown, answered: true, result: outcome.result } });
      }
      this.end(op, 'done');
    } else if (outcome.state === 'failed') {
      this.end(op, 'failed', outcome.error.message);
    } else if (outcome.state === 'refused') {
      // A call of a module's function can have started the module by itself before it was refused.
      this.around.planeChanged();
      this.end(op, 'refused', outcome.error.message);
    } else if (callId !== undefined) {
      // The call is the plane's from the moment a copy took it: it is followed again by its id.
      op.dispatched = false;
      this.follow(op, callId);
    } else {
      this.end(
        op,
        'unknown',
        request.signal.aborted
          ? 'The request was stopped before a copy was heard to take the call. The call may have been made.'
          : `${wordsOf(outcome.error)} The call may have been made.`,
      );
    }
  }

  /**
   * Follows a call by its id, as the plane holds it: its records, and
   * its end where its own records tell one. Where the plane holds no
   * record of it, or the call still runs when its records were read,
   * the cell says so, and nothing looks again by itself.
   */
  private follow(op: Operation, callId: string): void {
    op.follow?.stop();
    const reading = this.readings.get(op.place);
    const command = reading?.command.kind === 'call' ? reading.command : undefined;
    const conversation = new Conversation();
    const records: TraceRecord[] = [];
    this.view(op, {
      note: undefined,
      call: {
        agent: command?.agent ?? '',
        fn: command?.fn ?? '',
        conversation,
        answered: false,
      },
    });
    const handle = followCall(
      callId,
      {
        view: 'live',
        utc: this.around.utc,
        debug: false,
        onEnd: (error) => {
          op.follow = undefined;
          const kept = this.attempt(op.place);
          if (!this.live(op) || !kept) return;
          // An end that the browser kept stands: the records are read for what the call showed.
          const settle = (state: AttemptState, words?: string): void => {
            if (isOpen(kept) || kept.state === 'unknown') this.end(op, state, words);
            else {
              if (words !== undefined) this.view(op, { error: words });
              this.active.delete(op.id);
            }
          };
          const state = conversation.calls.get(callId);
          if (state === undefined) {
            const none = error instanceof PlaneError && error.status === 404;
            this.view(op, {
              note: none
                ? `The plane holds no record of the call ${callId}: its agent keeps no traces, they are past their days, or they are not written yet. A trace can arrive a little after its call.`
                : `The call ${callId} could not be read: ${wordsOf(error)}`,
            });
            if (isOpen(kept)) this.end(op, 'unknown');
            return;
          }
          if (state.status === 'running') {
            this.view(op, {
              note: `The call ${callId} was still at work when its records were read.`,
            });
            return;
          }
          if (state.status === 'error') {
            // What a failure says of a cell that is the reader's own is shown for this visit alone.
            settle('failed', state.error ?? 'The call failed.');
            return;
          }
          const answer = answerOf(records, callId);
          const shown = this.views.get(op.place)?.call;
          if (shown !== undefined) {
            this.view(op, {
              call: {
                ...shown,
                answered: answer !== undefined,
                ...(answer === undefined ? {} : { result: answer.output }),
              },
              ...(answer === undefined
                ? {
                    note: "The plane's records of this call hold no answer: it is past its days, or was left out of the trace.",
                  }
                : {}),
            });
          }
          settle('done');
        },
      },
      (event) => {
        if (event.record === undefined) return;
        records.push(event.record);
        conversation.add(event.record, event.lines ?? []);
        this.view(op, {});
      },
    );
    op.follow = handle;
  }

  /** Reads a call again by its id, at its reader's press. */
  lookAgain(place: number): void {
    const attempt = this.attempt(place);
    if (this.gone || attempt?.kind !== 'call' || !attempt.callId) return;
    this.follow(this.active.get(attempt.id) ?? this.operation(attempt), attempt.callId);
  }

  /** A cell that shows an agent's package reads the agent's entry and its contract. */
  private async read(op: Operation, agent: string): Promise<void> {
    this.change(op.place, op.id, { state: 'running' });
    const described = endOf(
      await gateway.describe({ client: plane, path: { agentId: agent } }),
      `the agent ${agent}`,
    );
    if (!this.live(op)) return;
    if (described.how !== 'ok') {
      this.end(op, 'failed', described.words);
      return;
    }
    this.view(op, {
      read: { agent, entry: described.data.agent, contract: described.data.contract },
    });
    this.end(op, 'done');
  }

  /** A config cell shows an agent's settings or one of them, or sets one, by the configuration's own operations. */
  private async config(
    op: Operation,
    command: Extract<NotebookCommand, { kind: 'config' }>,
  ): Promise<void> {
    this.change(op.place, op.id, { state: 'running' });
    const { agent, setting } = command;
    if (setting === undefined) {
      const listed = endOf(
        await gateway.configList({ client: plane, query: { place: agent } }),
        `the settings of ${agent}`,
      );
      if (listed.how !== 'ok') {
        this.end(op, 'failed', listed.words);
        return;
      }
      this.view(op, { config: { agent, settings: listed.data.configuration } });
      this.end(op, 'done');
      return;
    }
    const key = `${agent}/${setting}`;
    if (command.value === undefined) {
      const got = endOf(
        await gateway.configGet({ client: plane, body: { key } }),
        `the setting ${setting} of ${agent}`,
      );
      if (got.how !== 'ok') {
        this.end(op, 'failed', got.words);
        return;
      }
      this.view(op, { config: { agent, setting, value: got.data.value } });
      this.end(op, 'done');
      return;
    }
    const value = configValueOfWord(command.value);
    if (!this.live(op)) return;
    op.dispatched = true;
    const set = endOf(
      await gateway.configSet({
        client: plane,
        signal: op.request.signal,
        body: { key, value },
      }),
      `the setting ${setting} of ${agent}`,
    );
    this.around.planeChanged();
    if (set.how === 'ok') {
      this.view(op, { config: { agent, setting, value, set: true } });
      this.end(op, 'done');
      return;
    }
    this.end(op, set.how === 'unseen' ? 'unknown' : set.how, set.words);
  }

  /** A trace cell shows an agent's newest call, or the call its command names. */
  private async trace(
    op: Operation,
    command: Extract<NotebookCommand, { kind: 'trace' }>,
  ): Promise<void> {
    this.change(op.place, op.id, { state: 'running' });
    let callId: string | undefined = command.subject.includes(':') ? command.subject : undefined;
    const agent = callId === undefined ? command.subject : undefined;
    if (agent !== undefined) {
      const calls = endOf(
        await gateway.calls({ client: plane, query: { agent, limit: 1 } }),
        `the calls of ${agent}`,
      );
      if (calls.how !== 'ok') {
        this.end(op, 'failed', calls.words);
        return;
      }
      callId = calls.data.calls[0]?.callId;
      if (callId === undefined) {
        this.view(op, {
          trace: { agent, conversation: new Conversation() },
          note: `The plane holds no call of ${agent}.`,
        });
        this.end(op, 'done');
        return;
      }
    }
    if (!this.live(op) || callId === undefined) return;
    const conversation = new Conversation();
    const asked = callId;
    this.view(op, { trace: { agent, callId: asked, conversation } });
    const handle = followCall(
      asked,
      {
        view: 'live',
        utc: this.around.utc,
        debug: false,
        onEnd: (error) => {
          op.follow = undefined;
          if (!this.live(op)) return;
          if (error !== undefined && conversation.messages.length === 0) {
            this.end(op, 'failed', wordsOf(error));
            return;
          }
          this.end(op, 'done');
        },
      },
      (event) => {
        if (event.record === undefined) return;
        conversation.add(event.record, event.lines ?? []);
        this.view(op, {});
      },
    );
    op.follow = handle;
  }

  /**
   * Stops a cell. A call that a copy took is asked to cancel, by the
   * document's own operation, and its cell shows what the call's own
   * records say of its end. Before a copy took the call there is no id
   * to cancel: the page's own request is ended, and its outcome is not
   * seen.
   */
  stop(place: number): void {
    const attempt = this.attempt(place);
    if (this.gone || !attempt || !isOpen(attempt) || attempt.state === 'stopping') return;
    const op = this.active.get(attempt.id);
    if (!op) return;
    this.endAll();
    if (!attempt.callId) {
      op.request.abort();
      op.follow?.stop();
      this.end(op, op.dispatched ? 'unknown' : 'stopped');
      return;
    }
    const callId = attempt.callId;
    this.change(place, attempt.id, { state: 'stopping' });
    void gateway.cancel({ client: plane, path: { callId } }).then((result) => {
      if (!this.live(op)) return;
      const ended = endOf(result, 'the cancel');
      if (ended.how !== 'ok') {
        this.view(op, { error: `The cancel was not taken: ${ended.words}` });
        this.change(op.place, op.id, { state: 'running' });
      }
      if (!op.dispatched && !op.follow && attempt.kind === 'call') this.follow(op, callId);
    });
  }

  /** Counts an attempt whose outcome was not seen as made: its reader looked, and says so. */
  countAsMade(place: number): void {
    const attempt = this.attempt(place);
    if (attempt === undefined || attempt.state !== 'unknown') return;
    if (
      this.all &&
      this.step?.do === 'halt' &&
      this.step.why === 'unknown' &&
      this.step.place === place
    ) {
      this.all = { ...this.all, passed: [...this.all.passed, `cell:${String(place)}`] };
    }
    this.note({ ...attempt, counted: true });
  }

  /** Asks the calls of the run that are still open to cancel, and forgets the run. It undoes nothing that was done. */
  clear(): void {
    if (this.gone || this.run === undefined) return;
    for (const attempt of Object.values(this.run.attempts)) {
      if (!isOpen(attempt)) continue;
      if (attempt.callId !== undefined) {
        void gateway.cancel({ client: plane, path: { callId: attempt.callId } });
      }
    }
    for (const op of this.active.values()) this.retire(op);
    forgetRun(this.run);
    this.storageFailed = false;
    this.views = new Map();
    this.all = undefined;
    this.step = undefined;
    this.trouble = undefined;
    this.run = undefined;
    this.tell();
    void this.open();
  }

  /**
   * Starts Run all from a cell: its list is the cells of the revision
   * from that cell on, fixed now, and it never goes back above it.
   */
  runAll(from: number): void {
    if (this.gone || this.run === undefined || Object.values(this.run.attempts).some(isOpen))
      return;
    if (this.run.recoveryBlocked) return;
    if (this.storageFailed && !this.keep()) return;
    const ambiguous = new Set<number>();
    if (this.run.displaced && Object.keys(this.run.displaced).length) {
      for (const [place, cell] of this.cells) {
        if (this.run.displaced[commandKey(cell)]) ambiguous.add(place);
      }
    }
    this.all = {
      ambiguous,
      revision: this.notebook.revision,
      since: new Date().toISOString(),
      items: runItems(this.parts, from),
      at: 0,
      passed: [],
      waits: [],
    };
    this.step = undefined;
    this.trouble = undefined;
    this.tell();
    this.advance();
  }

  /** Ends Run all where it stands; the cells it started go on. */
  endAll(): void {
    this.all = undefined;
    this.step = undefined;
    this.tell();
  }

  /** Goes on from the cell after the one Run all stands at; a cell that was passed is not come back to. */
  continueAll(): void {
    if (this.all === undefined || this.step?.do !== 'halt') return;
    const attempt = this.attempt(this.step.place);
    if (this.step.why === 'unknown' || (attempt?.state === 'unknown' && !attempt.counted)) {
      this.trouble = 'The outcome of this cell was not seen: settle it first.';
      this.tell();
      return;
    }
    this.all = continued(this.all, this.step);
    this.step = undefined;
    this.tell();
    this.advance();
  }

  /** Takes Run all one step on, for as long as it has a cell to run. */
  private advance(changed?: number): void {
    if (this.gone || this.all === undefined || this.run === undefined) return;
    if (this.step?.do === 'done') return;
    // An unrelated call cannot lift a pause. Starting or settling
    // the paused cell replaces the old reason with its actual state.
    if (this.step?.do === 'halt' && this.step.place !== changed) return;
    const step = nextStep(this.all, {
      run: this.run,
      readings: this.readings,
      answeredNothing: (place) => {
        const call = this.views.get(place)?.call;
        if (call === undefined || !call.answered) return false;
        return call.result === null || call.result === undefined || call.result === '';
      },
    });
    this.all = { ...this.all, at: step.at };
    if (step.do === 'run') {
      const cell = this.cells.get(step.place);
      if (cell?.waits === true) this.all = { ...this.all, waits: [...this.all.waits, step.place] };
      this.step = undefined;
      this.tell();
      this.start(step.place);
      return;
    }
    this.step = step.do === 'wait' ? undefined : step;
    this.tell();
  }
}
