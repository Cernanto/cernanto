// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';

import type { Command } from 'commander';

import { CernantoError } from '@cernanto/package-format';

import { askWords, loginCommand } from './asks.js';
import { currentPlane, gatewayClients, unwrap } from './gateway-client.js';
import type { Plane } from './gateway-client.js';
import * as gateway from './gateway/sdk.gen.js';
import type { AgentAccount, AgentAsk } from './gateway/types.gen.js';
import { everyNamespace, namespaceHeader, namespaceQuery, pasted } from './namespace.js';
import { fail, interactive, outputOf, render } from './output.js';
import { pipeIo, terminalIo } from './terminal.js';

// Agents request logins to their providers. `cernanto auth list|login|logout` manages those
// accounts. The agent owns each account and can name it explicitly. The provider name is the
// default. The operator signs in to the plane separately with `cernanto login`.

/** Fetch saved accounts and pending login requests from the plane. */
export async function authListCommand(
  plane: Plane,
  agent?: string,
  of: { all?: boolean } = {},
): Promise<{ accounts: AgentAccount[]; asks: AgentAsk[] }> {
  return unwrap(
    await gateway.authList({
      client: gatewayClients(plane).client,
      query: {
        ...(agent === undefined ? {} : { agent }),
        ...(of.all === true ? { allNamespaces: 'true' as const } : namespaceQuery()),
      },
    }),
    '/v1/auth/accounts',
  );
}

/**
 * Show pending requests before signed-in accounts. Include the namespace in each row when
 * listing all namespaces.
 */
export function authRows(
  listing: { accounts: AgentAccount[]; asks: AgentAsk[] },
  all = false,
): string[][] {
  const need = (ask: AgentAsk): string =>
    ask.kind === 'fields' ? 'credentials' : ask.kind === 'oauth' ? 'authorization' : 'a pairing';
  const waiting = listing.asks.map((ask) => [
    ...(all ? [ask.namespace] : []),
    ask.agent,
    ask.name,
    ask.provider,
    `waiting for ${need(ask)} since ${ask.requestedAt}`,
  ]);
  const loggedIn = listing.accounts.map((account) => [
    ...(all ? [account.namespace] : []),
    account.agent,
    account.name,
    account.provider,
    `logged in${account.loggedInAt === undefined ? '' : ` ${account.loggedInAt}`}${account.loggedInBy === undefined ? '' : ` by ${account.loggedInBy}`}`,
  ]);
  return [...waiting, ...loggedIn];
}

/**
 * Remove the saved login. On failure, check whether the agent is still waiting for this account
 * and show the sign-in command if it is. Keep the original error if the account is still
 * present or the lookup fails.
 */
export async function authLogoutCommand(plane: Plane, agent: string, name: string): Promise<void> {
  try {
    unwrap(
      await gateway.authLogout({
        client: gatewayClients(plane).client,
        query: { agent, name, ...namespaceQuery() },
      }),
      '/v1/auth/accounts',
    );
  } catch (error) {
    const listing = await authListCommand(plane, agent).catch(() => undefined);
    const held = (account: { agent: string; name: string }): boolean =>
      account.agent === agent && account.name === name;
    if (listing === undefined || listing.accounts.some(held)) throw error;
    const nothing = `${agent} has no saved login for "${name}".`;
    throw new CernantoError({
      kind: 'terminal',
      message: listing.asks.some(held)
        ? `${nothing} The agent is waiting for you to sign in. Run ${pasted('auth login', `${agent} ${name}`, agent)}`
        : `${nothing} To list its accounts, run ${pasted('auth list', agent, agent)}`,
    });
  }
}

/** Read a JSON object of credential fields from a file or standard input (`-`). */
export function answersFromFile(path: string): Record<string, string> {
  const text = path === '-' ? readFileSync(0, 'utf8') : readFileSync(path, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new CernantoError({ kind: 'terminal', message: `${path} contains invalid JSON` });
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new CernantoError({
      kind: 'terminal',
      message: `${path} must contain one JSON object with a key for each credential field`,
    });
  }
  const answers: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value !== 'string') {
      throw new CernantoError({ kind: 'terminal', message: `${path}: "${key}" is not a string` });
    }
    answers[key] = value;
  }
  return answers;
}

export function registerAuth(program: Command): void {
  const auth = program
    .command('auth')
    .description('manage agent logins and see which accounts need attention');
  auth
    .command('list')
    .argument('[agent]', "show only this agent's accounts and pending requests")
    .option('-o, --output <format>', 'table or json')
    .option('--no-headers', 'omit the header row')
    .description('list signed-in accounts and pending login requests without showing credentials')
    .action(async (agent: string | undefined, options: { output?: string; headers?: boolean }) => {
      try {
        const all = everyNamespace();
        const listing = await authListCommand(currentPlane(), agent, { all });
        process.stdout.write(
          render(
            listing,
            {
              headers: [...(all ? ['NAMESPACE'] : []), 'AGENT', 'NAME', 'PROVIDER', 'STATE'],
              rows: authRows(listing, all),
            },
            outputOf(options),
          ),
        );
      } catch (error) {
        fail(error);
      }
    });
  auth
    .command('login')
    .argument('[agent]', 'the agent waiting for a login. Omit it to answer a pending request')
    .argument('[name]', 'the account to use when the agent has several pending requests')
    .option('--all', 'handle all pending login requests in order')
    .option(
      '--from <file>',
      'read credential fields from a JSON object keyed by field name. Use - for standard input',
    )
    .description('sign in to an account an agent requested, in this terminal or from a file')
    .action(
      async (
        agent: string | undefined,
        name: string | undefined,
        options: { all?: boolean; from?: string },
      ) => {
        try {
          const plane = currentPlane();
          const given = options.from === undefined ? undefined : answersFromFile(options.from);
          const handled = await loginCommand(
            plane,
            { ...(agent === undefined ? {} : { agent }), ...(name === undefined ? {} : { name }) },
            interactive() ? terminalIo() : pipeIo(),
            {
              ...(options.all === undefined ? {} : { all: options.all }),
              ...(given === undefined ? {} : { given }),
            },
          );
          if (handled > 0) {
            process.stdout.write(namespaceHeader());
            process.stdout.write(`${String(handled)} logged in\n`);
          }
        } catch (error) {
          fail(error);
        }
      },
    );
  auth
    .command('logout')
    .argument('<agent>', 'the agent that owns the account')
    .argument('<name>', "the account's name")
    .description(
      'remove the saved login from the plane. The next call that needs it will ask you to sign in again',
    )
    .action(async (agent: string, name: string) => {
      try {
        await authLogoutCommand(currentPlane(), agent, name);
        process.stdout.write(namespaceHeader());
        process.stdout.write(
          `Logged out ${askWords({ agent, name })} on the plane. Nothing was revoked at the provider.\n`,
        );
      } catch (error) {
        fail(error);
      }
    });
}
