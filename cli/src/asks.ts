// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { CernantoError } from '@cernanto/package-format';

import { accepted, gatewayClients, unwrap } from './gateway-client.js';
import { namespaceQuery, pasted } from './namespace.js';
import type { Plane } from './gateway-client.js';
import * as gateway from './gateway/sdk.gen.js';
import type { AgentAsk } from './gateway/types.gen.js';
import type { ConnectIo } from './terminal.js';

// The asks agents are parked on, and the one way they are answered: in
// whatever terminal is attached to the run (`deploy`, `call`, `trace
// -f`), or by `auth login` when none is. An ask is an agent's own,
// keyed by the agent and the account's name; the words the cli takes
// and prints are `<agent> <name>`. The agent authored the ask (the
// fields, the instructions, the url to open), so the screen is the same
// for every provider.

/** Format the agent ID and account name for `cernanto auth login`. */
export function askWords(ask: { agent: string; name: string }): string {
  return `${ask.agent} ${ask.name}`;
}

/** Recover the agent ID and optional account name for `auth login` from the deploy log. */
export function accountOfWords(words: string): { agent: string; name?: string } {
  const [agent = '', name] = words.trim().split(/\s+/);
  return name === undefined || name === '' ? { agent } : { agent, name };
}

/** The asks agents are parked on, oldest first; an agent keeps its
 * own alone. */
export async function pendingAsks(plane: Plane, agent?: string): Promise<AgentAsk[]> {
  return unwrap(
    await gateway.authList({
      client: gatewayClients(plane).client,
      query: { ...(agent === undefined ? {} : { agent }), ...namespaceQuery() },
    }),
    '/v1/auth/accounts',
  ).asks;
}

/** A request leaves the list when it is answered or withdrawn. */
export async function askIsDone(plane: Plane, ask: AgentAsk): Promise<boolean> {
  // An ask is of the namespace of the agent its account is for: it is
  // looked for there, and answered from there.
  const result = await gateway.authList({
    client: gatewayClients(plane).client,
    query: { agent: ask.agent, ...namespaceQuery(ask.namespace) },
  });
  if (!accepted(result) || result.data === undefined) return false;
  return !result.data.asks.some((candidate) => candidate.id === ask.id);
}

/** Answers a fields ask: the filled fields become the agent's account
 * and every call parked on it resumes. */
export async function answerAsk(
  plane: Plane,
  ask: AgentAsk,
  fields: Record<string, string>,
): Promise<void> {
  unwrap(
    await gateway.authLogin({
      client: gatewayClients(plane).client,
      path: { id: ask.id },
      body: { fields },
      query: namespaceQuery(ask.namespace),
    }),
    `/v1/auth/asks/${ask.id}`,
  );
}

/** A pairing payload prefixed `qr:` prints as its text under a note to
 * render it with a qr tool; any other content prints as it is. */
export function renderDisplayContent(content: string): string {
  if (content.startsWith('qr:')) {
    return `qr payload (render with any qr tool):\n${content.slice('qr:'.length)}`;
  }
  return content;
}

/** Identify the agent, account and provider before prompting. */
function askHeader(ask: AgentAsk): string {
  return `${ask.agent} needs access to "${ask.name}" (${ask.provider})`;
}

async function answerFieldsAsk(
  plane: Plane,
  io: ConnectIo,
  ask: AgentAsk,
  given: Record<string, string> | undefined,
): Promise<void> {
  io.write(`${askHeader(ask)}\n`);
  if (ask.refused !== undefined && ask.refused !== '') {
    io.write(`The provider rejected the previous credentials. ${ask.refused}\n`);
  }
  // The page first, then the steps: the steps say "the page above".
  if (ask.helpUrl !== undefined) {
    io.write(`help: ${ask.helpUrl}\n`);
  }
  if (ask.instructions !== undefined && ask.instructions !== '') {
    io.write(`${ask.instructions}\n`);
  }
  const filled: Record<string, string> = {};
  for (const field of ask.fields ?? []) {
    const value = given?.[field.name];
    if (value !== undefined) {
      filled[field.name] = value;
      continue;
    }
    if (given !== undefined) {
      throw new CernantoError({
        kind: 'terminal',
        message: `The file is missing "${field.name}" for ${askWords(ask)}. Expected fields: ${(ask.fields ?? []).map((one) => one.name).join(', ')}`,
      });
    }
    filled[field.name] = await askField(io, field.label, field.secret === true);
  }
  await answerAsk(plane, ask, filled);
  io.write(`Credentials sent. ${ask.agent} is resuming.\n`);
}

/**
 * Confirm an empty value once. A single accidental Enter would save an unusable login and clear
 * the request. Some providers allow blank fields, so accept the second Enter.
 */
async function askField(io: ConnectIo, label: string, secret: boolean): Promise<string> {
  const answer = await io.ask(label, secret);
  if (answer !== '') return answer;
  io.write(`${label} is empty. Enter a value or press Enter again to leave it blank.\n`);
  return io.ask(label, secret);
}

async function waitForAgentSide(
  plane: Plane,
  io: ConnectIo,
  ask: AgentAsk,
  waitingLine: string,
): Promise<void> {
  io.write(waitingLine);
  for (;;) {
    if (await askIsDone(plane, ask)) {
      io.write(' done\n');
      return;
    }
    await io.sleep(1000);
  }
}

/**
 * Handle one request by prompting for fields, opening a browser or showing pairing
 * instructions.
 */
export async function answerOnScreen(
  plane: Plane,
  io: ConnectIo,
  ask: AgentAsk,
  given?: Record<string, string>,
): Promise<void> {
  if (ask.kind === 'fields') {
    await answerFieldsAsk(plane, io, ask, given);
    return;
  }
  if (ask.kind === 'oauth') {
    if (ask.authorizationUrl !== undefined) io.open?.(ask.authorizationUrl);
    io.write(
      `${askHeader(ask)}. If the sign-in page didn't open in your browser, use this link.\n\n  ${ask.authorizationUrl ?? ''}\n\n`,
    );
    await waitForAgentSide(plane, io, ask, 'Waiting for you to approve access in the browser...');
    return;
  }
  io.write(`${askHeader(ask)}\n`);
  if (ask.instructions !== undefined) io.write(`${ask.instructions}\n`);
  io.write(`${renderDisplayContent(ask.message ?? '')}\n`);
  await waitForAgentSide(plane, io, ask, 'Waiting for pairing...');
}

/** What `auth login` names: nothing (the one waiting ask), an agent
 * (its one waiting ask, or the named account's). */
export interface LoginTarget {
  agent?: string;
  name?: string;
}

export interface LoginOptions {
  /** Stop after this many polls with no new requests following a completed login. */
  quietPolls?: number;
  /** How long to wait for the first request. */
  waitFirstMs?: number;
  /** Handle pending requests from all agents. */
  all?: boolean;
  /** Credential values by field name for noninteractive use. */
  given?: Record<string, string>;
}

/** Format pending requests for the account picker. */
export function waitingLines(asks: AgentAsk[]): string[] {
  const need = (ask: AgentAsk): string =>
    ask.kind === 'fields' ? 'credentials' : ask.kind === 'oauth' ? 'authorization' : 'a pairing';
  return asks.map((ask, index) => `  ${String(index + 1)}. ${askWords(ask)}  ${need(ask)}`);
}

/**
 * Answers the asks the target names, one after another, each on its
 * own screen. Nothing named: one waiting ask is answered, several are
 * listed and one picked on a terminal (or named on a pipe), unless
 * `all` walks them. Answers how many it handled.
 */
export async function loginCommand(
  plane: Plane,
  target: LoginTarget,
  io: ConnectIo,
  options: LoginOptions = {},
): Promise<number> {
  let handled = 0;
  let quiet = 0;
  let waitedMs = 0;
  let chosen: string | undefined;
  const quietLimit = options.quietPolls ?? 8;
  const waitFirstMs = options.waitFirstMs ?? 0;
  for (;;) {
    const waiting = (await pendingAsks(plane, target.agent)).filter(
      (ask) =>
        (target.name === undefined || ask.name === target.name) &&
        (chosen === undefined || ask.id === chosen || askWords(ask) === chosen),
    );
    let ask = waiting[0];
    if (ask === undefined) {
      if (handled === 0 && quiet === 0) {
        // A caller expecting an ask (a deploy that just parked an
        // agent) waits for the ask to land instead of racing it.
        if (waitedMs < waitFirstMs) {
          waitedMs += 500;
          await io.sleep(500);
          continue;
        }
        io.write('No pending login requests.\n');
        return 0;
      }
      quiet += 1;
      if (quiet >= quietLimit) return handled;
      await io.sleep(500);
      continue;
    }
    if (
      handled === 0 &&
      waiting.length > 1 &&
      target.agent === undefined &&
      options.all !== true &&
      chosen === undefined
    ) {
      io.write(
        `${String(waiting.length)} accounts are waiting:\n${waitingLines(waiting).join('\n')}\n`,
      );
      if (io.pick === undefined) {
        throw new CernantoError({
          kind: 'terminal',
          message: `Choose an account, for example ${pasted('auth login', askWords(waiting[0] as AgentAsk), waiting[0]?.agent)}`,
        });
      }
      const index = await io.pick('which one', waiting.length);
      const picked = waiting[index];
      if (picked === undefined) continue;
      ask = picked;
      chosen = askWords(ask);
    }
    quiet = 0;
    handled += 1;
    await answerOnScreen(plane, io, ask, options.given);
    if (chosen !== undefined) chosen = askWords(ask);
  }
}

/** A watch on the plane's waiting asks for a session that follows a
 * run: every ask the session accepts is answered in its terminal, one
 * after another; `stop` ends the watch, and `settled` resolves once
 * the answer in flight is done. After `stop` no answer begins: the
 * poll under way surfaces nothing when the plane answers it, and an
 * answer waiting its turn never takes the terminal. */
export function watchAsks(options: {
  plane: Plane;
  accepts: (ask: AgentAsk) => boolean;
  answer: (ask: AgentAsk) => Promise<void>;
  pollMs?: number;
}): { stop: () => void; settled: () => Promise<void> } {
  const seen = new Set<string>();
  let chain: Promise<void> = Promise.resolve();
  let busy = false;
  let stopped = false;
  // Read through a call: the watch may stop while a poll waits on the
  // plane or an answer waits its turn.
  const over = (): boolean => stopped;
  const poll = async (): Promise<void> => {
    if (busy || over()) return;
    busy = true;
    try {
      const waiting = await pendingAsks(options.plane);
      if (over()) return;
      for (const ask of waiting) {
        if (seen.has(ask.id) || !options.accepts(ask)) continue;
        seen.add(ask.id);
        chain = chain.then(() => (over() ? undefined : options.answer(ask))).catch(() => undefined);
      }
    } catch {
      // The plane hiccuped; the next poll tries again.
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(() => {
    void poll();
  }, options.pollMs ?? 2000);
  timer.unref();
  return {
    stop: () => {
      stopped = true;
      clearInterval(timer);
    },
    settled: () => chain,
  };
}
