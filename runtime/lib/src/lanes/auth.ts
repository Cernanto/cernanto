// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Both generated clients use the same account and browser sign-in.
// The auth agent stores OpenAPI setup fields and scoped state separately.
// An MCP account holds one value, including any discovered server and client.

import type { ReadsOf, SEAM, SendsOf } from '../kernel/seam.js';

export interface Account {
  provider: string;
  name?: string;
}

export function accountOf(provider: string, name?: string): Account {
  return name === undefined ? { provider } : { provider, name };
}

/** One credential field the operator fills. */
interface AskedField {
  name: string;
  label: string;
  secret?: boolean;
}

export interface AccountAuth {
  login(
    args: Account & {
      instructions: string;
      fields: AskedField[];
      helpUrl?: string;
      scopes?: string[];
      refused?: string;
    },
  ): Promise<{ fields: Record<string, string>; scopes: string[] }>;
  accepted?(args: { name: string }): Promise<{ ok: boolean }>;
}

export interface BrowserAuth {
  pin(args: Account): Promise<{ state: string; redirectUrl: string }>;
  authorize(
    args: Account & {
      authUrl: string;
      state?: string;
      codeVerifier?: string;
      scopes?: string[];
    },
  ): Promise<{ code: string; codeVerifier?: string }>;
}

export interface McpAuth extends AccountAuth, BrowserAuth {
  read(args: { name: string }): Promise<{ value: string | null }>;
  store(args: Account & { kind: string; value: string }): Promise<{ ok: boolean }>;
}

export interface OpenApiAuth extends AccountAuth, Partial<BrowserAuth> {
  saveState?(args: {
    name: string;
    state: unknown;
    grantedScopes?: string[];
  }): Promise<{ ok: boolean }>;
  state?(args: {
    name: string;
    requiredScopes?: string[];
  }): Promise<{ state: unknown; stale: boolean }>;
}

type AuthAgent = typeof SEAM.auth;

/** One function of the auth agent by name: handed what the seam's entry
 * sends, answering what the runtime reads of it. */
type ByName<Entry> = (sends: SendsOf<Entry>) => Promise<ReadsOf<Entry>>;

/** The auth agent by name as an openapi module hands it in: the oauth2 four
 * for an oauth2 flow alone, the accepted word when the plane's auth agent
 * offers it. */
type AgentMembers<Keys extends keyof AuthAgent> = { [Key in Keys]: ByName<AuthAgent[Key]> };
type OpenApiAuthAgent = AgentMembers<'login'> &
  Partial<AgentMembers<'pin' | 'authorize' | 'saveState' | 'state' | 'accepted'>>;

/** The auth agent by name as an mcp module hands it in: the accepted word
 * when the plane's auth agent offers it. */
type McpAuthAgent = AgentMembers<'login' | 'pin' | 'authorize' | 'read' | 'store'> &
  Partial<AgentMembers<'accepted'>>;

/** A member a record carries only when it is given. */
function given<Key extends string, Value>(
  key: Key,
  value: Value | undefined,
): { [K in Key]?: Value } {
  return (value === undefined ? {} : { [key]: value }) as { [K in Key]?: Value };
}

function loginOf(login: ByName<AuthAgent['login']>): AccountAuth['login'] {
  return (asked) =>
    login({
      provider: asked.provider,
      instructions: asked.instructions,
      fields: asked.fields,
      helpUrl: asked.helpUrl ?? '',
      settings: {
        ...given('name', asked.name),
        ...given('scopes', asked.scopes),
        ...given('refused', asked.refused),
      },
    });
}

function pinOf(pin: ByName<AuthAgent['pin']>): BrowserAuth['pin'] {
  return (asked) => pin({ provider: asked.provider, ...given('name', asked.name) });
}

function authorizeOf(authorize: ByName<AuthAgent['authorize']>): BrowserAuth['authorize'] {
  return (asked) =>
    authorize({
      provider: asked.provider,
      authUrl: asked.authUrl,
      ...given('scopes', asked.scopes),
      ...given('name', asked.name),
      settings: {
        ...given('state', asked.state),
        ...given('codeVerifier', asked.codeVerifier),
      },
    });
}

function acceptedOf(accepted: ByName<AuthAgent['accepted']>): NonNullable<AccountAuth['accepted']> {
  return (asked) => accepted({ name: asked.name });
}

/** The auth agent's members an openapi ladder is handed, by name: a
 * member the module hands in none of is none of them.
 * @example const AUTH = openApiAuthAgentOf({ login: (a) => login(a.provider, a.instructions, a.fields, a.helpUrl, a.settings) });
 */
export function openApiAuthAgentOf(authAgent: OpenApiAuthAgent): OpenApiAuth {
  const { pin, authorize, saveState, state, accepted } = authAgent;
  return {
    login: loginOf(authAgent.login),
    ...(pin === undefined ? {} : { pin: pinOf(pin) }),
    ...(authorize === undefined ? {} : { authorize: authorizeOf(authorize) }),
    ...(saveState === undefined
      ? {}
      : {
          saveState: (asked: Parameters<NonNullable<OpenApiAuth['saveState']>>[0]) =>
            saveState({
              name: asked.name,
              state: asked.state,
              ...given('grantedScopes', asked.grantedScopes),
            }),
        }),
    ...(state === undefined
      ? {}
      : {
          state: (asked: Parameters<NonNullable<OpenApiAuth['state']>>[0]) =>
            state({ name: asked.name, ...given('requiredScopes', asked.requiredScopes) }),
        }),
    ...(accepted === undefined ? {} : { accepted: acceptedOf(accepted) }),
  };
}

/** The auth agent's members an mcp ladder is handed, by name.
 * @example const AUTH = mcpAuthAgentOf({ login, pin, authorize, read, store });
 */
export function mcpAuthAgentOf(authAgent: McpAuthAgent): McpAuth {
  const { read, store, accepted } = authAgent;
  return {
    login: loginOf(authAgent.login),
    pin: pinOf(authAgent.pin),
    authorize: authorizeOf(authAgent.authorize),
    read: (asked) => read({ name: asked.name }),
    store: (asked) =>
      store({
        provider: asked.provider,
        kind: asked.kind,
        value: asked.value,
        ...given('name', asked.name),
      }),
    ...(accepted === undefined ? {} : { accepted: acceptedOf(accepted) }),
  };
}
