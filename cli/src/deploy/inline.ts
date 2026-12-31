// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';
import { SOURCE_TYPES } from '@cernanto/package-format';

function collect(value: string, previous: string[] = []): string[] {
  return [...previous, value];
}

/** Both verbs accept the same source in place of a file. */
export function sourceOptions(command: Command): Command {
  return command
    .option(
      '--instructions <text>',
      'describe what one agent does. Give its ID on the command line. You do not need a .cern.md file',
    )
    .option('--title <text>', 'set the title at the top of the source')
    .option(
      '--type <kind>',
      'set the agent type. The default is task. Choose from ' + SOURCE_TYPES.join(', '),
    )
    .option(
      '--uses <entry>',
      'name an agent, package, tool or file this agent can use. Repeat --uses for each one',
      collect,
    )
    .option(
      '--implements <entry>',
      'name an interface or API the agent implements. Repeat --implements for each one',
      collect,
    )
    .option('--tests <text>', 'describe what the tests must cover')
    .option(
      '--test-uses <entry>',
      'name a dependency that only the tests use. Repeat --test-uses for each one',
      collect,
    )
    .option(
      '--mocks <agent>',
      'name an agent to mock in the tests. Repeat --mocks for each agent',
      collect,
    )
    .option('--copyright <text>', 'add a copyright notice')
    .option('--license <expression>', 'set the license for the source')
    .option(
      '--source <markdown>',
      'pass the full .cern.md text as one argument. Omit the other source fields',
    );
}
