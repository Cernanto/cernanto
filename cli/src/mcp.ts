// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { Option } from 'commander';
import type { Command } from 'commander';
import {
  AGENT_PATH_PATTERN,
  agentAddresses,
  agentWrittenIn,
  MCP_CLIENTS,
  mcpSetup,
  namespaceAddresses,
} from '@cernanto/package-format';
import type { McpClient } from '@cernanto/package-format';

import { currentPlane } from './gateway-client.js';
import { commandNamespace, pasted } from './namespace.js';
import { fail } from './output.js';

/** Print setup without connecting to either the plane or the client.
 * A local install command selected by name can be copied as one line. */
export function mcpText(
  plane: string,
  namespace: string,
  agentId?: string,
  client?: McpClient,
): string {
  if (agentId !== undefined && !AGENT_PATH_PATTERN.test(agentId)) {
    throw new Error(
      `"${agentId}" is not an agent id. Give an id such as ops/greeter or omit it for the whole namespace.`,
    );
  }
  const address =
    agentId === undefined
      ? namespaceAddresses(plane, namespace).mcp
      : agentAddresses(plane, agentWrittenIn(namespace, agentId)).mcp;
  const setup = mcpSetup(address);
  if (setup.instructions === undefined) throw new Error(setup.access);

  const lines = [`${setup.scope} · Streamable HTTP`, setup.access, ''];
  if (client !== undefined) {
    const guide = setup.instructions(client);
    if (setup.local && guide.kind === 'command') return guide.text + '\n';
    lines.push(guide.before, '', guide.text, '', guide.verify);
  } else {
    lines.push(address, '');
    if (setup.local) {
      lines.push('Run one command in your terminal for the client you use.');
      for (const id of ['claude-code', 'codex', 'agy'] as const) {
        lines.push(`  ${setup.instructions(id).text}`);
      }
      lines.push('');
    }
    const words = [agentId, '--client chatgpt'].filter(Boolean).join(' ');
    lines.push(
      'Choose a client for setup steps, for example',
      '  ' + pasted('mcp', words, agentId),
      'Clients: ' + Object.keys(MCP_CLIENTS).join(', '),
    );
  }
  return [...lines, '', 'Try asking', setup.prompt, ''].join('\n');
}

/** Register the MCP setup guide for one agent or the selected namespace. */
export function registerMcp(program: Command): void {
  const clients = Object.keys(MCP_CLIENTS);
  program
    .command('mcp')
    .argument('[agent-id]', 'a deployed agent, or omit for the whole namespace')
    .description('print MCP setup instructions for your client without changing its settings')
    .addOption(new Option('--client <name>', 'show steps for one client').choices(clients))
    .action((agentId: string | undefined, options: { client?: McpClient }) => {
      try {
        process.stdout.write(
          mcpText(currentPlane().baseUrl, commandNamespace(), agentId, options.client),
        );
      } catch (error) {
        fail(error);
      }
    });
}
