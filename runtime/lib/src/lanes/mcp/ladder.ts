// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { prepareMcpCommand } from './command.js';
import { attemptMcpCall } from './protocol.js';
import { mcpBearerOf, mcpOauthTokensOf, mcpResultOf } from './schema.js';
import type { LocalMcpLane, McpCallResult } from './schema.js';
import type { OutsideOutcome } from '../../language/outside.js';
import {
  discoverMcpAuthorization,
  registerOauthClient,
  registersClients,
  type OauthServer,
} from '../oauth.js';
import type { OAuthClientInformationMixed } from '@modelcontextprotocol/sdk/shared/auth.js';
import { recordedAttempts, type Acceptance } from '../attempts.js';
import { accountOf, type Account, type McpAuth } from '../auth.js';
import {
  authenticated,
  authorize,
  needsRefresh,
  refreshTokens,
  SignInDemanded,
} from '../credentials.js';
import { fetchOf, recordOf, type LaneOptions } from '../record.js';

export type { McpAuth } from '../auth.js';

/** The grant's constants a generated module carries. */
export interface McpLane {
  readOnlyTools?: Readonly<Record<string, true>>;
  /** The server url the tools are called on. */
  server: string;
  /** The module's name, the label its records carry. */
  module: string;
  /** The server url's host: the provider word, and the name of the
   * agent's account for the server when the caller names none. */
  host: string;
}

/** One tool call's attempts inside its one record, under the label a
 * tool call's record carries; a tool call sends nothing it makes
 * before its attempt. */
function toolAttempts(
  lane: McpLane | LocalMcpLane,
  tool: string,
  input: unknown,
  attempt: (signal: AbortSignal) => Promise<OutsideOutcome<McpCallResult>>,
  options: LaneOptions | undefined,
  acceptance?: Acceptance,
): Promise<OutsideOutcome<McpCallResult>> {
  return recordedAttempts(`mcp ${lane.module}/${tool}`, () => attempt, options, {
    acceptance,
    input,
    mode: lane.readOnlyTools?.[tool] === true ? 'read' : 'write',
  });
}

/** What a tool call's recorded outcome answers the calling code: the
 * result by the output ladder, or the failure thrown in its words. */
function answerOf(module: string, tool: string, outcome: OutsideOutcome<McpCallResult>): unknown {
  if ('ok' in outcome) {
    // A result the server flagged as an error is the tool's failure,
    // in the tool's own words: the caller's code does not go on as if
    // the tool had done its work.
    if (outcome.ok.isError) {
      const said = mcpResultOf(outcome.ok);
      const words =
        typeof said === 'string' ? said : said === undefined ? '' : JSON.stringify(said);
      throw Object.assign(
        new Error(`mcp ${module}.${tool} failed${words === '' ? '' : `: ${words.slice(0, 2000)}`}`),
        { kind: 'terminal' as const },
      );
    }
    return mcpResultOf(outcome.ok);
  }
  throw Object.assign(new Error(outcome.failed.message), { kind: outcome.failed.kind });
}

/** One tool call of a remote server under one bearer: the attempts in
 * one record, a sign-in demand lifted for the ladder to answer. */
async function attemptOn(
  lane: McpLane,
  tool: string,
  args: Record<string, unknown>,
  credential: string | undefined,
  options: LaneOptions | undefined,
  acceptance?: Acceptance,
  account?: string,
): Promise<unknown> {
  const binding = { module: lane.module, url: lane.server, tool };
  const tokens = credential ? mcpOauthTokensOf(credential) : undefined;
  const bearer = credential === undefined ? undefined : mcpBearerOf(credential, tokens);
  const outcome = await toolAttempts(
    lane,
    tool,
    [args, account],
    (signal) => {
      // Check the expiry inside the existing tool record. On replay the
      // saved decision wins, even if the token has since expired.
      if (tokens?.client && tokens.server && needsRefresh(tokens, options)) {
        return Promise.resolve({
          failed: { kind: 'terminal', message: 'The OAuth token needs refreshing', signIn: {} },
        });
      }
      return attemptMcpCall(binding, args, bearer, fetchOf(options, signal));
    },
    options,
    acceptance,
  );
  if ('failed' in outcome && outcome.failed.signIn !== undefined) {
    throw new SignInDemanded(outcome.failed.message, outcome.failed.signIn);
  }
  return answerOf(lane.module, tool, outcome);
}

/**
 * A tool call of a local server, the road every generated module of a
 * local server rides: the attempts in one record, each on the server
 * this process keeps for the command (started when there is none), the
 * command carrying the server's environment.
 */
export async function localMcpCallThrough(
  lane: LocalMcpLane | (Omit<LocalMcpLane, 'command'> & { command: string }),
  tool: string,
  args: object,
  options?: LaneOptions,
): Promise<unknown> {
  const input = structuredClone(args) as Record<string, unknown>;
  // Compiler-generated test modules supply the command as text. A
  // materialized agent already has the argument list and environment.
  const grant = {
    ...lane,
    command: typeof lane.command === 'string' ? prepareMcpCommand(lane.command) : lane.command,
  };
  const outcome = await toolAttempts(
    grant,
    tool,
    input,
    async (signal) => {
      const { attemptLocalMcpCall } = await import('./local.js');
      return attemptLocalMcpCall(grant, tool, input, options?.keeper, signal);
    },
    options,
  );
  return answerOf(lane.module, tool, outcome);
}

/** A stale oauth token, refreshed once with the client and the server
 * the sign-in kept beside it; undefined when the stored value holds
 * nothing to refresh with or the server refused the grant. The record
 * holds the server's refresh alone and keeps the fresh tokens; the auth agent
 * is told after it. */
async function refreshedBearer(
  auth: McpAuth,
  account: Account,
  options: LaneOptions | undefined,
  known: string,
): Promise<string | undefined> {
  const payload = mcpOauthTokensOf(known);
  if (!payload?.client || !payload.server) return undefined;
  const merged = await refreshTokens(
    account.provider,
    payload.server,
    payload.client,
    payload,
    options,
  );
  if (!merged) return undefined;
  await auth.store({
    ...account,
    kind: 'oauth-mcp',
    value: JSON.stringify(merged),
  });
  return merged.access_token;
}

/** The client this plane registers with the server, in a record of the
 * registration alone, else the one the operator registered by hand
 * when the server registers none, asked of the auth agent. */
async function clientFor(
  auth: McpAuth,
  account: Account,
  server: OauthServer,
  redirectUrl: string,
  options: LaneOptions | undefined,
): Promise<OAuthClientInformationMixed> {
  if (registersClients(server)) {
    return recordOf(options)(`oauth register ${account.provider}`, (signal) =>
      registerOauthClient(server, redirectUrl, fetchOf(options, signal)),
    );
  }
  const { fields } = await auth.login({
    ...account,
    instructions: `${account.provider} doesn't support automatic client registration.\n1. Sign in to ${account.provider} and open the developer or integration settings.\n2. Register an OAuth app. Set its redirect URL to ${redirectUrl}\n3. Enter the client ID and, if the provider issued one, the client secret.`,
    fields: [
      { name: 'clientId', label: 'Client ID' },
      { name: 'clientSecret', label: 'Client secret', secret: true },
    ],
    helpUrl: `https://${account.provider}/`,
  });
  const clientId = fields['clientId'];
  if (clientId === undefined || clientId === '') {
    throw new Error(`Sign in to ${account.provider} again. The saved account has no client ID.`);
  }
  const clientSecret = fields['clientSecret'];
  return {
    client_id: clientId,
    ...(clientSecret === undefined || clientSecret === '' ? {} : { client_secret: clientSecret }),
  };
}

// MCP learns the authorization server from the challenge. A server
// without discovery metadata uses a token supplied by the operator.
async function signedInBearer(
  url: string,
  auth: McpAuth,
  account: Account,
  demand: { resourceMetadataUrl?: string },
  refused: string | undefined,
  options: LaneOptions | undefined,
): Promise<string> {
  const record = recordOf(options);
  const found = await record(`oauth discover ${account.provider}`, (signal) =>
    discoverMcpAuthorization(url, demand.resourceMetadataUrl, fetchOf(options, signal)),
  );
  if (found.kind === 'none') {
    const { fields } = await auth.login({
      ...account,
      instructions: `${account.provider} requires a bearer token and doesn't publish an authorization server.\n1. Sign in to ${account.provider} and open the developer or integration settings.\n2. Create a token with the permissions this server needs.\n3. Paste the token below.`,
      fields: [{ name: 'token', label: 'Token', secret: true }],
      helpUrl: `https://${account.provider}/`,
      ...(refused === undefined ? {} : { refused }),
    });
    const pasted = fields['token'];
    if (pasted === undefined || pasted === '') {
      throw new Error(
        `Sign in to ${account.provider} again. The saved account has no usable token.`,
      );
    }
    await auth.store({ ...account, kind: 'api-key', value: pasted });
    return pasted;
  }
  const server = found.server;
  const { tokens, client } = await authorize(
    auth,
    account,
    server,
    (redirectUrl) => clientFor(auth, account, server, redirectUrl, options),
    options,
  );
  await auth.store({
    ...account,
    kind: 'oauth-mcp',
    value: JSON.stringify({ ...tokens, client, server }),
  });
  return tokens.access_token;
}

export async function mcpCallThrough(
  lane: McpLane,
  auth: McpAuth,
  tool: string,
  args: object,
  name?: string,
  options?: LaneOptions,
): Promise<unknown> {
  const input = structuredClone(args) as Record<string, unknown>;
  const account = accountOf(lane.host, name);
  return authenticated(
    'mcp',
    auth,
    account,
    {
      read: async (key) => {
        const { value } = await auth.read({ name: key });
        return value || undefined;
      },
      refresh: (value) => refreshedBearer(auth, account, options, value),
      signIn: (demand, refused) =>
        signedInBearer(lane.server, auth, account, demand, refused, options),
    },
    (value, acceptance) => attemptOn(lane, tool, input, value, options, acceptance, name),
  );
}
