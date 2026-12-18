// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { PLATFORM_NAMESPACE } from '@cernanto/package-format';

import {
  ASSISTANT_WORDS,
  SIGN_IN_WORDS,
  STATUS_WORDS,
  carriesOwnSetup,
  inspectLogin,
} from './assistant-tools.js';
import type { Assistant, ToolStatus } from './assistant-tools.js';
import { gatewayClients, unwrap } from './gateway-client.js';
import type { Plane } from './gateway-client.js';
import * as gateway from './gateway/sdk.gen.js';
import { executeSync } from './programs.js';
import { nodePlatform } from './release-node.js';
import { ServerClient } from './server-client.js';
import { uiAddress } from './ui.js';

type Say = (line: string) => void;

const SETUP =
  'https://cernanto.com/docs/runtime-and-guarantees#coding-assistants-model-access-and-local-services';
const PROVIDERS: Record<Assistant, { name: string; install: string }> = {
  'claude-code': { name: 'Claude Code', install: 'https://code.claude.com/docs/en/setup' },
  codex: { name: 'Codex', install: 'https://developers.openai.com/codex/cli/' },
  antigravity: { name: 'Antigravity', install: 'https://antigravity.google/docs/cli/tutorial/' },
  'grok-build': { name: 'Grok Build', install: 'https://docs.grok.com/build/overview' },
  opencode: { name: 'OpenCode 2', install: 'https://opencode.ai/docs/' },
};
const providers = Object.keys(PROVIDERS) as Assistant[];

function isAssistant(name: string): name is Assistant {
  return Object.hasOwn(PROVIDERS, name);
}

function loginCommand(name: Exclude<Assistant, 'opencode'>): string {
  return [ASSISTANT_WORDS[name], ...SIGN_IN_WORDS[name]].join(' ');
}

function retry(name: Assistant): string {
  return 'cernanto dev --assistant ' + ASSISTANT_WORDS[name];
}

function install(name: Assistant): string {
  const provider = PROVIDERS[name];
  const steps =
    name === 'opencode'
      ? 'Run Ollama with a local, tool-capable model (no subscription required). https://ollama.com/'
      : loginCommand(name);
  // Terminals with hyperlink support get a clickable name. Logs and other
  // terminals still have the plain URL.
  const label = process.stderr.isTTY
    ? '\x1b]8;;' + provider.install + '\x07' + provider.name + '\x1b]8;;\x07'
    : provider.name;
  return '  ' + label + ' '.repeat(14 - provider.name.length) + provider.install + '\n    ' + steps;
}

function missing(): Error {
  return new Error(
    [
      'No supported coding assistant found.',
      'Development requires a working coding assistant. Set up one of these tools.',
      'Use a hosted account with model access or run OpenCode locally.',
      '',
      ...providers.map(install),
      '',
      'Then run cernanto dev. Antigravity and Grok Build apply your personal rules',
      'to judgments and searches. To accept, run one of the following commands.',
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
export async function checkRuntime(plane: Plane, say?: Say): Promise<void> {
  const client = gatewayClients(plane).within(15_000);
  const help = 'Run cernanto dev down, then cernanto dev to restart the local runtime.';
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
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const OLLAMA = 'http://127.0.0.1:11434';
const LOCAL_HELP =
  'Start Ollama and check ollama list. Choose an installed coding model with\n  cernanto config cernanto/assistant/opencode model=ollama/<tag>\n  cernanto dev --assistant opencode';
const DEFAULT_TAGS = ['qwen4:35b-a3b-dflash2-nvfp4', 'qwen4:35b-a3b'];

/** Match the provider's local-only policy and its preferred tags. Only
 * models that can make tool calls are suitable for a coding session. */
export async function localModel(
  configured: string | undefined,
  request: typeof fetch = fetch,
): Promise<string> {
  const signal = AbortSignal.timeout(8000);
  let tags: string[];
  if (configured) {
    tags = [configured.replace(/^ollama\//, '')];
  } else {
    try {
      const response = await request(OLLAMA + '/api/tags', { signal, redirect: 'error' });
      if (!response.ok) throw new Error('Ollama did not list its models.');
      const body = (await response.json()) as { models: { name: string }[] };
      const names = body.models
        .map((model) => model.name)
        .filter((tag) => typeof tag === 'string' && tag);
      tags = [...new Set([...DEFAULT_TAGS.filter((tag) => names.includes(tag)), ...names.sort()])];
    } catch {
      throw new Error('OpenCode 2 is installed but Ollama did not answer.\n' + LOCAL_HELP);
    }
  }
  for (const tag of tags) {
    if (/:cloud(?:$|[-/])|-cloud$/i.test(tag)) continue;
    try {
      const response = await request(OLLAMA + '/api/show', {
        method: 'POST',
        signal,
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: tag }),
      });
      if (!response.ok) continue;
      const info = (await response.json()) as {
        capabilities?: string[];
        remote_host?: unknown;
        remote_model?: unknown;
      };
      if (info.remote_host || info.remote_model || !Array.isArray(info.capabilities)) continue;
      if (info.capabilities.includes('completion') && info.capabilities.includes('tools'))
        return 'ollama/' + tag;
    } catch {
      throw new Error('Could not check the local Ollama model.\n' + LOCAL_HELP);
    }
  }
  throw new Error(
    (configured
      ? 'The configured Ollama model is unavailable or unsuitable.'
      : 'No local Ollama model with tool support was found.') +
      '\n' +
      LOCAL_HELP,
  );
}

function problem(name: Assistant, status: Exclude<ToolStatus, true>): string {
  const title = PROVIDERS[name].name;
  if (status === 'missing' || status === 'incompatible') {
    return title + ' is required. Install it and retry.\n' + install(name) + '\n    ' + retry(name);
  }
  if (status === false && name !== 'opencode') {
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

/** Never echo a provider's raw diagnostics. They can contain account details,
 * credential-bearing URLs, or the entire response from an upstream service. */
function modelFailure(name: string, mode: string, error: unknown): Error {
  const detail = message(error);
  const title = isAssistant(name) ? PROVIDERS[name].name : name;
  const again = isAssistant(name) ? retry(name) : 'cernanto dev';
  let reason: string;
  if (/quota|rate.?limit|usage limit|too many requests|\b429\b/i.test(detail)) {
    reason =
      'The provider reported a usage limit. Check available quota or wait for the limit to reset.';
  } else if (/billing|payment|credit|subscription|balance|\b402\b/i.test(detail)) {
    reason = 'Check your subscription, billing or available credits with the provider.';
  } else if (
    /timed? ?out|timeout|ENOTFOUND|ECONN|offline|network|fetch failed|unreachable/i.test(detail)
  ) {
    reason = 'The request timed out or could not reach the provider. Check connectivity and retry.';
  } else if (
    /api.?key|unauthori|login|log in|logged in|sign.?in|expired|revoked|authenticat|\b401\b/i.test(
      detail,
    )
  ) {
    reason =
      mode === 'plan' && isAssistant(name) && name !== 'opencode'
        ? 'The provider rejected the login. Sign in again with ' + loginCommand(name) + '.'
        : 'Check the credentials for cernanto/assistant/' + name + '. See ' + SETUP;
  } else if (/model|forbidden|denied|\b403\b/i.test(detail)) {
    reason = 'Check access to the configured model under cernanto/assistant/' + name + '.';
  } else {
    reason =
      'The assistant did not return the expected test answer. Check its settings in cernanto ui.';
  }
  return new Error(
    title +
      ' failed the model access check. ' +
      reason +
      '\nRetry with ' +
      again +
      '\nTo switch, run ' +
      retry(name === 'codex' ? 'claude-code' : 'codex'),
  );
}

/** Use the actual assistant linked into the compiler, with a fixed input
 * and no workspace data. A failed request never switches the default. */
async function checkModel(plane: Plane, name: string, mode: string, model?: string): Promise<void> {
  const client = new ServerClient(plane, PLATFORM_NAMESPACE);
  const signal = AbortSignal.timeout(name === 'opencode' ? 120_000 : 60_000);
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
    const reply = result as { text?: string; truncated?: boolean } | undefined;
    if (
      reply?.truncated ||
      typeof reply?.text !== 'string' ||
      !/^ok[.!]?$/i.test(reply.text.trim())
    ) {
      throw new Error('Unexpected test answer');
    }
  } catch (error) {
    if (signal.aborted && accepted) {
      await gateway
        .cancel({ client: gatewayClients(plane).within(5000), path: { callId: accepted } })
        .catch(() => undefined);
    }
    throw modelFailure(name, mode, signal.aborted ? signal.reason : error);
  }
}

export interface CheckOptions {
  assistant?: Assistant;
  doctor?: boolean;
  probe?: (name: Assistant) => ToolStatus;
  ollama?: typeof fetch;
}

/** A configured assistant always wins. Discovery only considers machine
 * logins and local inference, never a secret or another user's account. */
export async function checkAssistant(
  plane: Plane,
  say: Say,
  options: CheckOptions = {},
): Promise<string> {
  const gatewayClient = gatewayClients(plane).within(15_000);
  const current = unwrap(
    await gateway.assistantView({ client: gatewayClient }),
    '/v1/assistant',
  ).assistant;
  let name = options.assistant ?? current?.assistant;
  const probe = options.probe ?? inspectLogin;
  const automatic = name === undefined;
  if (automatic) {
    const issues: string[] = [];
    for (const choice of providers) {
      const status = probe(choice);
      if (status === 'missing') continue;
      if (status !== true) {
        issues.push(problem(choice, status));
        continue;
      }
      if (carriesOwnSetup(choice)) {
        issues.push(
          PROVIDERS[choice].name +
            ' applies your personal rules to judgments and searches. To accept, run\n  ' +
            retry(choice),
        );
        continue;
      }
      name = choice;
      break;
    }
    if (!name) {
      if (!issues.length) throw missing();
      throw new Error(issues.join('\n'));
    }
  }
  if (!name || !/^[a-z0-9][a-z0-9_-]*$/i.test(name))
    throw new Error('Invalid coding assistant name. Check Settings in cernanto ui.');
  const same = current?.assistant === name;
  const title = isAssistant(name) ? PROVIDERS[name].name : name;
  if (options.doctor && !same) {
    throw new Error(title + ' detected. Connect and verify it with cernanto dev.');
  }
  const get = async (key: string): Promise<string | undefined> => {
    const body = unwrap(
      await gateway.configGet({
        client: gatewayClient,
        body: { key: 'cernanto/assistant/' + name + '/' + key },
      }),
      '/v1/config/get',
    );
    return typeof body.value === 'string' ? body.value.trim() : undefined;
  };
  const mode = same ? current.mode : ((await get('mode')) ?? 'plan');
  if (mode === 'plan' && !automatic && isAssistant(name)) {
    const status = probe(name);
    if (status !== true) throw new Error(problem(name, status));
  }
  checkCodingTools(name);
  const local = name === 'opencode' && mode === 'plan';
  const configured = await get('model');
  const model = local ? await localModel(configured, options.ollama) : configured;
  // Bind the exact tag that passed, even if it is one of the defaults.
  // An installed higher-priority tag may have failed the capability check.
  const selectModel = local && !configured && model !== undefined;
  if (options.doctor && selectModel && !DEFAULT_TAGS.includes(model.slice('ollama/'.length))) {
    throw new Error('Run cernanto dev to select the installed model ' + model + '.');
  }
  if (options.doctor) {
    const credential = mode === 'plan' ? 'machine login' : mode === 'api-key' ? 'API key' : mode;
    say('✓ Coding assistant  ' + title + ' (' + (local && model ? model : credential) + ')');
  } else {
    say('✓ ' + title + ' connected');
  }
  say(
    local
      ? '\nChecking local model access...\n'
      : '\nChecking model access (uses a small amount of provider quota)...\n',
  );
  await checkModel(plane, name, mode, model);
  if (!options.doctor) {
    if (selectModel) {
      unwrap(
        await gateway.configSet({
          client: gatewayClient,
          body: { key: 'cernanto/assistant/opencode/model', value: model },
        }),
        '/v1/config/set',
      );
    }
    if (!same) {
      unwrap(
        await gateway.assistantSet({ client: gatewayClient, body: { assistant: name, mode } }),
        '/v1/assistant',
      );
    }
  }
  say('✓ Model access verified');
  return title;
}
