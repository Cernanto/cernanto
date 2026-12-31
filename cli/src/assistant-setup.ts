// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import {
  ASSISTANT_PROVIDERS,
  CernantoError,
  MODEL_ASSISTANT,
  modelLacks,
} from '@cernanto/package-format';
import type { ModelChoice } from '@cernanto/package-format';

import {
  ASSISTANT_WORDS,
  LOGIN_WORDS,
  SIGN_IN_WORDS,
  TOOLS,
  carriesOwnSetup,
  inspectLogin,
  probeMachineLogin,
  runAssistantTool,
} from './assistant-tools.js';
import type { Assistant, CommandAssistant } from './assistant-tools.js';
import type { ConnectIo } from './terminal.js';

// What a person is asked when the plane has no coding assistant and no
// login of this machine gives it one, at the first `cernanto dev` and
// before a compile: a coding assistant of their own, signed in with its
// own tool, or a model API, which needs no such tool. This file only
// asks. `checkAssistant` tries what was chosen and keeps it.

/** What a person chose to compile on. */
export interface AssistantPick {
  assistant: Assistant;
  /** The model, for a model API. */
  model?: ModelChoice;
}

/** How a sign-in ended, in words. */
export interface SignedIn {
  ok: boolean;
  detail: string;
}

/** A model API set by hand, for a run with nobody to ask. */
export const MODEL_COMMANDS: readonly string[] = [
  `cernanto config ${MODEL_ASSISTANT} model=openai/gpt-6.2-sol api-key=<key>`,
  'cernanto dev --assistant opencode',
];

const tools = Object.keys(TOOLS) as CommandAssistant[];

/** Asks for one of a list by its number. */
async function pickOne<T>(
  io: ConnectIo,
  label: string,
  choices: readonly T[],
  line: (choice: T) => string,
): Promise<T> {
  choices.forEach((choice, index) => {
    io.write(`  ${String(index + 1)}  ${line(choice)}\n`);
  });
  for (;;) {
    const answer = await io.ask(`${label} (1-${String(choices.length)})`, false);
    const chosen = choices[Number(answer) - 1];
    if (chosen !== undefined) return chosen;
    io.write(`a number from 1 to ${String(choices.length)}\n`);
  }
}

/**
 * Asks for a model API: the provider, the model, then the address and
 * the key where the provider takes them. A hosted provider offers one
 * of its models, taken by Enter.
 *
 * @param io - The terminal.
 * @returns The choice, whole and not yet tried.
 */
export async function askModel(io: ConnectIo): Promise<ModelChoice> {
  io.write('\nWhere does the model run? No coding assistant CLI is needed.\n');
  const provider = await pickOne(io, 'provider', ASSISTANT_PROVIDERS, (one) => one.name);
  const hosted = provider.key === 'required';
  const choice: ModelChoice = { provider, model: '' };
  for (let lacks = modelLacks(choice); lacks !== undefined; lacks = modelLacks(choice)) {
    if (lacks === 'model') {
      const label = hosted ? `model [${provider.model}]` : `model (such as ${provider.model})`;
      choice.model = (await io.ask(label, false)) || (hosted ? provider.model : '');
    } else if (lacks === 'address') {
      choice.address = await io.ask(`address (such as ${provider.address ?? ''})`, false);
    } else {
      choice.key = await io.ask('API key', true);
    }
  }
  if (provider.key === 'optional') choice.key = await io.ask('API key (Enter for none)', true);
  return choice;
}

/** The agreement before binding a login that carries the person's own
 * rules: asked at a terminal, and never made off one. Any other binding
 * needs none. */
export async function agreedToBind(
  io: ConnectIo | undefined,
  assistant: CommandAssistant,
): Promise<boolean> {
  if (!carriesOwnSetup(assistant)) return true;
  if (io === undefined) return false;
  io.write(
    `the plane's judgments and searches will run on ${LOGIN_WORDS[assistant]} too, with your own rules for ${ASSISTANT_WORDS[assistant]}\n`,
  );
  const answer = (await io.ask('bind it? [y/N]', false)).trim().toLowerCase();
  return answer === 'y' || answer === 'yes';
}

/** What is said when such a binding was not agreed to. */
export function notBoundWords(assistant: CommandAssistant): string {
  return `coding assistant: ${ASSISTANT_WORDS[assistant]} is not bound: its login carries your own rules into the plane's judgments; bind it at a terminal with: cernanto dev --assistant ${ASSISTANT_WORDS[assistant]}`;
}

/** Runs the coding assistant's own sign-in in the user's terminal with the
 * machine's own tool: it opens the browser and serves its own
 * callback, and the login lands in the machine's own store, so the
 * user is signed in for their own tool from then on. A machine that is
 * signed in already is not signed in again. */
export function signInLocally(assistant: CommandAssistant, binDir?: string): SignedIn {
  const signed = { ok: true, detail: `signed in to ${LOGIN_WORDS[assistant]}` };
  const before = inspectLogin(assistant, binDir, false);
  if (before === true) return signed;
  if (before === 'missing') {
    const { name, install } = TOOLS[assistant];
    return {
      ok: false,
      detail: `${name} is not installed on this machine. Install it using the instructions at ${install} and then run this command again.`,
    };
  }
  const run = runAssistantTool(assistant, SIGN_IN_WORDS[assistant], binDir, {
    encoding: 'utf8',
    stdio: 'inherit',
    timeout: 15 * 60_000,
  });
  if (run.error !== undefined) {
    return {
      ok: false,
      detail: `the ${ASSISTANT_WORDS[assistant]} sign-in could not start (${run.error.message})`,
    };
  }
  if (probeMachineLogin(assistant, binDir) !== true) {
    const exit = run.status === null || run.status === 0 ? '' : ` (exit ${String(run.status)})`;
    return {
      ok: false,
      detail: `the ${ASSISTANT_WORDS[assistant]} sign-in did not complete${exit}`,
    };
  }
  return signed;
}

/**
 * Asks what to compile on, and signs in where a coding assistant was
 * chosen.
 *
 * @param io - The terminal.
 * @param signIn - Signs in to one coding assistant, by its own tool.
 * @returns What was chosen. A sign-in that failed, or a binding the
 *   person did not agree to, throws in its own words.
 */
export async function askAssistant(
  io: ConnectIo,
  signIn: (assistant: CommandAssistant) => Promise<SignedIn>,
): Promise<AssistantPick> {
  io.write('\nNo coding assistant is connected yet. Choose one:\n');
  const names = tools.map((tool) => TOOLS[tool].name).join(', ');
  const way = await pickOne(
    io,
    'choose',
    [
      { api: false, line: `Sign in to a coding assistant (${names})` },
      {
        api: true,
        line: 'Use a model API (OpenAI, Anthropic, OpenRouter, Ollama or your own server)',
      },
    ],
    (one) => one.line,
  );
  if (way.api) return { assistant: 'opencode', model: await askModel(io) };
  io.write('\nWhich coding assistant?\n');
  const assistant = await pickOne(
    io,
    'coding assistant',
    tools,
    (tool) => `${TOOLS[tool].name} (${TOOLS[tool].plan})`,
  );
  const login = await signIn(assistant);
  if (!login.ok) throw new CernantoError({ kind: 'terminal', message: login.detail });
  io.write(`${login.detail}\n`);
  if (!(await agreedToBind(io, assistant)))
    throw new CernantoError({ kind: 'terminal', message: notBoundWords(assistant) });
  return { assistant };
}
