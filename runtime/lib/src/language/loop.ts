// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// THE BODY OF A LOOP AGENT. A loop agent's package holds no code of its
// own: at each call a coding assistant is handed the source's sentences
// and chooses its steps among what the source uses. The loop itself,
// the prompt, the port and the session, is a platform module linked
// into the agent. What is left to the runtime is this body, the same
// for every loop agent: it asks the module for the model's next move
// and makes each call through what the agent itself holds, its stub of
// an agent, its bind of an interface, its link of a module and its
// module of a granted server. So the caller of every call is the loop
// agent, and each call is journaled and traced as a task's is. The
// body reads the agent's own settings too, since a setting is answered
// at the place of whoever asks.

import { join } from 'node:path';

import { currentExecution, runWithExecution } from '../kernel/execution.js';
import { processFacts } from '../kernel/facts.js';
import { encodeJson } from '../kernel/json.js';
import { LOOP_SETTINGS, SEAM } from '../kernel/seam.js';
import type {
  LoopAnswer,
  LoopMove,
  LoopReply,
  LoopVersion,
  ReadsOf,
  SendsOf,
} from '../kernel/seam.js';
import { call, stub } from './core.js';
import { loopNarration } from './loop-narration.js';
import { CernantoError, errorKindOf, errorWords } from './errors.js';
import { reviveWire } from './shapes.js';
import type { WireShape } from './shapes.js';

/** The module that runs a loop, as the body asks it: each function
 * handed what the seam says it is sent, by name. */
export interface LoopModule {
  laid(version: SendsOf<typeof SEAM.loop.laid>): unknown;
  open(input: SendsOf<typeof SEAM.loop.open>): Promise<unknown>;
  next(answer: SendsOf<typeof SEAM.loop.next>): Promise<ReadsOf<typeof SEAM.loop.next>>;
  close(): Promise<unknown>;
}

/** A function of an agent, an interface or a module as its contract
 * declares it: its parameters' names in order, whether the last is a
 * rest parameter, and where the dates and the bytes lie in each. */
export interface LoopToolForm {
  parameters: readonly string[];
  rest?: boolean;
  shapes?: readonly (WireShape | null | undefined)[];
}

/** What the agent holds for one entry of its `Uses:` line: the stub of
 * an agent or the link of a module, with the form of each function; the
 * bind of an interface, the same; or the module of a granted server,
 * each tool by the name of the function that asks it. */
export type LoopHeld =
  | {
      kind: 'agent' | 'module';
      functions: Readonly<Record<string, unknown>>;
      tools: Readonly<Record<string, LoopToolForm>>;
    }
  | {
      kind: 'interface';
      bind: () => Promise<Readonly<Record<string, unknown>>>;
      tools: Readonly<Record<string, LoopToolForm>>;
    }
  | {
      kind: 'server';
      functions: Readonly<Record<string, unknown>>;
      tools: Readonly<Record<string, string>>;
    };

/** A function of the loop agent's own contract, as the body serves it:
 * its parameters, where the dates and the bytes lie in its answer,
 * whether its answer admits `null` at its top, and whether it is an
 * operation of a document the agent implements. */
export interface LoopFunctionForm {
  parameters: readonly string[];
  rest?: boolean;
  result?: WireShape | null;
  nullable?: boolean;
  operation?: boolean;
}

/** What the materialize hands the body for one loop agent. */
export interface LoopBodyInput {
  /** The module that runs a loop, as the agent links it. */
  module: LoopModule;
  /** What the version was laid from, the folder of the copy's turns
   * aside, which the body adds. */
  version: Omit<LoopVersion, 'folder'>;
  /** What the agent holds for each entry, by the entry's key. */
  held: Readonly<Record<string, LoopHeld>>;
  /** The functions of the agent's own contract. */
  functions: Readonly<Record<string, LoopFunctionForm>>;
}

/** The parts of a request a document's operation is handed on: what
 * the document names. The raw body the server adds beside a body that
 * is no JSON has no place in the function's input. */
const OPERATION_PARTS: readonly string[] = ['path', 'query', 'header', 'body'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function terminal(message: string): CernantoError {
  return new CernantoError({ kind: 'terminal', message });
}

/** The arguments of a call under their declared names, as the wire
 * carried them: one parameter rides a call as itself, several as one
 * record keyed by their names or as a list in their order, a rest
 * parameter's list under its name. A parameter that was left out is
 * absent. Nothing is revived: a date stays its text and bytes their
 * base64, which is what the module checks and what a model is handed.
 * @param form - The function as the contract declares it.
 * @param wire - The call's one value.
 * @returns The arguments, by name.
 * @example namedArguments({ parameters: ['orderId'] }, 'A-17'); // { orderId: 'A-17' }
 */
export function namedArguments(form: LoopFunctionForm, wire: unknown): Record<string, unknown> {
  const names = form.parameters;
  const named: Record<string, unknown> = {};
  const first = names[0];
  if (first === undefined) return named;
  if (names.length === 1 && form.rest !== true) {
    if (wire === undefined) return named;
    named[first] =
      form.operation === true && isRecord(wire)
        ? Object.fromEntries(
            OPERATION_PARTS.filter((part) => wire[part] !== undefined).map((part) => [
              part,
              wire[part],
            ]),
          )
        : wire;
    return named;
  }
  const last = names.length - 1;
  if (Array.isArray(wire)) {
    const values: unknown[] = wire;
    names.forEach((name, index) => {
      const value: unknown =
        form.rest === true && index === last ? values.slice(last) : values[index];
      if (value !== undefined) named[name] = value;
    });
    return named;
  }
  if (!isRecord(wire)) return named;
  for (const name of names) {
    if (wire[name] !== undefined) named[name] = wire[name];
  }
  return named;
}

/** A tool's arguments in the order its function declares them, each
 * with its dates and bytes turned back from the wire's text by the
 * parameter's own shape: whatever road the ask takes, a stub's wire, a
 * bind's implementor linked in process or a module's link, the
 * function is handed the values its contract declares. */
function positional(form: LoopToolForm, args: Readonly<Record<string, unknown>>): unknown[] {
  const values: unknown[] = [];
  const last = form.parameters.length - 1;
  form.parameters.forEach((name, index) => {
    const value = reviveWire(args[name], form.shapes?.[index] ?? undefined);
    if (form.rest === true && index === last) {
      if (Array.isArray(value)) values.push(...(value as unknown[]));
      return;
    }
    values.push(value);
  });
  return values;
}

/** A move that names what this version of the agent does not hold. The
 * module lists the tools of the version it was laid from, so such a
 * move is one the journal kept from another version, answered at a
 * replay: it ends the call, in words, and is no failure of a tool for
 * the model to read and go on from. */
function notHeld(entry: string, tool: string): CernantoError {
  return terminal(
    `the loop asked for ${tool} of ${entry}, which this version of the agent does not hold`,
  );
}

/** The one call a move asks for, found in what the agent holds for its
 * entry before anything is asked: an entry or a tool that is not there
 * ends the call. What it answers makes the call, and whatever that
 * throws is the tool's own failure. */
function toolOf(
  held: LoopHeld | undefined,
  entry: string,
  tool: string,
): (args: Readonly<Record<string, unknown>>) => Promise<unknown> {
  if (held === undefined) throw notHeld(entry, tool);
  if (held.kind === 'server') {
    const name = held.tools[tool];
    const fn = name === undefined ? undefined : held.functions[name];
    if (typeof fn !== 'function') throw notHeld(entry, tool);
    // A tool that throws as it is asked fails as one that rejects does.
    return (args) => Promise.resolve().then(() => (fn as (input: unknown) => unknown)(args));
  }
  const form = held.tools[tool];
  if (form === undefined) throw notHeld(entry, tool);
  if (held.kind === 'interface') {
    return async (args) => {
      // The implementor is the plane's to bind, at the ask: one that is
      // not bound, or that does not answer, is a failure the model is told.
      const functions = await held.bind();
      const fn = functions[tool];
      if (typeof fn !== 'function') throw new Error(`${entry} has no function ${tool}`);
      return (fn as (...values: unknown[]) => unknown).call(functions, ...positional(form, args));
    };
  }
  const functions = held.functions;
  const fn = functions[tool];
  if (typeof fn !== 'function') throw notHeld(entry, tool);
  return (args) =>
    Promise.resolve().then(() =>
      (fn as (...values: unknown[]) => unknown).call(functions, ...positional(form, args)),
    );
}

/** A tool's failure as the model is told it: its words, and its kind
 * and its status where it carries them. */
function failureOf(error: unknown): NonNullable<LoopAnswer['failed']> {
  const kind = errorKindOf(error);
  const status = (error as { status?: unknown } | null)?.status;
  return {
    message: errorWords(error),
    ...(kind === undefined ? {} : { kind }),
    ...(typeof status === 'number' ? { status } : {}),
  };
}

/** A tool's answer as the next move is handed it: the value as JSON
 * carries it, a date as its text and bytes as base64, and nothing for
 * a function that answered nothing. */
function answerOf(value: unknown): LoopAnswer {
  const text = value === undefined ? undefined : encodeJson(value);
  return text === undefined ? {} : { value: JSON.parse(text) as unknown };
}

/** The agent's own settings a turn runs on, read as the loop agent in
 * one ask: the configuration answers a caller at its own place, and
 * the module's place is the module's wherever it is linked. The ask is
 * a call of the body's, so it is journaled and a replay runs on the
 * settings the call began with. */
async function ownSettings(): Promise<Record<string, unknown>> {
  const settings = SEAM.config.settings;
  const answer = (await call(
    stub<SendsOf<typeof settings>, ReadsOf<typeof settings>>(settings.agentId, settings.function, {
      secret: settings.secret === true,
    }),
    [...LOOP_SETTINGS],
  )) as ReadsOf<typeof settings> | undefined;
  return isRecord(answer?.values) ? answer.values : {};
}

/** The reply as the function's answer, or thrown as its failure. An
 * answer of nothing is answered as the declaration says nothing:
 * `null` where the declared answer admits it at its top, and no value
 * otherwise, since a reply has one word for the two. */
function replied(form: LoopFunctionForm, reply: LoopReply): unknown {
  if (reply.outcome === 'failed') {
    const failed = reply.failed ?? { message: 'the loop failed and gave no words for it' };
    throw Object.assign(new Error(failed.message), {
      ...(failed.status === undefined ? {} : { status: failed.status }),
      ...(failed.kind === undefined ? {} : { kind: failed.kind }),
      ...(failed.body === undefined ? {} : { body: failed.body }),
    });
  }
  const value = reply.answer;
  if (value === undefined || value === null) return form.nullable === true ? null : undefined;
  return reviveWire(value, form.result ?? undefined);
}

/**
 * The functions a loop agent serves, each handed the call's one value
 * as the wire carried it. When the copy loads the body, the module is
 * handed what the version was laid from, once and outside every call.
 * A call then reads the agent's settings, has the module begin its
 * turn, and takes one move after another: a tool's call it makes
 * itself and answers to the next move, the reply it answers or throws,
 * and the turn's end it throws for good.
 * @param input - The module, what the version was laid from, what the
 *   agent holds for each entry, and its own functions.
 * @returns The served functions, by name.
 * @example export const { handle } = loopBody({ module, version, held, functions });
 */
export function loopBody(
  input: LoopBodyInput,
): Record<string, (wire: unknown) => Promise<unknown>> {
  const { module, held } = input;
  // The folder of this copy's turns: the copies of one version share
  // the version's folder, and the runtime alone knows a copy's number.
  const folder = join(process.cwd(), 'loop', 'turns', String(processFacts().copy ?? 0));
  // A version that cannot be laid fails its calls in words: a copy that
  // did not start would say them to nobody.
  let unlaid: string | undefined;
  try {
    module.laid({ ...input.version, folder });
  } catch (error) {
    unlaid = errorWords(error);
  }
  const turn = async (name: string, form: LoopFunctionForm, wire: unknown): Promise<unknown> => {
    // A turn runs in a call, where its moves are journaled: a function
    // asked outside one would begin a turn with no journal.
    const execution = currentExecution();
    if (execution === undefined) {
      throw terminal(
        `${name} is a loop agent's function and runs in a call: it was asked outside one`,
      );
    }
    if (unlaid !== undefined) {
      throw terminal(`this loop agent's version could not be laid: ${unlaid}`);
    }
    const args = namedArguments(form, wire);
    const settings = await ownSettings();
    await module.open({ functionName: name, args, settings });
    const narration = loopNarration(execution);
    const session = { ...execution, narration };
    let move: LoopMove;
    let answer: LoopAnswer | undefined;
    try {
      for (;;) {
        move = await runWithExecution(session, () => module.next(answer));
        if (move.reply !== undefined || move.end !== undefined) break;
        const asking = move.call;
        if (asking === undefined) {
          throw terminal('the loop answered a move that is no call, no reply and no end');
        }
        // Found first: a move that names what this version does not
        // hold ends the call, and only the tool's own failure is told.
        const ask = toolOf(held[asking.entry], asking.entry, asking.tool);
        try {
          answer = answerOf(await ask(asking.arguments));
        } catch (error) {
          // What ended this call's own attempt is no answer of a tool.
          if (currentExecution()?.owner?.signal.aborted === true) throw error;
          answer = { failed: failureOf(error) };
        }
      }
    } catch (error) {
      // The body ends here by a failure of its own: the turn is let go
      // where the attempt still stands, and a link refused because it
      // ended is the module's own word that the call is over.
      await module.close().catch(() => undefined);
      throw error;
    } finally {
      narration.stop();
    }
    await module.close();
    if (move.end !== undefined) throw terminal(move.end.message);
    if (move.reply === undefined) throw terminal('the loop ended with no reply');
    return replied(form, move.reply);
  };
  return Object.fromEntries(
    Object.entries(input.functions).map(([name, form]) => [
      name,
      (wire: unknown): Promise<unknown> => turn(name, form, wire),
    ]),
  );
}
