// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';

import { resolveAgentSelector } from './deploy/landing.js';
import { namespaceHeader, pasted } from './namespace.js';
import { fail } from './output.js';
import { ServerClient } from './server-client.js';

/** What `delete` answers words beyond the one id: a first word `agent`
 * before an id is answered with the command as it reads. */
export function oneAgentWords(given: string[]): string {
  const [first, second] = given;
  return first === 'agent' && second !== undefined
    ? `delete takes the agent's id alone: ${pasted('delete', second, second)}`
    : `delete takes one agent id, and ${String(given.length)} words were given: ${pasted('delete', '<agent-id>')}`;
}

// What the operator does to an agent: `delete` removes it from the plane,
// consumers blocking it unless forced. A worker runs again by its
// deploy.

export function registerAgent(program: Command): void {
  program
    .command('delete')
    .argument('<agent-id>', 'the agent to delete')
    .option('--force', 'delete the agent even if other deployed agents depend on it')
    .description(
      'delete an agent from the plane. Use --force if other deployed agents depend on it',
    )
    .allowExcessArguments()
    .action(async (agentId: string, options: { force?: boolean }, command: Command) => {
      try {
        const given = command.args;
        if (given.length > 1) throw new Error(oneAgentWords(given));
        agentId = resolveAgentSelector(agentId);
        const outcome = await new ServerClient().agentDelete(agentId, options.force === true);
        process.stdout.write(namespaceHeader());
        process.stdout.write(`removed ${outcome.removed}\n`);
        if (outcome.consumers.length > 0) {
          process.stdout.write(
            `deployed agents still depend on it: ${outcome.consumers.join(', ')}\n`,
          );
        }
      } catch (error) {
        fail(error);
      }
    });
}
