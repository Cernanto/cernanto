// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import type { OAuthClientInformationMixed } from '@modelcontextprotocol/sdk/shared/auth.js';
import { wallNowMs } from '../kernel/clock.js';
import { AcceptedAccounts, type Acceptance } from './attempts.js';
import type { Account, AccountAuth, BrowserAuth } from './auth.js';
import {
  oauthAuthorizationUrl,
  oauthExchange,
  oauthExpiresAt,
  oauthRefresh,
  type OauthServer,
} from './oauth.js';
import { fetchOf, recordOf, type LaneOptions } from './record.js';

// One provider's success says nothing about another protocol's credential,
// even when the caller gives both accounts the same name.
const accepted = { openapi: new AcceptedAccounts(), mcp: new AcceptedAccounts() };

export class SignInDemanded extends Error {
  readonly demand: { resourceMetadataUrl?: string };

  constructor(message: string, demand: { resourceMetadataUrl?: string } = {}) {
    super(message);
    this.name = 'SignInDemanded';
    this.demand = demand;
  }
}

interface Credentials {
  read(name: string): Promise<string | undefined>;
  refresh?(value: string): Promise<string | undefined>;
  signIn(demand: SignInDemanded['demand'], refused?: string): Promise<string>;
}

/** Only an explicit authentication challenge can send the operation again.
 * Re-read the account before prompting in case another call replaced it. */
export async function authenticated(
  protocol: 'openapi' | 'mcp',
  auth: AccountAuth,
  account: Account,
  credentials: Credentials,
  send: (value: string | undefined, acceptance?: Acceptance) => Promise<unknown>,
): Promise<unknown> {
  const accounts = accepted[protocol];
  const name = account.name ?? account.provider;
  const attempt = (value: string | undefined) =>
    send(value, value === undefined ? undefined : accounts.of(auth, name));
  let value = await credentials.read(name);
  for (;;) {
    try {
      return await attempt(value);
    } catch (error) {
      if (!(error instanceof SignInDemanded)) throw error;
      accounts.refused(name);
      const refused = value === undefined ? undefined : error.message;
      let next: string | undefined;
      if (value !== undefined) {
        next = await credentials.refresh?.(value);
        if (next === undefined) {
          const current = await credentials.read(name);
          if (current !== value) next = current;
        }
      }
      value = next ?? (await credentials.signIn(error.demand, refused));
      // MCP answers a server's challenge once. A secured HTTP request
      // can ask the operator to correct another explicitly refused value.
      if (protocol === 'mcp') return attempt(value);
    }
  }
}

type Client = OAuthClientInformationMixed;
export interface SavedTokens {
  access_token: string;
  refresh_token?: string | undefined;
  expiresAt?: number | undefined;
}

function now(options?: LaneOptions): number {
  return options?.now?.() ?? wallNowMs();
}

// Read the clock only inside a journal record. A replay must take the
// same path even if the access token has expired since the original call.
export function needsRefresh(tokens: SavedTokens, options?: LaneOptions): boolean {
  return (
    typeof tokens.refresh_token === 'string' &&
    typeof tokens.expiresAt === 'number' &&
    tokens.expiresAt - now(options) < 60_000
  );
}

/** The provider's I/O and the auth agent's calls each keep their own
 * journal entries. A replay never reopens the operator's browser. */
export async function authorize(
  auth: BrowserAuth,
  account: Account,
  server: OauthServer,
  clientFor: (redirectUrl: string) => Client | Promise<Client>,
  options?: LaneOptions,
  scopes?: string[],
) {
  const record = recordOf(options);
  const { provider } = account;
  const { redirectUrl, state } = await auth.pin(account);
  const client = await clientFor(redirectUrl);
  const scope = scopes?.join(' ') || server.scope;
  const started = await record(`oauth start ${provider}`, () =>
    oauthAuthorizationUrl(server, client, {
      redirectUrl,
      state,
      ...(scope === undefined ? {} : { scope }),
    }),
  );
  const answer = await auth.authorize({
    ...account,
    authUrl: started.authorizationUrl,
    state,
    codeVerifier: started.codeVerifier,
    ...(scopes === undefined ? {} : { scopes }),
  });
  const tokens = await record(`oauth exchange ${provider}`, async (signal) => {
    const at = now(options);
    const result = await oauthExchange(
      server,
      client,
      {
        code: answer.code,
        codeVerifier: answer.codeVerifier ?? started.codeVerifier,
        redirectUrl,
      },
      fetchOf(options, signal),
    );
    return { ...result, expiresAt: oauthExpiresAt(result, at) };
  });
  return { tokens, client };
}

/** A provider can rotate a refresh token or leave the old one in force. */
export async function refreshTokens(
  provider: string,
  server: OauthServer,
  client: Client,
  saved: SavedTokens,
  options?: LaneOptions,
) {
  const refreshToken = saved.refresh_token;
  if (typeof refreshToken !== 'string') return undefined;
  const refreshed = await recordOf(options)(`oauth refresh ${provider}`, async (signal) => {
    const at = now(options);
    const fresh = await oauthRefresh(server, client, refreshToken, fetchOf(options, signal));
    return fresh === undefined
      ? { refreshed: false as const }
      : { refreshed: true as const, fresh, expiresAt: oauthExpiresAt(fresh, at) };
  });
  if (!refreshed.refreshed) return undefined;
  return {
    ...saved,
    ...refreshed.fresh,
    refresh_token: refreshed.fresh.refresh_token ?? refreshToken,
    expiresAt: refreshed.expiresAt,
  };
}
