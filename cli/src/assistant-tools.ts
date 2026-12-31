// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { SpawnSyncOptionsWithStringEncoding, SpawnSyncReturns } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';

import { execute, executeSync, ExecutionFailure, usualToolFolders } from './programs.js';

/** The coding assistants the plane's selection may name. */
export type SelectableAssistant =
  'claude-code' | 'codex' | 'antigravity' | 'grok-build' | 'opencode';

/** How a coding assistant with a tool of its own is credentialed: `plan` is the
 * machine's own login where it lies (the local plane); `api-key` and `bedrock`
 * are a plane's own keys, secret settings of the plane. */
export type AssistantMode = 'plan' | 'api-key' | 'bedrock';

/** A coding assistant available to the local plane. */
export type Assistant = SelectableAssistant;
/** The ones with a tool of their own on the machine. `opencode` ships inside
 * the plane and runs on a model API, which its settings name. */
export type CommandAssistant = Exclude<Assistant, 'opencode'>;

export const ASSISTANT_WORDS: Record<Assistant, string> = {
  'claude-code': 'claude',
  codex: 'codex',
  antigravity: 'agy',
  'grok-build': 'grok',
  opencode: 'opencode',
};
/** Each tool's name as its maker writes it, and where it is installed from. */
export const TOOLS: Record<CommandAssistant, { name: string; install: string; plan: string }> = {
  'claude-code': {
    name: 'Claude Code',
    install: 'https://code.claude.com/docs/en/setup',
    plan: 'a Claude plan',
  },
  codex: {
    name: 'Codex',
    install: 'https://developers.openai.com/codex/cli/',
    plan: 'a ChatGPT plan',
  },
  antigravity: {
    name: 'Antigravity',
    install: 'https://antigravity.google/docs/cli/tutorial/',
    plan: 'a Google AI plan',
  },
  'grok-build': {
    name: 'Grok Build',
    install: 'https://docs.grok.com/build/overview',
    plan: 'a Grok or Cursor plan',
  },
};
export const LOGIN_WORDS: Record<CommandAssistant, string> = {
  'claude-code': "this machine's Claude login",
  codex: "this machine's ChatGPT login",
  antigravity: "this machine's Google login (Antigravity)",
  'grok-build': "this machine's Grok login",
};
/** How each tool says whether this machine is signed in, and how it signs in. */
export const STATUS_WORDS: Record<CommandAssistant, readonly string[]> = {
  'claude-code': ['auth', 'status'],
  codex: ['login', 'status'],
  antigravity: ['login', '--status'],
  'grok-build': ['whoami', '--format', 'json'],
};
export const SIGN_IN_WORDS: Record<CommandAssistant, readonly string[]> = {
  'claude-code': ['auth', 'login'],
  codex: ['login'],
  antigravity: ['login'],
  'grok-build': ['login'],
};
/** Whether a tool's machine login carries the person's own setup of the
 * tool (their rules for it) into the plane's judgments and searches,
 * which run through the bound coding assistant too: such a binding is
 * made only on the person's yes. */
export function carriesOwnSetup(assistant: Assistant): boolean {
  return assistant === 'antigravity' || assistant === 'grok-build';
}

/** The coding assistant's own tool as this machine has it: the command by its word
 * on the machine's PATH (the usual tool folders added, since a launch
 * from a tool or a service may lack them), or the file of that word
 * under a folder handed in (a test's fakes). The login the plane
 * compiles on is the machine's own. */
export function assistantCommand(assistant: CommandAssistant, binDir?: string): string {
  return binDir === undefined
    ? ASSISTANT_WORDS[assistant]
    : join(binDir, ASSISTANT_WORDS[assistant]);
}

/** The machine's PATH with the folders a coding assistant tool usually lives in,
 * on the system's own delimiter. */
export function pathForAssistantTools(path: string | undefined): string {
  const parts = (path ?? '').split(delimiter).filter((part) => part !== '');
  const usual = usualToolFolders(process.env);
  for (const dir of usual) if (!parts.includes(dir) && existsSync(dir)) parts.push(dir);
  return parts.join(delimiter);
}

/** Runs the coding assistant's own tool with its fixed words, by its name on
 * every system (a `.cmd` shim included); the words are constants of
 * this file. */
export function runAssistantTool(
  assistant: CommandAssistant,
  words: readonly string[],
  binDir: string | undefined,
  options: SpawnSyncOptionsWithStringEncoding,
): SpawnSyncReturns<string> {
  return executeSync(assistantCommand(assistant, binDir), words, {
    ...options,
    env: toolEnvironment(),
  });
}

function toolEnvironment(): NodeJS.ProcessEnv {
  const pathName = Object.keys(process.env).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH';
  return { ...process.env, [pathName]: pathForAssistantTools(process.env[pathName]) };
}

/** A login check that could not tell, with the tool's own words: never
 * read as a missing login, so it starts no sign-in. */
export interface LoginUnknown {
  unknown: string;
}

/** What a login check answers: signed in, not signed in, or could not tell. */
export type LoginProbe = boolean | LoginUnknown;

/** The first line that says something, of a tool's own words. */
function firstWords(text: string): string {
  return (
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line !== '') ?? 'no words'
  );
}

/** Asks the machine's own coding assistant tool whether this machine is signed in
 * to the coding assistant: `claude auth status` answers JSON with `loggedIn`,
 * `codex login status` says "Logged in" (on stderr), `agy login --status`
 * exits 0, `grok whoami --format json` answers `isAuthenticated`. A missing
 * tool reads as not signed in. agy's and grok's checks ask the network, so
 * a failure of theirs that does not say the machine is signed out is
 * answered as could not tell, with its words, and starts no sign-in. The
 * login store itself is left to the tool. */
export function probeMachineLogin(assistant: CommandAssistant, binDir?: string): LoginProbe {
  const status = inspectLogin(assistant, binDir, false);
  return typeof status === 'string' ? false : status;
}

/** Startup distinguishes a missing executable from a signed-out tool and a
 * broken status command. Compile retains its existing login semantics. */
export type ToolStatus = LoginProbe | 'missing';

export function inspectLogin(
  assistant: CommandAssistant,
  binDir?: string,
  diagnostic = true,
): ToolStatus {
  const run = runAssistantTool(assistant, STATUS_WORDS[assistant], binDir, {
    encoding: 'utf8',
    timeout: diagnostic ? 10_000 : 30_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return loginStatus(assistant, run, diagnostic);
}

/** A login probe can wait on a provider. Keep the dev terminal responsive
 * while it runs, using the same status commands and interpretation. */
export async function inspectLoginAsync(
  assistant: CommandAssistant,
  binDir?: string,
): Promise<ToolStatus> {
  try {
    const output = await execute(assistantCommand(assistant, binDir), STATUS_WORDS[assistant], {
      env: toolEnvironment(),
      timeoutMs: 10_000,
      maxBuffer: 1024 * 1024,
    });
    return loginStatus(assistant, { ...output, status: 0 }, true);
  } catch (error) {
    if (error instanceof ExecutionFailure) {
      const { stdout, stderr, code } = error;
      return loginStatus(assistant, { stdout, stderr, status: code }, true);
    }
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 'missing';
    return { unknown: error instanceof Error ? error.message : String(error) };
  }
}

function loginStatus(
  assistant: CommandAssistant,
  run: Pick<SpawnSyncReturns<string>, 'error' | 'stdout' | 'stderr' | 'status'>,
  diagnostic: boolean,
): ToolStatus {
  const words = `${run.stdout}\n${run.stderr}`;
  const asksNetwork = assistant === 'antigravity' || assistant === 'grok-build';
  if (run.error !== undefined) {
    const missing = (run.error as NodeJS.ErrnoException).code === 'ENOENT';
    if (missing) return 'missing';
    return diagnostic || asksNetwork ? { unknown: run.error.message } : false;
  }
  if (run.status !== 0) {
    if (
      (!diagnostic && !asksNetwork) ||
      /not signed in|not logged in|no login|not authenticated/i.test(words) ||
      (diagnostic && /"(?:loggedIn|isAuthenticated)"\s*:\s*false/i.test(words))
    ) {
      return false;
    }
    return { unknown: firstWords(words) };
  }
  if (assistant === 'codex') {
    if (diagnostic && !/logged in/i.test(words)) return { unknown: firstWords(words) };
    return /logged in/i.test(words) && !/not logged in/i.test(words);
  }
  // agy answers its status in words, exit 0 signed in.
  if (assistant === 'antigravity') return true;
  try {
    const status = JSON.parse(run.stdout) as {
      loggedIn?: unknown;
      isAuthenticated?: unknown;
    };
    const signed = assistant === 'grok-build' ? status.isAuthenticated : status.loggedIn;
    if (diagnostic && typeof signed !== 'boolean') return { unknown: 'invalid login status' };
    return signed === true;
  } catch {
    return diagnostic || asksNetwork ? { unknown: firstWords(words) } : false;
  }
}
