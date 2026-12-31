// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { attemptOpenApiRequest, openApiRequestOf, openApiAuthOf, bindingOf } from './http.js';
import type { OpenApiOperationBinding } from './schema.js';
import { accountOf, type Account, type OpenApiAuth } from '../auth.js';
import {
  authenticated,
  authorize,
  needsRefresh,
  refreshTokens,
  SignInDemanded,
  type SavedTokens,
} from '../credentials.js';
import { oauthServerOfFlow } from '../oauth.js';
import { recordedAttempts, type Acceptance } from '../attempts.js';
import { fetchOf, recordOf, type LaneOptions } from '../record.js';

export type { OpenApiAuth } from '../auth.js';

/** The secured module's constants: the module's name, the provider
 * word (the document's server host, the name of the agent's account
 * for the api when the caller names none), and the document's oauth2
 * flow when its scheme declares one. */
export interface OpenApiSecured {
  module: string;
  provider: string;
  /** The page an operator opens to get the credential: the document's
   * own documentation url when it names one, else the provider's site. */
  helpUrl?: string;
  /** The words the account is asked with, judged at the compile from the
   * agent's source and the document and pinned in the package:
   * the page to open, numbered steps, the scopes the agent's work
   * needs, and, when judged, the road the operator walks (`token`: a
   * credential the provider issues for direct use is pasted; `client`:
   * an OAuth client is registered and the lane runs the browser flow)
   * and the provider's name for what is pasted, the field's label.
   * Absent, the asks fall back to their generic steps and offer both
   * roads. */
  onboarding?: {
    helpUrl: string;
    instructions: string;
    scopes: string[];
    road?: 'token' | 'client';
    credential?: string;
  };
  oauth2?: { authorizationUrl: string; tokenUrl: string; scopes: string[] };
}

/** Choose the account setup page to show the operator. */
function helpUrlOf(secured: OpenApiSecured): string {
  return secured.onboarding?.helpUrl ?? secured.helpUrl ?? `https://${secured.provider}/`;
}

/**
 * Prefer the onboarding instructions saved at compile time. Use the generic steps if none were
 * saved.
 */
function stepsOf(secured: OpenApiSecured, generic: string): string {
  return secured.onboarding?.instructions ?? generic;
}

/**
 * Record one outcome across all attempts. Replay returns the saved outcome without contacting
 * the server. The record's abort signal cancels both the request and any retry delay. The
 * cancellation reason isn't recorded. Keep the HTTP `status` on failures so the caller can
 * distinguish a rejected credential from other errors.
 */
export async function callThroughOpenApi(
  binding: OpenApiOperationBinding,
  args: object,
  secret?: string,
  options?: LaneOptions,
): Promise<unknown> {
  return recordedOperation(binding, structuredClone(args), secret, options);
}

/** One operation's attempts inside its one record, which also keeps
 * whether the auth agent is owed the word; the word is told after it. The
 * request is made before each attempt and outside its watch: a binding
 * with no credential in hand says again as the operation, never as an
 * attempt of it. */
async function recordedOperation(
  grant: OpenApiOperationBinding,
  args: object,
  secret: string | undefined,
  options: LaneOptions | undefined,
  auth?: { acceptance: Acceptance | undefined; account: string | undefined; oauth: boolean },
): Promise<unknown> {
  const binding = bindingOf(grant);
  const outcome = await recordedAttempts<unknown>(
    `openapi ${binding.module}/${binding.operation}`,
    () => {
      const request = openApiRequestOf(binding, args, openApiAuthOf(binding, secret));
      return async (signal) => {
        const result = await attemptOpenApiRequest(request, fetchOf(options, signal));
        // The journal is JSON. Keep the byte marker outside the provider's
        // value so a JSON response can never be mistaken for a download.
        if ('ok' in result && result.ok === undefined) return { ok: null, empty: true };
        if ('ok' in result && result.ok instanceof Uint8Array) {
          return { ok: Buffer.from(result.ok).toString('base64'), binary: true };
        }
        return result;
      };
    },
    options,
    {
      acceptance: auth?.acceptance,
      input: [binding.method, args, auth?.account],
      mode: binding.prepared.mode,
    },
  );
  if ('ok' in outcome) {
    if ('empty' in outcome && outcome.empty === true) return undefined;
    if ('binary' in outcome && outcome.binary === true && typeof outcome.ok === 'string') {
      return new Uint8Array(Buffer.from(outcome.ok, 'base64'));
    }
    return outcome.ok;
  }
  const error = Object.assign(new Error(outcome.failed.message), {
    ...(outcome.failed.status === undefined ? {} : { status: outcome.failed.status }),
  });
  if (auth && wasRefused(error, auth.oauth)) throw new SignInDemanded(error.message);
  throw error;
}

/** A refused credential: the provider says the credential itself is bad
 * (401); for an oauth2 flow also a grant too narrow (403 naming
 * `insufficient_scope`). A permission denial, a connection failure or
 * a timeout is something else: re-entering a credential cannot fix
 * those. */
export function wasRefused(error: unknown, oauth2: boolean): boolean {
  const status = (error as { status?: unknown }).status;
  if (status === 401) return true;
  if (!oauth2 || status !== 403) return false;
  const words = error instanceof Error ? error.message : String(error);
  return /insufficient_scope/.test(words);
}

/** Describe where the API expects the credential, using its declared security scheme. */
function carrierOf(security: NonNullable<OpenApiOperationBinding['security']>): string {
  if (security.scheme === 'bearer') return 'a bearer token in the authorization header';
  if (security.scheme === 'apiKeyHeader') {
    return `an API key in the "${security.name ?? 'x-api-key'}" header`;
  }
  return `an API key in the "${security.name ?? 'key'}" query parameter`;
}

/**
 * Ask for a credential if the account is missing. If the provider rejects a saved credential,
 * include its explanation when prompting again.
 */
async function pastedCredential(
  secured: OpenApiSecured,
  auth: OpenApiAuth,
  security: NonNullable<OpenApiOperationBinding['security']>,
  account: Account,
  refused: string | undefined,
): Promise<string> {
  const described = security.description === undefined ? '' : `\n${security.description}`;
  const judged = secured.onboarding;
  const label = judged?.credential ?? (security.scheme === 'bearer' ? 'Token' : 'API key');
  const { fields } = await auth.login({
    ...account,
    instructions:
      judged === undefined
        ? `The "${secured.module}" API authenticates with ${carrierOf(security)}.${described}\n1. Sign in to ${secured.provider} and open the developer or integration settings.\n2. Create an API key, personal access token or private app token with the permissions this API needs.\n3. Paste it below. The plane stores it securely in this agent's "${secured.provider}" account and keeps it out of traces.`
        : judged.instructions,
    fields: [{ name: 'secret', label, secret: true }],
    helpUrl: helpUrlOf(secured),
    ...(secured.onboarding === undefined ? {} : { scopes: secured.onboarding.scopes }),
    ...(refused === undefined ? {} : { refused }),
  });
  const value = fields['secret'];
  if (value === undefined || value === '') {
    throw new Error(`The ${secured.provider} account has no usable credential. Sign in again.`);
  }
  return value;
}

type Oauth2 = NonNullable<OpenApiSecured['oauth2']>;

function isSavedTokens(value: unknown): value is SavedTokens {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { access_token?: unknown }).access_token === 'string'
  );
}

type OAuthAccount = OpenApiAuth &
  Required<Pick<OpenApiAuth, 'pin' | 'authorize' | 'state' | 'saveState'>>;

function requireOAuth(auth: OpenApiAuth): asserts auth is OAuthAccount {
  if (
    auth.pin === undefined ||
    auth.authorize === undefined ||
    auth.saveState === undefined ||
    auth.state === undefined
  ) {
    throw new Error(
      "OAuth 2.0 requires the auth agent's pin, authorize, saveState and state functions.",
    );
  }
}

type OauthClient = { client_id: string; client_secret?: string };

/**
 * A pasted token goes directly into the bearer header. A registered OAuth client uses the
 * browser flow and the plane's callback URL. Prompt again if the provider rejects a pasted
 * token. For a failed browser flow the caller handles reauthorization.
 */
async function oauthAsk(
  secured: OpenApiSecured,
  auth: OAuthAccount,
  flow: Oauth2,
  security: NonNullable<OpenApiOperationBinding['security']>,
  account: Account,
  refused: string | undefined,
  redirectUrl: string | undefined,
): Promise<{ token: string } | { client: OauthClient }> {
  const described = security.description === undefined ? '' : `\n${security.description}`;
  // The compiler may have selected a token or an OAuth client. Ask only for the relevant
  // fields. When both are offered, explain how to choose. Only the browser flow needs a pinned
  // callback URL and OAuth state.
  const judged = secured.onboarding;
  const road = judged?.road;
  const tokenLabel = judged?.credential ?? 'Token';
  let instructions: string;
  if (judged !== undefined && road === 'token') {
    instructions = judged.instructions;
  } else {
    instructions =
      judged !== undefined && road === 'client'
        ? `${judged.instructions}\nUse this plane's callback URL as the client redirect URL: ${redirectUrl}`
        : `The "${secured.module}" API authenticates with OAuth 2.0.${described}\n${stepsOf(secured, `1. Sign in to ${secured.provider} and open the developer or integration settings.\n2. If you have a personal or private app access token for this API, paste it in the token field.\n3. Otherwise register an OAuth app and enter its client ID and secret below.`)}\nUse either the token or the client fields, leaving the others blank. For an OAuth app, set the redirect URL to ${redirectUrl}`;
  }
  const askedFields =
    road === 'token'
      ? [{ name: 'secret', label: tokenLabel, secret: true }]
      : road === 'client'
        ? [
            { name: 'clientId', label: 'Client ID' },
            { name: 'clientSecret', label: 'Client secret', secret: true },
          ]
        : [
            { name: 'secret', label: 'Token (empty to sign in through the browser)', secret: true },
            { name: 'clientId', label: 'OAuth client ID (leave blank if using a token)' },
            {
              name: 'clientSecret',
              label: 'OAuth client secret (leave blank if using a token)',
              secret: true,
            },
          ];
  const ask = (again: string | undefined): ReturnType<OpenApiAuth['login']> =>
    auth.login({
      ...account,
      instructions,
      fields: askedFields,
      helpUrl: helpUrlOf(secured),
      scopes: secured.onboarding?.scopes ?? flow.scopes,
      ...(again === undefined ? {} : { refused: again }),
    });
  let { fields } = await ask(undefined);
  const pasted = road === 'client' ? undefined : fields['secret'];
  if (pasted !== undefined && pasted !== '') {
    if (refused === undefined) return { token: pasted };
    ({ fields } = await ask(refused));
    const fresh = fields['secret'];
    if (fresh === undefined || fresh === '') {
      throw new Error(
        `The ${secured.provider} account has no usable ${tokenLabel.toLowerCase()}. Sign in again.`,
      );
    }
    return { token: fresh };
  }
  if (road === 'token') {
    throw new Error(
      `The ${secured.provider} account has no usable ${tokenLabel.toLowerCase()}. Sign in again.`,
    );
  }
  const clientId = fields['clientId'];
  if (clientId === undefined || clientId === '') {
    throw new Error(
      `The ${secured.provider} account has neither a token nor a client ID. Sign in again.`,
    );
  }
  const clientSecret = fields['clientSecret'];
  return {
    client: {
      client_id: clientId,
      ...(clientSecret === undefined || clientSecret === '' ? {} : { client_secret: clientSecret }),
    },
  };
}

/** The bearer of an oauth2 account: a token the operator pasted, as
 * it is; else the saved tokens, refreshed when they near their expiry,
 * and a fresh authorization when there are none, they are stale for
 * the scopes, or the provider refused them. The auth agent is asked between
 * the records: what it answered stands in the journal, so a replay
 * walks the rungs the first run walked. The one choice the clock makes,
 * whether the tokens near their expiry, is made inside a record. */
async function oauthCredential(
  secured: OpenApiSecured,
  auth: OAuthAccount,
  flow: Oauth2,
  security: NonNullable<OpenApiOperationBinding['security']>,
  account: Account,
  refused: string | undefined,
  options: LaneOptions | undefined,
): Promise<string> {
  const record = recordOf(options);
  const provider = secured.provider;
  // The callback url the client ask names is pinned before the ask.
  const redirectUrl =
    secured.onboarding?.road === 'token' ? undefined : (await auth.pin(account)).redirectUrl;
  const asked = await oauthAsk(secured, auth, flow, security, account, refused, redirectUrl);
  if ('token' in asked) return asked.token;
  const client = asked.client;
  const name = account.name ?? provider;
  const saved = await auth.state({ name, requiredScopes: flow.scopes });
  const kept = isSavedTokens(saved.state) ? saved.state : undefined;
  const road = await record(
    `oauth road ${provider}`,
    (): Promise<{ step: 'authorize' | 'refresh' | 'kept' }> => {
      if (kept === undefined || saved.stale || refused !== undefined)
        return Promise.resolve({ step: 'authorize' });
      return Promise.resolve({ step: needsRefresh(kept, options) ? 'refresh' : 'kept' });
    },
  );
  if (kept && road.step === 'kept') return kept.access_token;
  const server = oauthServerOfFlow(flow);
  const refreshed =
    kept && road.step === 'refresh'
      ? await refreshTokens(provider, server, client, kept, options)
      : undefined;
  const tokens =
    refreshed ??
    (await authorize(auth, account, server, () => client, options, flow.scopes)).tokens;
  await auth.saveState({ name, state: tokens, grantedScopes: flow.scopes });
  return tokens.access_token;
}

export async function securedOpenApiCall(
  secured: OpenApiSecured,
  auth: OpenApiAuth,
  binding: OpenApiOperationBinding,
  args: object,
  account?: string,
  options?: LaneOptions,
): Promise<unknown> {
  const security = binding.security;
  if (security === undefined) return callThroughOpenApi(binding, args, undefined, options);
  const identity = accountOf(secured.provider, account);
  const input = structuredClone(args);
  const flow = secured.oauth2;
  const credentialOf = (refused?: string): Promise<string> => {
    if (!flow) return pastedCredential(secured, auth, security, identity, refused);
    requireOAuth(auth);
    return oauthCredential(secured, auth, flow, security, identity, refused, options);
  };
  return authenticated(
    'openapi',
    auth,
    identity,
    {
      read: () => credentialOf(),
      signIn: (_demand, refused) => credentialOf(refused),
    },
    (secret, acceptance) =>
      recordedOperation(binding, input, secret, options, {
        acceptance,
        account,
        oauth: flow !== undefined,
      }),
  );
}
