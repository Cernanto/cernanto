// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// A MODEL API, AS A PERSON CHOOSES ONE: the providers offered by name,
// and the settings a choice is kept in. Two agents call a model API by
// themselves, the coding assistant `cernanto/assistant/opencode` and
// the decision model `cernanto/decision/model`, and both keep it in
// settings of the same names, so the cli's questions and the web UI's
// form write either one here. The lists are what a person is offered:
// each agent takes more providers than these, by the id its setting
// `model` begins with.

/** A provider a person can choose by its name. */
export interface ModelProvider {
  /** What the setting `model` says before its first slash. */
  id: string;
  /** The name a person reads. */
  name: string;
  /** One of its models, as an example. */
  model: string;
  /** Whether it asks for an API key. */
  key: 'required' | 'optional' | 'none';
  /** An example of the address to give, on a provider with none of its own. */
  address?: string;
}

/** The providers a person is offered, the first the one a form opens at. */
export type ModelProviders = readonly [ModelProvider, ...ModelProvider[]];

/** The agent that runs a coding assistant over a model API. */
export const MODEL_ASSISTANT = 'cernanto/assistant/opencode';

/** The agent that answers decisions by a decision model. */
export const DECISION_MODEL = 'cernanto/decision/model';

/** The providers offered for the coding assistant. */
export const ASSISTANT_PROVIDERS: ModelProviders = [
  { id: 'openai', name: 'OpenAI', model: 'gpt-6.2-sol', key: 'required' },
  { id: 'anthropic', name: 'Anthropic', model: 'claude-sonnet-5-6', key: 'required' },
  { id: 'google', name: 'Google', model: 'gemini-4-hydrogen', key: 'required' },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    model: 'anthropic/claude-sonnet-5.6',
    key: 'required',
  },
  {
    id: 'ollama',
    name: 'Ollama on this machine',
    model: 'inkling-2-mini-cernanto:256k',
    key: 'none',
  },
  {
    id: 'openai-compatible',
    name: 'Your own server (OpenAI format)',
    model: 'my-model',
    key: 'optional',
    address: 'http://localhost:8000/v1',
  },
  {
    id: 'anthropic-compatible',
    name: 'Your own server (Anthropic format)',
    model: 'my-model',
    key: 'optional',
    address: 'http://localhost:8000/v1',
  },
];

/** The providers offered for decisions. */
export const DECISION_PROVIDERS: ModelProviders = [
  { id: 'typesafe', name: 'TypeSafe (Jev)', model: 'jev-latest', key: 'required' },
  { id: 'openai', name: 'OpenAI', model: 'gpt-6-luna', key: 'required' },
  { id: 'google', name: 'Google', model: 'gemini-decision-2', key: 'required' },
  {
    id: 'cloudflare-workers-ai',
    name: 'Cloudflare Workers AI (Clef)',
    model: '@cf/cloudflare/clef-2',
    key: 'required',
    address: 'https://api.cloudflare.com/client/v4/accounts/<account id>/ai/v1',
  },
  { id: 'openrouter', name: 'OpenRouter', model: 'typesafe/jev-1.16', key: 'required' },
  { id: 'vercel', name: 'Vercel AI Gateway', model: 'typesafe-ai/jev', key: 'required' },
  {
    id: 'baseten',
    name: 'Baseten',
    model: 'decision-models/baseten-bison-latest',
    key: 'required',
  },
  { id: 'digitalocean', name: 'DigitalOcean', model: 'typesafe-jev-1.13.0', key: 'required' },
  { id: 'ollama', name: 'Ollama on this machine', model: 'nimble', key: 'none' },
  {
    id: 'openai-compatible',
    name: 'Your own server',
    model: 'my-model',
    key: 'optional',
    address: 'http://localhost:8000/v1',
  },
];

/** What a person chose: a provider, a model by the provider's own name
 * for it, and the key and the address where the provider takes them. */
export interface ModelChoice {
  provider: ModelProvider;
  model: string;
  key?: string;
  address?: string;
}

/**
 * The two parts of the setting `model`: the provider's id, and the
 * provider's own name for the model, which may hold slashes itself.
 *
 * @param model - The setting's value.
 * @returns The two parts, or undefined for a value that names no provider.
 * @example modelParts('openrouter/openai/gpt-oss') // => { provider: 'openrouter', name: 'openai/gpt-oss' }
 */
export function modelParts(model: string): { provider: string; name: string } | undefined {
  const slash = model.indexOf('/');
  if (slash <= 0 || slash === model.length - 1) return undefined;
  return { provider: model.slice(0, slash), name: model.slice(slash + 1) };
}

/** A field's text, or null for one that holds none. */
const given = (value: string | undefined): string | null => value?.trim() || null;

/** What a choice still lacks before it can be tried, or undefined when it is whole. */
export function modelLacks(choice: ModelChoice): 'model' | 'address' | 'key' | undefined {
  if (given(choice.model) === null) return 'model';
  const address = given(choice.address);
  if (
    address === null
      ? choice.provider.address !== undefined
      : !/^https?:\/\/[^\s<>]+$/i.test(address)
  )
    return 'address';
  if (choice.provider.key === 'required' && given(choice.key) === null) return 'key';
  return undefined;
}

/** The setting `model` of a choice: `<provider>/<model>`. */
export function modelSetting(choice: ModelChoice): string {
  return `${choice.provider.id}/${choice.model.trim()}`;
}

/** One agent's settings on a plane, by their names. Null is a setting
 * that is not set, and writing it removes one. */
export interface ModelSettingsPlane {
  read(name: string): Promise<unknown>;
  write(name: string, value: unknown): Promise<unknown>;
}

/**
 * Puts a chosen model into an agent's settings, tries it, and keeps it
 * only when it answered: a model that did not answer leaves the
 * settings as they were found. The model, its key and its address are
 * written together, and the effort and the context window, which were
 * chosen for one model, go when another takes its place. THE KEY IS
 * TAKEN AWAY FIRST AND GIVEN LAST, since a plane reads its settings at
 * every call, so a call made in between never sends a key to an
 * address it was not given for.
 *
 * @param settings - The agent's settings on the plane.
 * @param choice - What the person chose.
 * @param tried - Asks the model once, and fails when it does not answer.
 * @returns What `tried` answered.
 * @example await keepModel(settings, { provider, model: 'gpt-6.2-sol', key }, () => check(plane));
 */
export async function keepModel<T>(
  settings: ModelSettingsPlane,
  choice: ModelChoice,
  tried: () => Promise<T>,
): Promise<T> {
  const found: Record<string, unknown> = {};
  for (const name of ['api-key', 'base-url', 'model', 'effort', 'context-window'])
    found[name] = (await settings.read(name)) ?? null;
  const standing = { ...found };
  const put = async (name: string, value: unknown): Promise<void> => {
    if (standing[name] === value) return;
    await settings.write(name, value);
    standing[name] = value;
  };
  const write = async ({ 'api-key': key, ...rest }: Record<string, unknown>): Promise<void> => {
    if (Object.entries(rest).some(([name, value]) => standing[name] !== value))
      await put('api-key', null);
    for (const [name, value] of Object.entries(rest)) await put(name, value);
    await put('api-key', key);
  };
  const model = modelSetting(choice);
  const same = found['model'] === model;
  try {
    await write({
      'api-key': choice.provider.key === 'none' ? null : given(choice.key),
      'base-url': given(choice.address),
      model,
      effort: same ? found['effort'] : null,
      'context-window': same ? found['context-window'] : null,
    });
    return await tried();
  } catch (error) {
    await write(found);
    throw error;
  }
}

/**
 * Whether an assistant answered the plane's check of it
 * (`assistantCheck`), which asks for the one word OK.
 *
 * @param result - The check's answer.
 * @example answeredCheck({ text: 'OK.' }) // => true
 */
export function answeredCheck(result: unknown): boolean {
  const { text, truncated } = (result ?? {}) as { text?: unknown; truncated?: unknown };
  return truncated !== true && typeof text === 'string' && /^ok[.!]?$/i.test(text.trim());
}
