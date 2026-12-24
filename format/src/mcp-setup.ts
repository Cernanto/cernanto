// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { AGENT_PATH_PATTERN, NAMESPACE_PATTERN } from './naming.js';

/** The client names accepted by the cli and shown in the web UI. */
export const MCP_CLIENTS = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  chatgpt: 'ChatGPT Desktop',
  'claude-desktop': 'Claude Desktop',
  agy: 'Antigravity (agy)',
  cursor: 'Cursor',
  vscode: 'VS Code',
  other: 'Other MCP client',
} as const;

/** A client the setup guide has instructions for. */
export type McpClient = keyof typeof MCP_CLIENTS;

/** A copyable value and the steps either side of it. */
export interface McpInstructions {
  before: string;
  kind: 'command' | 'configuration' | 'URL';
  text: string;
  verify: string;
}

/** One MCP address, with its scope, access requirements and a read-only check. */
export interface McpSetup {
  name: string;
  scope: string;
  local: boolean;
  access: string;
  prompt: string;
  /** Omitted when the address would send an operator token over plain HTTP. */
  instructions?: (client: McpClient) => McpInstructions;
}

const TOKEN = 'CERNANTO_MCP_TOKEN';
const ENV = `Make the plane token available to the client in the ${TOKEN} environment variable.`;
const MERGE = 'Keep any other servers already in the file.';

/** An entry in a client's JSON configuration. */
function configuration(name: string, server: object): string {
  return JSON.stringify({ mcpServers: { [name]: server } }, null, 2);
}

function instructionsFor(
  client: McpClient,
  url: string,
  name: string,
  local: boolean,
): McpInstructions {
  const commandUrl = url.includes('[') ? `"${url}"` : url;
  const check = `Type /mcp to check the tools under ${name}.`;
  const server = { url, headers: { Authorization: 'Bearer ${CERNANTO_MCP_TOKEN}' } };
  switch (client) {
    case 'claude-code':
      return local
        ? {
            before: 'Run this in the project where you use Claude Code.',
            kind: 'command',
            text: `claude mcp add --transport http ${name} ${commandUrl}`,
            verify: `Start a new Claude Code session in that project. ${check}`,
          }
        : {
            before: `${ENV} Add this to .mcp.json in your project. ${MERGE}`,
            kind: 'configuration',
            text: configuration(name, { type: 'http', ...server }),
            verify: `Restart Claude Code in the project and review the server request. ${check}`,
          };
    case 'codex':
      return {
        before: `${local ? '' : ENV + ' '}Run this in your terminal.`,
        kind: 'command',
        text: `codex mcp add ${name} --url ${commandUrl}${local ? '' : ' --bearer-token-env-var ' + TOKEN}`,
        verify: `Start a new Codex session. ${check}`,
      };
    case 'chatgpt':
      return local
        ? {
            before: `In Settings → MCP servers, choose Add server. Name it ${name}, choose Streamable HTTP and paste this URL.`,
            kind: 'URL',
            text: url,
            verify:
              'Save and select Restart. In a local Codex session, type /mcp to check the tools. ChatGPT web cannot use this local URL directly.',
          }
        : {
            before: `${ENV} Add this to ~/.codex/config.toml on the desktop host. Codex shares this file with the desktop app.`,
            kind: 'configuration',
            text: `[mcp_servers.${name}]\nurl = "${url}"\nbearer_token_env_var = "${TOKEN}"`,
            verify:
              'Restart ChatGPT Desktop and open /mcp in a local Codex session to check the tools.',
          };
    case 'claude-desktop':
      return local
        ? {
            before: `Claude’s web connector cannot reach this local URL. For Chat, review and install the third-party bridge with npm install -g mcp-remote. In Settings → Developer → Edit Config, add this to claude_desktop_config.json. ${MERGE}`,
            kind: 'configuration',
            text: configuration(name, { command: 'mcp-remote', args: [url] }),
            verify:
              'Quit and reopen Claude Desktop, then check the tools in a new chat. For the local Code tab, follow the Claude Code steps instead.',
          }
        : {
            before: `Anthropic’s cloud must be able to reach this URL. In Customize → Connectors, add a custom web connector named ${name} and paste the URL.`,
            kind: 'URL',
            text: url,
            verify:
              'Choose API key and send it as Authorization: Bearer. Enter the token only in the credential field. Connect and check the tools in a new chat.',
          };
    case 'agy':
      return local
        ? {
            before:
              'Run this in your terminal. Antigravity updates an existing server of the same name.',
            kind: 'command',
            text: `agy mcp add --type http ${name} ${commandUrl}`,
            verify: `Run agy mcp list and check that ${name} is enabled.`,
          }
        : {
            before: `Add this to your private ~/.gemini/config/mcp_config.json. Replace YOUR_PLANE_TOKEN only in that file. It stores the token in plain text. ${MERGE}`,
            kind: 'configuration',
            text: configuration(name, {
              serverUrl: url,
              headers: { Authorization: 'Bearer YOUR_PLANE_TOKEN' },
            }),
            verify: `Run agy mcp list and check that ${name} is enabled.`,
          };
    case 'cursor':
      return {
        before: `${local ? '' : ENV + ' '}Add this to ~/.cursor/mcp.json. ${MERGE}`,
        kind: 'configuration',
        text: configuration(
          name,
          local ? { url } : { url, headers: { Authorization: 'Bearer ${env:CERNANTO_MCP_TOKEN}' } },
        ),
        verify: `In Cursor Settings → Tools & MCP, check that ${name} is enabled and lists its tools.`,
      };
    case 'vscode':
      return local
        ? {
            before: `In the Command Palette, run MCP: Add Server, choose HTTP and paste this URL. Enter ${name} as the server ID and choose where to save it.`,
            kind: 'URL',
            text: url,
            verify:
              'Review the trust request, then check MCP Servers in Chat: Open Customizations.',
          }
        : {
            before: `${ENV} Add this to your Copilot user configuration at ~/.copilot/mcp-config.json. ${MERGE}`,
            kind: 'configuration',
            text: configuration(name, { type: 'http', ...server }),
            verify:
              'Review the trust request, then check MCP Servers in Chat: Open Customizations.',
          };
    case 'other':
      return {
        before: `Add an MCP server named ${name}. Choose Streamable HTTP and paste the full URL. A client that only supports stdio needs a bridge.`,
        kind: 'URL',
        text: url,
        verify: `${local ? '' : 'Set the Authorization header to Bearer followed by a space and your plane token. '}Reconnect and check the list of tools.`,
      };
  }
}

/**
 * The guide shared by the web UI and the cli. Only a plain server URL
 * reaches a shell command. Credentials stay in the client's own settings.
 * @param address - An MCP URL from agentAddresses or namespaceAddresses.
 * @returns The setup steps and a prompt that asks for no tool call.
 * @example mcpSetup('http://127.0.0.1:7434/mcp/default/desk').instructions?.('codex')
 */
export function mcpSetup(address: string): McpSetup {
  const url = new URL(address);
  // A saved cli context can contain a proxy prefix. Limit the whole URL
  // to characters safe to paste in the shell, including that prefix.
  const [, namespace, agent] = /\/mcp\/([^/]+)\/(.*)$/.exec(url.pathname) ?? [];
  if (
    !/^https?:\/\/[a-z0-9.\-:\[\]]+\/[a-z0-9._~/-]+$/i.test(address) ||
    !namespace ||
    !NAMESPACE_PATTERN.test(namespace) ||
    agent === undefined ||
    (agent !== '' && !AGENT_PATH_PATTERN.test(agent))
  ) {
    throw new Error(
      'Use a plain HTTP or HTTPS MCP address without credentials, query parameters or special characters.',
    );
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  // No segment can contain an underscore. Two agents with the same
  // leaf in different folders or namespaces keep distinct client entries.
  const name =
    agent === '' ? `cernanto-${namespace}` : `${namespace}_${agent.replaceAll('/', '_')}`;
  const scope = agent === '' ? `All agents in ${namespace}` : `${namespace}/${agent}`;
  const secure = local || url.protocol === 'https:';
  const access = local
    ? 'Use a client on this machine. No token is needed for a direct local connection.'
    : secure
      ? 'Ask the operator for a separate bearer token. It grants full access to every agent and namespace on this plane. Only give it to a trusted client.'
      : 'This remote address uses plain HTTP. Use an HTTPS address or a local SSH tunnel before connecting. Never send a plane token over plain HTTP.';
  return {
    name,
    scope,
    local,
    access,
    prompt: `List the tools available from the ${name} MCP server without calling any of them.`,
    ...(secure
      ? { instructions: (client: McpClient) => instructionsFor(client, address, name, local) }
      : {}),
  };
}
