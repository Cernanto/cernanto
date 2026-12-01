// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The auth agent as the ladders are handed it. A ladder speaks to the auth agent in
// its own records (`OpenApiAuth`, `McpAuth`); the auth agent's contract
// declares each function's parameters by name. A generated module hands
// in THE AUTH AGENT BY NAME, each function taking the one record keyed by the
// contract's parameter names as the seam says it, and the shaping here
// answers the members the ladder takes: the optional settings gathered
// into one record, the help url left empty where the ladder names none.
// The seam's entries type one side and the interfaces of the auth agent's members the
// other, so a change of either that the other does not follow is
// refused by the type-check.

import type { ReadsOf, SEAM, SendsOf } from '../kernel/seam.js';
import type { McpAuth } from './mcp/ladder.js';
import type { OpenApiAuth } from './openapi/ladder.js';

type AuthAgent = typeof SEAM.auth;

/** One function of the auth agent by name: handed what the seam's entry
 * sends, answering what the runtime reads of it. */
type ByName<Entry> = (sends: SendsOf<Entry>) => Promise<ReadsOf<Entry>>;

/** The auth agent by name as an openapi module hands it in: the oauth2 four
 * for an oauth2 flow alone, the accepted word when the plane's auth agent
 * offers it. */
export interface OpenApiAuthAgent {
  login: ByName<AuthAgent['login']>;
  pin?: ByName<AuthAgent['pin']>;
  authorize?: ByName<AuthAgent['authorize']>;
  saveState?: ByName<AuthAgent['saveState']>;
  state?: ByName<AuthAgent['state']>;
  accepted?: ByName<AuthAgent['accepted']>;
}

/** The auth agent by name as an mcp module hands it in: the accepted word
 * when the plane's auth agent offers it. */
export interface McpAuthAgent {
  login: ByName<AuthAgent['login']>;
  pin: ByName<AuthAgent['pin']>;
  authorize: ByName<AuthAgent['authorize']>;
  read: ByName<AuthAgent['read']>;
  store: ByName<AuthAgent['store']>;
  accepted?: ByName<AuthAgent['accepted']>;
}

/** A member a record carries only when it is given. */
function given<Key extends string, Value>(
  key: Key,
  value: Value | undefined,
): { [K in Key]?: Value } {
  return (value === undefined ? {} : { [key]: value }) as { [K in Key]?: Value };
}

function loginOf(login: ByName<AuthAgent['login']>): McpAuth['login'] {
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

function pinOf(pin: ByName<AuthAgent['pin']>): McpAuth['pin'] {
  return (asked) => pin({ provider: asked.provider, ...given('name', asked.name) });
}

function authorizeOf(authorize: ByName<AuthAgent['authorize']>): McpAuth['authorize'] {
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

function acceptedOf(accepted: ByName<AuthAgent['accepted']>): NonNullable<McpAuth['accepted']> {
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
