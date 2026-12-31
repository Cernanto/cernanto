// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The one served agent of a process and what every road of it shares:
// its own log, the bodies in flight, its
// inbox and the
// requests as the call server hands them over.

import { isDraining } from './admission.js';
import { noteIdleChange } from './idle-signal.js';
import { outsideExecution } from './execution.js';
import { ownInbox, storeClosed } from './connection.js';
import { recordedError } from './journal.js';
import { declaredAnswerOf } from '../language/declared-answer.js';
import type { Journal } from './journal.js';
import type { Outcome, RecordedError } from './log.js';
import { encodeJson } from './json.js';
import { callParentOf } from './envelope.js';
import type { HandedMessage } from './call-server.js';
import type { ExecutionModel } from '../models.js';
import type { WorkerRun } from './worker.js';
import type { CallEnvelope } from './envelope.js';
import type { ProgramUnit } from './program.js';

/** AN ANSWER IS ALWAYS WRITTEN. An outcome as a row can carry it: one
 * that holds what no row can (a function returned a value that cannot
 * be written, or failed with one) is the call's failure for good, told
 * in words, so that the call is answered and its caller stops waiting. */
export function writableOutcome(outcome: Outcome, what: string): Outcome {
  try {
    // THE ANSWER IS CAPTURED ONCE: what is written is the reading of
    // this one encoding, whatever the value its function returned
    // becomes while the write waits its turn.
    return JSON.parse(encodeJson(outcome)) as Outcome;
  } catch (error) {
    return {
      error: {
        kind: 'terminal',
        message: `the answer of ${what} cannot be written (${error instanceof Error ? error.message : String(error)})`,
      },
    };
  }
}

/** The recorded shape of a terminal failure, its kind spelled the way
 * every reader of an answer expects. */
export function failureRecord(error: unknown): RecordedError {
  // The body's own end is final as it is: what the road said of a call
  // the body made is no word about the call that ran the body. A
  // called function's own declared answer that the body hands on goes
  // on the wire as it always did, its kind with it: the next caller
  // reads what this one read.
  const { said, ...final } = recordedError(error);
  const recorded: RecordedError =
    said !== undefined && declaredAnswerOf(error) !== undefined ? { ...final, kind: said } : final;
  if (error instanceof Error && error.name === 'ZodError') {
    return { ...recorded, kind: 'contract-violation' };
  }
  // These kinds are transport instructions on the wire. Only the
  // kernel may issue them. Reissuing a completed application request
  // can repeat effects under a new request id.
  if (
    declaredAnswerOf(error) === undefined &&
    (recorded.kind === 'retryable' || recorded.kind === 'target-unavailable')
  )
    return { ...recorded, kind: 'terminal', said: recorded.kind };
  return recorded;
}

/** A request as an incoming post handed it to this process: the post's
 * message, answered once the process came to its word on it. */
export interface PostedCall {
  /** The post is acked: the request is taken here (its ack durable),
   * or was taken before, with its response when one stands. */
  confirm(response?: { outcome: unknown }): void;
  /** The post is refused in words: the request's outcome, which the
   * caller records. */
  refuse(error: RecordedError): void;
  /** The post is not acked: this process cannot take the request now,
   * and its caller posts it again after the pause. */
  giveBack(delayMs?: number): void;
}

/** The call a post handed to a lane; `decided` is told once the
 * process came to its word on the post, whichever. */
function postedCallOf(message: HandedMessage, decided: () => void): PostedCall {
  let settled = false;
  return {
    confirm: (response) => {
      if (settled) return;
      settled = true;
      message.taken(response);
      decided();
    },
    refuse: (error) => {
      if (settled) return;
      settled = true;
      message.refuse(error);
      decided();
    },
    giveBack: (delayMs) => {
      if (settled) return;
      settled = true;
      message.release(delayMs);
      decided();
    },
  };
}

/** Whether the process leaves: it drains, or its store is closed
 * for good. Nothing is asked of the store again from here. */
export function processLeaves(): boolean {
  return isDraining() || storeClosed();
}

/** The context field naming the call this one is a child of, when
 * there is one. */
export function callParentField(envelope: { caller?: CallEnvelope['caller'] }): {
  callParentId?: string;
} {
  const parent = callParentOf(envelope);
  return parent === undefined ? {} : { callParentId: parent };
}

/** The backoff before the next attempt of a retryably failed
 * call, capped like the store's own function backoff. */
export function backoffMs(attempt: number): number {
  return Math.min(500 * 2 ** Math.max(0, attempt - 1), 30_000);
}

/** One served agent: its logs, its lanes and its bodies in flight. */
export class ServedUnit {
  readonly agentId: string;
  readonly definition: ExecutionModel;
  /** The functions as the wire calls them: each hands unknown. */
  readonly functions: ExecutionModel['functions'];
  /** This process's own inbox: where the responses to its requests and
   * the words to it land, and the name of its log. */
  readonly inbox: string;
  /** The copy's own log, opened at boot. */
  journal: Journal | undefined;
  /** The bodies in this process's keeping, by request: each with its
   * log and what lets it go. */
  readonly bodies = new Map<string, { journal: Journal; end: () => void }>();
  readonly run: WorkerRun | undefined;
  /** The service's calls, taken while this process serves, let go at
   * its drain. */
  lane: CallLane | undefined;
  /** The requests taken whose body has not registered yet. */
  readonly starting = new Set<string>();
  /** The program of a service unit, when it has one. */
  program: ProgramUnit | undefined;

  constructor(agentId: string, definition: ExecutionModel) {
    this.agentId = agentId;
    this.definition = definition;
    this.functions = definition.functions;
    this.inbox = ownInbox();
    this.program = definition.program?.(this);
    this.run = definition.run?.();
  }

  /** Whether this process knows a request: its log knows it. A request
   * it knows is answered from the log even while starting. */
  holdsRequest(request: string): boolean {
    // A take on its way, or one the log did not confirm, holds the
    // request too: never declined, so its sender pins nowhere else.
    return this.starting.has(request) || this.journal?.knows(request) !== undefined;
  }

  /** A body leaves this process's keeping: answered, or let go. What
   * the copy holds may have changed with it (a worker's run that was
   * cut is held for as long as its body is), so whoever follows the
   * books is told. */
  letGo(request: string): void {
    const held = this.bodies.get(request);
    this.bodies.delete(request);
    held?.end();
    this.starting.delete(request);
    noteIdleChange();
  }

  /** Takes or leaves the service's calls: on while this process serves,
   * off at its drain. */
  setServing(on: boolean): void {
    if (on) this.lane?.start();
    else this.lane?.stop();
  }
}

type HandleCall = (message: PostedCall, handed: HandedMessage) => Promise<void> | void;
type Handing = 'handed' | 'stopped' | 'starting' | 'left';

/** One inbox. Recovery installs the owners of previously accepted work
 * before fresh calls enter. A duplicate can use the log immediately. */
export class CallLane {
  private state: 'starting' | 'open' | 'stopped' = 'starting';
  private readonly registering = new Set<() => void>();
  private readonly handing = new Set<string>();
  readonly inbox: string;
  private readonly holds: (id: string) => boolean;
  private readonly handle: HandleCall;
  constructor(inbox: string, holds: (id: string) => boolean, handle: HandleCall) {
    this.inbox = inbox;
    this.holds = holds;
    this.handle = handle;
  }

  start(): void {
    this.state = 'open';
    for (const wake of this.registering) wake();
  }

  stop(): void {
    this.state = 'stopped';
    for (const wake of this.registering) wake();
  }

  private known(id: string): boolean {
    return this.holds(id) || this.handing.has(id);
  }

  /** Wait once, within the caller's HTTP timeout. A disconnected post
   * leaves no pending take. A startup delay never requests a new copy. */
  async hand(message: HandedMessage, signal: AbortSignal): Promise<Handing> {
    if (this.state === 'starting' && !this.known(message.id) && !signal.aborted) {
      await new Promise<void>((resolve) => {
        const finish = (): void => {
          clearTimeout(timer);
          this.registering.delete(finish);
          signal.removeEventListener('abort', finish);
          resolve();
        };
        const timer = setTimeout(finish, 2000);
        this.registering.add(finish);
        signal.addEventListener('abort', finish, { once: true });
      });
    }
    if (signal.aborted) return 'left';
    return this.handDirect(message);
  }

  handDirect(message: HandedMessage): Handing {
    if (!this.known(message.id)) {
      if (this.state === 'stopped' || isDraining()) {
        message.release(1000);
        return 'stopped';
      }
      if (this.state === 'starting') {
        message.release(100);
        return 'starting';
      }
    }
    // Only one post can be checking a pin or waiting for a journal
    // write. Otherwise a faster duplicate could finish and be forgotten
    // before the first check returns. A retry stays with this copy.
    if (this.handing.has(message.id)) {
      message.release(500);
      return 'handed';
    }
    this.handing.add(message.id);
    let holding = true;
    const letGo = (): void => {
      if (!holding) return;
      holding = false;
      this.handing.delete(message.id);
    };
    const stored = postedCallOf(message, letGo);
    outsideExecution(() => {
      void Promise.resolve(this.handle(stored, message))
        .catch(() => undefined)
        .finally(letGo);
    });
    return 'handed';
  }
}
