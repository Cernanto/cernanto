// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';

import { resolveAgentSelector } from './deploy/landing.js';
import type { AgentCrashResult } from './gateway/types.gen.js';
import { namespaceHeader } from './namespace.js';
import { fail } from './output.js';
import { ServerClient } from './server-client.js';

/** Describes the new process observed by the controller after an abrupt exit. */
export function crashWords(result: AgentCrashResult): string {
  return `${result.agentId} crashed. A new process is ready on version ${String(result.version)} (copy ${String(result.copy)}, ${String(result.elapsedMs)} ms).\n`;
}

/** Registers the recovery exercise for one deployed agent. */
export function registerCrash(program: Command): void {
  program
    .command('crash')
    .argument('<agent-id>', 'a running agent with exactly one copy')
    .description('end a process without warning and wait for recovery on the same version')
    .addHelpText(
      'after',
      '\nA job loses its in-flight call. Check the agent before repeating a crash.',
    )
    .action(async (agentId: string) => {
      try {
        const result = await new ServerClient().agentCrash(resolveAgentSelector(agentId));
        process.stdout.write(namespaceHeader());
        process.stdout.write(crashWords(result));
      } catch (error) {
        fail(error);
      }
    });
}
