// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';

import { currentPlane } from './gateway-client.js';
import { fail, outputOf, render } from './output.js';
import { ServerClient } from './server-client.js';

// `cernanto token create|list|revoke`: named operator tokens, the way
// `npm token` mints them: another laptop or a pipeline logs in with
// one, and it is revoked by name. `create` prints the plain login
// command to paste.

/** The login command a minted token prints: paste it on the other
 * laptop or keep it as the pipeline's secret. */
export function loginCommandFor(input: { url: string; token: string }): string {
  return ['cernanto login', input.url, '--token', input.token].join(' ');
}

/** The tokens table rows, in the operator's words. */
export function tokenRows(
  tokens: { name: string; createdAt: string; lastUsedAt?: string; revokedAt?: string }[],
): string[][] {
  return tokens.map((token) => [
    token.name,
    token.revokedAt === undefined ? 'live' : `revoked ${token.revokedAt}`,
    token.createdAt,
    token.lastUsedAt ?? 'never',
  ]);
}

export function registerToken(program: Command): void {
  const token = program
    .command('token')
    .description('manage operator tokens for signing in from another machine or a pipeline');
  token
    .command('create')
    .argument('<name>', 'the operator, laptop or pipeline this token belongs to')
    .description('create a token and print the login command once. Save it now')
    .action(async (name: string) => {
      try {
        const minted = await new ServerClient().tokenCreate(name);
        process.stdout.write(
          `operator token ${minted.name} created; paste on the other laptop (shown once):\n`,
        );
        process.stdout.write(
          `  ${loginCommandFor({ url: currentPlane().baseUrl, token: minted.token })}\n`,
        );
      } catch (error) {
        fail(error);
      }
    });
  token
    .command('list')
    .option('-o, --output <format>', 'table or json')
    .option('--no-headers', 'omit the header row')
    .description(
      'list operator tokens by name, status, creation date and last use. Token values stay hidden',
    )
    .action(async (options: { output?: string; headers?: boolean }) => {
      try {
        const listed = await new ServerClient().tokenList();
        process.stdout.write(
          render(
            listed.tokens,
            { headers: ['NAME', 'STATE', 'CREATED', 'LAST USED'], rows: tokenRows(listed.tokens) },
            outputOf(options),
          ),
        );
      } catch (error) {
        fail(error);
      }
    });
  token
    .command('revoke')
    .argument('<name>')
    .description(
      'revoke a token. The next request using it will fail and identify the token by name',
    )
    .action(async (name: string) => {
      try {
        const revoked = await new ServerClient().tokenRevoke(name);
        process.stdout.write(`operator token ${revoked.revoked} revoked at ${revoked.revokedAt}\n`);
      } catch (error) {
        fail(error);
      }
    });
}
