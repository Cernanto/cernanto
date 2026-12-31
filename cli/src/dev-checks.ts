// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import {
  PLATFORM_NAMESPACE,
  answeredCheck,
  keepModel,
  modelSetting,
} from '@cernanto/package-format';
import type { ModelChoice, ModelSettingsPlane } from '@cernanto/package-format';

import { MODEL_COMMANDS, askAssistant, askModel, signInLocally } from './assistant-setup.js';
import type { SignedIn } from './assistant-setup.js';
import {
  ASSISTANT_WORDS,
  SIGN_IN_WORDS,
  STATUS_WORDS,
  TOOLS,
  carriesOwnSetup,
  inspectLoginAsync,
} from './assistant-tools.js';
import type { Assistant, CommandAssistant, ToolStatus } from './assistant-tools.js';
import type { DevProgress } from './dev-progress.js';
import { gatewayClients, unwrap } from './gateway-client.js';
import type { Plane } from './gateway-client.js';
import * as gateway from './gateway/sdk.gen.js';
import { executeSync } from './programs.js';
import { nodePlatform } from './release-node.js';
import { ServerClient } from './server-client.js';
import type { ConnectIo } from './terminal.js';
import { uiAddress } from './ui.js';

type Say = (line: string) => void;

const SETUP =
  'https://cernanto.com/docs/runtime-and-guarantees#coding-assistants-model-access-and-local-services';
const tools = Object.keys(TOOLS) as CommandAssistant[];

function isTool(name: string): name is CommandAssistant {
  return Object.hasOwn(TOOLS, name);
}

function isAssistant(name: string): name is Assistant {
  return Object.hasOwn(ASSISTANT_WORDS, name);
}

function loginCommand(name: CommandAssistant): string {
  return [ASSISTANT_WORDS[name], ...SIGN_IN_WORDS[name]].join(' ');
}

function retry(name: Assistant): string {
  return 'cernanto dev --assistant ' + ASSISTANT_WORDS[name];
}

function install(tool: CommandAssistant): string {
  const { name, install: page } = TOOLS[tool];
  // Terminals with hyperlink support get a clickable name. Logs and other
  // terminals still have the plain URL.
  const label = process.stderr.isTTY ? '\x1b]8;;' + page + '\x07' + name + '\x1b]8;;\x07' : name;
  return '  ' + label + ' '.repeat(14 - name.length) + page + '\n    ' + loginCommand(tool);
}

/** The way without a coding assistant, as a start with nobody to ask names it. */
const MODEL_API = [
  'Or use a model API, with no coding assistant CLI.',
  ...MODEL_COMMANDS.map((command) => '  ' + command),
];

/** What a start with nobody to ask says when nothing is connected. */
function missing(): Error {
  return new Error(
    [
      'No coding assistant is connected, and development needs one.',
      'Sign in to one of these tools, then run cernanto dev.',
      '',
      ...tools.map(install),
      '',
      ...MODEL_API,
      '',
      'Antigravity and Grok Build apply your personal rules to judgments and',
      'searches. To accept, run one of the following commands.',
      '  cernanto dev --assistant agy',
      '  cernanto dev --assistant grok',
      'Setup and API keys  ' + SETUP,
    ].join('\n'),
  );
}

/** Test the programs the compiler will need, before downloading a release. */
export function checkSystem(say: Say): void {
  const node = process.versions.node;
  if (Number.parseInt(node, 10) < 26) {
    throw new Error(
      'Found Node.js ' + node + '. Install Node.js 26 or later, then run cernanto dev.',
    );
  }
  say('✓ System requirements (Node.js ' + node + ')');
}

// Claude Code's Linux sandbox requires these tools.
function checkCodingTools(name: string): void {
  if (name === 'claude-code' && nodePlatform === 'linux') {
    const tools = [
      ['bwrap', '--version', 'bubblewrap'],
      ['socat', '-V', 'socat'],
    ] as const;
    const missing = tools
      .filter(
        ([file, arg]) =>
          executeSync(file, [arg], {
            encoding: 'utf8',
            stdio: 'ignore',
            timeout: 5000,
          }).status !== 0,
      )
      .map(([, , name]) => name);
    if (missing.length)
      throw new Error(
        'Install ' +
          missing.join(' and ') +
          ' with your Linux package manager, then run cernanto dev.',
      );
  }
}

/** Exercise the shipped notebooks agent. This runs real code without
 * deploying anything in the user's namespace or advancing their counter. */
export async function checkRuntime(plane: Plane, say?: Say, progress?: DevProgress): Promise<void> {
  const client = gatewayClients(plane).within(15_000);
  const help = 'Run cernanto dev down, then cernanto dev to restart the local runtime.';
  progress?.begin('ui');
  try {
    const options = { signal: AbortSignal.timeout(10_000), redirect: 'error' as const };
    const response = await fetch(uiAddress(plane), options);
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const html = await response.text();
    const script = /<script\b[^>]*\bsrc="(\/ui\/js\/[\w.-]+\.js)"/.exec(html)?.[1];
    if (!html.includes('id="root"') || !script) throw new Error('Missing UI application.');
    const asset = await fetch(new URL(script, plane.baseUrl), options);
    if (!asset.ok || !(await asset.text()).trim()) throw new Error('Missing UI script.');
  } catch (error) {
    throw new Error('The web UI did not load. ' + message(error) + '\n' + help);
  }
  say?.('✓ Web UI  ' + uiAddress(plane));
  progress?.begin('notebook');
  try {
    const notebook = unwrap(
      await gateway.notebook({ client, query: { origin: 'release', name: 'index' } }),
      '/v1/notebook',
    );
    if (!notebook.text.trim()) throw new Error('Empty Welcome notebook.');
  } catch (error) {
    throw new Error('The notebooks agent could not load Welcome. ' + message(error) + '\n' + help);
  }
  say?.('✓ Welcome notebook available');
  progress?.end();
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function problem(name: CommandAssistant, status: Exclude<ToolStatus, true>): string {
  const title = TOOLS[name].name;
  if (status === 'missing') {
    return title + ' is required. Install it and retry.\n' + install(name) + '\n    ' + retry(name);
  }
  if (status === false) {
    return (
      title + ' is installed but signed out. Run\n  ' + loginCommand(name) + '\n  ' + retry(name)
    );
  }
  const statusCommand = [ASSISTANT_WORDS[name], ...STATUS_WORDS[name]].join(' ');
  return (
    'Could not verify ' +
    title +
    '. Check the tool directly, then retry.\n  ' +
    statusCommand +
    '\n  ' +
    retry(name)
  );
}

/** Why a check failed. Never echo a provider's raw diagnostics. They can
 * contain account details, credential-bearing URLs, or the entire response from
 * an upstream service. The model API's own words are said as they are: a
 * setting or a model that is missing, and what Ollama on this machine answered.
 * A provider's answer is told from them by the provider, the model and the
 * address the agent names after it. */
function failureReason(name: string, mode: string, error: unknown): string {
  const [detail = '', asked] = message(error).split(' (provider ');
  if (name === 'opencode' && (asked === undefined || asked.startsWith('ollama,'))) return detail;
  if (/quota|rate.?limit|usage limit|too many requests|\b429\b/i.test(detail))
    return 'The provider reported a usage limit. Check available quota or wait for the limit to reset.';
  if (/billing|payment|credit|subscription|balance|\b402\b/i.test(detail))
    return 'Check your subscription, billing or available credits with the provider.';
  if (/timed? ?out|timeout|ENOTFOUND|ECONN|offline|network|fetch failed|unreachable/i.test(detail))
    return 'The request timed out or could not reach the provider. Check connectivity and retry.';
  if (
    /api.?key|unauthori|login|log in|logged in|sign.?in|expired|revoked|authenticat|\b401\b/i.test(
      detail,
    )
  ) {
    if (name === 'opencode') return 'The provider did not accept the API key.';
    return mode === 'plan' && isTool(name)
      ? 'The provider rejected the login. Sign in again with ' + loginCommand(name) + '.'
      : 'Check the credentials for cernanto/assistant/' + name + '. See ' + SETUP;
  }
  if (/model|forbidden|denied|\b403\b/i.test(detail)) {
    return name === 'opencode'
      ? 'Check the name of the model and your access to it.'
      : 'Check access to the configured model under cernanto/assistant/' + name + '.';
  }
  // A provider can refuse a key in any words. The agent knew it by the status.
  if (name === 'opencode')
    return asked?.includes('Set a valid api-key') === true
      ? 'The provider did not accept the API key.'
      : 'The provider refused the request. Check the model and the address.';
  return 'The assistant did not return the expected test answer. Check its settings in cernanto ui.';
}

/** Use the actual assistant linked into the compiler, with a fixed input
 * and no workspace data. A failed request never switches the default. */
async function checkModel(plane: Plane, name: string, model?: string): Promise<void> {
  const client = new ServerClient(plane, PLATFORM_NAMESPACE);
  // A local model can take a minute to load.
  const seconds = name === 'opencode' ? 120 : 60;
  const signal = AbortSignal.timeout(seconds * 1000);
  let accepted: string | undefined;
  try {
    const { result } = await client.assistantCheck(
      { assistant: name, ...(model ? { model } : {}) },
      {
        signal,
        onAccepted: (id) => {
          accepted = id;
        },
      },
    );
    if (!answeredCheck(result)) throw new Error('The reply was not the expected test answer.');
  } catch (error) {
    if (signal.aborted && accepted) {
      await gateway
        .cancel({ client: gatewayClients(plane).within(5000), path: { callId: accepted } })
        .catch(() => undefined);
    }
    throw signal.aborted
      ? new Error(`The request timed out, with no answer in ${String(seconds)} seconds.`)
      : error;
  }
}

export interface CheckOptions {
  progress?: DevProgress;
  assistant?: Assistant;
  /** A model a person chose for the model API: kept once it answered. */
  model?: ModelChoice;
  doctor?: boolean;
  /** The terminal of a person who can be asked. */
  io?: ConnectIo;
  probe?: (name: CommandAssistant) => ToolStatus | Promise<ToolStatus>;
  signIn?: (name: CommandAssistant) => Promise<SignedIn>;
}

/** A configured assistant always wins, then a login of this machine to a tool
 * that brings no rules of its person along. With neither, a person at the
 * terminal is asked. No secret, no server of the machine and no other user's
 * account is ever looked for. */
export async function checkAssistant(
  plane: Plane,
  say: Say,
  options: CheckOptions = {},
): Promise<string> {
  const { progress } = options;
  progress?.begin('assistant');
  const gatewayClient = gatewayClients(plane).within(15_000);
  const current = unwrap(
    await gateway.assistantView({ client: gatewayClient }),
    '/v1/assistant',
  ).assistant;
  let name = options.assistant ?? current?.assistant;
  let model = options.model;
  const probe = options.probe ?? inspectLoginAsync;
  // A tool found or chosen here was seen signed in a moment ago.
  const found = name === undefined;
  if (name === undefined) {
    const issues: string[] = [];
    for (const tool of tools) {
      const status = await probe(tool);
      if (status === 'missing') continue;
      if (status !== true) {
        issues.push(problem(tool, status));
        // A login that could not be checked is no answer to the question below.
        if (status !== false && options.io) {
          progress?.pause();
          options.io.write('\n' + problem(tool, status) + '\n');
          progress?.resume();
        }
        continue;
      }
      if (carriesOwnSetup(tool)) {
        issues.push(
          TOOLS[tool].name +
            ' applies your personal rules to judgments and searches. To accept, run\n  ' +
            retry(tool),
        );
        continue;
      }
      name = tool;
      break;
    }
    if (name === undefined) {
      if (options.doctor)
        throw new Error('No coding assistant selected. Connect and verify one with cernanto dev.');
      if (options.io === undefined)
        throw issues.length ? new Error([...issues, '', ...MODEL_API].join('\n')) : missing();
      const signIn = options.signIn ?? ((tool) => Promise.resolve(signInLocally(tool)));
      progress?.pause();
      ({ assistant: name, model } = await askAssistant(options.io, signIn));
      progress?.resume();
    }
  }
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(name))
    throw new Error('Invalid coding assistant name. Check Settings in cernanto ui.');
  const same = current?.assistant === name;
  const own = name === 'opencode';
  if (options.doctor && !same) {
    throw new Error(
      (isTool(name) ? TOOLS[name].name : name) +
        ' detected. Connect and verify it with cernanto dev.',
    );
  }
  const place = 'cernanto/assistant/' + name + '/';
  const settings: ModelSettingsPlane = {
    read: async (key) =>
      unwrap(
        await gateway.configGet({ client: gatewayClient, body: { key: place + key } }),
        '/v1/config/get',
      ).value,
    write: async (key, value) =>
      unwrap(
        await gateway.configSet({ client: gatewayClient, body: { key: place + key, value } }),
        '/v1/config/set',
      ),
  };
  const text = async (key: string): Promise<string | undefined> => {
    const value = await settings.read(key);
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  };
  const mode = own ? '' : ((same ? current.mode : await text('mode')) ?? 'plan');
  if (mode === 'plan' && !found && isTool(name)) {
    const status = await probe(name);
    if (status !== true) throw new Error(problem(name, status));
  }
  checkCodingTools(name);
  const configured = model === undefined ? await text('model') : modelSetting(model);
  let using = configured;
  if (own && using === undefined) {
    if (options.io === undefined) {
      throw new Error(
        'The model API needs a model. Set one, then run cernanto dev again.\n  ' +
          MODEL_COMMANDS.join('\n  '),
      );
    }
    progress?.pause();
    model = await askModel(options.io);
    progress?.resume();
    using = modelSetting(model);
  }
  const title = isTool(name) ? TOOLS[name].name : own ? 'Model API, ' + (using ?? '') : name;
  if (progress) {
    progress.end(title + (own ? '' : ' connected'));
  } else if (options.doctor) {
    const credential = mode === 'plan' ? 'machine login' : mode === 'api-key' ? 'API key' : mode;
    say('✓ Coding assistant  ' + title + (own ? '' : ' (' + credential + ')'));
  } else {
    say('✓ ' + title + (own ? '' : ' connected'));
  }
  const local = using?.startsWith('ollama/');
  if (progress) {
    if (!local) say('The model check uses a small amount of provider quota.');
    progress.begin('model');
  } else {
    say(
      local
        ? '\nChecking local model access...\n'
        : '\nChecking model access (uses a small amount of provider quota)...\n',
    );
  }
  // A server that is not there is asked again for a while, and a large local
  // model takes a while to load: a person sees what the wait is for.
  const tried = async (): Promise<void> => {
    if (progress) return checkModel(plane, name, using);
    const waiting = setInterval(() => {
      say(`Waiting for ${model?.address ?? using ?? title} to answer...`);
    }, 15000);
    try {
      await checkModel(plane, name, using);
    } finally {
      clearInterval(waiting);
    }
  };
  try {
    if (model === undefined) await tried();
    else await keepModel(settings, model, tried);
  } catch (error) {
    const next =
      model === undefined
        ? `Retry with ${isAssistant(name) ? retry(name) : 'cernanto dev'}\nTo switch, run ${retry(name === 'codex' ? 'claude-code' : 'codex')}`
        : 'Nothing was saved. Choose again with cernanto dev.';
    throw new Error(
      `${title} failed the model access check. ${failureReason(name, mode, error)}\n${next}`,
    );
  }
  if (!options.doctor && !same) {
    unwrap(
      await gateway.assistantSet({
        client: gatewayClient,
        body: { assistant: name, ...(own ? {} : { mode }) },
      }),
      '/v1/assistant',
    );
  }
  if (progress) progress.end();
  else say('✓ Model access verified');
  return title;
}
