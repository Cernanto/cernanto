// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';

import { fail } from './output.js';
import { ServerClient } from './server-client.js';

// The API owns cleanup when the cancelled call is a compile.

/** The words that refuse a call id with nothing in it, else undefined:
 * commander requires the argument, and an empty string still passes. */
export function emptyCallIdWords(callId: string): string | undefined {
  return callId.trim() === '' ? 'a call id is needed: cernanto cancel <call-id>' : undefined;
}

export function registerCancel(program: Command): void {
  program
    .command('cancel')
    .argument('<call-id>')
    .description('ask the running call to stop at its next runtime operation')
    .action(async (callId: string) => {
      try {
        const refused = emptyCallIdWords(callId);
        if (refused !== undefined) throw new Error(refused);
        const client = new ServerClient();
        await client.cancel(callId);
        process.stdout.write(`cancelled ${callId}\n`);
      } catch (error) {
        fail(error);
      }
    });
}
