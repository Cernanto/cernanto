# Connect your agent to an AI assistant

[Documentation](../README.md) · [Agents as MCP servers and APIs](MCP-AND-API.md)

A deployed agent already serves its tools over MCP. Start with one agent on the same machine as your client. The example below uses the [helpdesk](../../agents/examples/workflows/helpdesk.cern.md) from the [Quickstart](../../README.md#quickstart).

## Get the setup steps

**In the web UI**, open the agent, then **Agent info → Address → Connect to…**. Select your client and copy the command, configuration or URL. The browser remembers your choice. The copy button beside the MCP address still copies just the URL.

**In a terminal**, run the following from the context where you deployed the agent.

```sh
cernanto mcp examples/workflows/helpdesk
cernanto mcp examples/workflows/helpdesk --client codex
```

The first command lists the address and available clients. The second prints the setup command for Codex. Review that command and run it on the machine where you use Codex. Cernanto reads the address from your context without contacting the plane, checking the deployment or changing client settings.

Choose the smallest set of tools you need. If you need every agent in a namespace, choose **Connect to…** in the Map's **Namespace** panel or leave out the agent ID in the terminal. For example, `cernanto mcp -n staging --client codex` uses the address ending in `/mcp/staging/`. Keep that final slash.

## Choose your client

These steps assume that the plane is running on your machine. The guide uses your actual address, including the port. If you already have a configuration file, merge the new entry into its existing server list. Check the name before saving, especially if you use the same agent on several planes.

| Client                                                                                                   | Value for `--client` | What to do with the result                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Claude Code](https://code.claude.com/docs/en/mcp)                                                       | `claude-code`        | Run the command in your project. Start a new session there and type `/mcp`.                                                                                                                                                                                                      |
| [Codex](https://learn.chatgpt.com/docs/extend/mcp)                                                       | `codex`              | Run the command, then start a new Codex session and type `/mcp`.                                                                                                                                                                                                                 |
| [ChatGPT Desktop](https://learn.chatgpt.com/docs/extend/mcp)                                             | `chatgpt`            | Choose **Settings → MCP servers → Add server → Streamable HTTP**. Enter the name and URL, save and restart. Local Codex sessions share this configuration with the CLI on the same host. Set it up once.                                                                         |
| [Claude Desktop](https://support.claude.com/en/articles/11725091-when-to-use-desktop-and-web-connectors) | `claude-desktop`     | For Chat, the example uses a third-party bridge. Review [mcp-remote](https://github.com/punkpeye/mcp-remote) before installing it. Follow the instructions to edit `claude_desktop_config.json`, then quit and reopen Claude. For the local Code tab, use the Claude Code steps. |
| [Antigravity CLI](https://antigravity.google/docs/mcp/?tab=cli)                                          | `agy`                | Run the command, then check `agy mcp list`. Adding an existing name updates it.                                                                                                                                                                                                  |
| [Cursor](https://cursor.com/docs/mcp)                                                                    | `cursor`             | Add the entry to `~/.cursor/mcp.json` and check **Tools & MCP** in Cursor Settings.                                                                                                                                                                                              |
| [VS Code](https://code.visualstudio.com/docs/agent-customization/mcp-servers)                            | `vscode`             | Run **MCP: Add Server** from the Command Palette, choose **HTTP** and paste the URL. Review the server before trusting it.                                                                                                                                                       |
| Other MCP client                                                                                         | `other`              | Choose **Streamable HTTP** and paste the full MCP URL. A client that can only launch a local command over stdio needs a bridge.                                                                                                                                                  |

## Check the connection

Use the **Try asking** prompt. It asks the assistant to list the server's tools without running them. For the helpdesk, look for `ask`. Then try “Use the helpdesk to find out who approves expenses over 5000 euros.” Check that the assistant called `ask` and cited the handbook.

- **No tools appear.** Check that the plane is running and the id appears in `cernanto ls` in the right namespace. An interface needs an implementor. Reconnect after a deploy to refresh the tool list.
- **The address gives 405 in a browser.** An MCP request uses POST. Check the tools in the client. To inspect an agent's OpenAPI document in a browser, use the separate API address.
- **The client cannot reach localhost.** In a remote session, localhost refers to the machine running the client. That may be a different machine from the one running Cernanto. [ChatGPT web](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) and [Claude web connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) need a reachable server or a supported tunnel and compatible authentication. This also applies to Claude's web connector inside the desktop app.

## Connect to a remote plane

A direct loopback connection needs no token. A remote request needs a bearer token. Use an [HTTPS address or a local tunnel](../RUNNING-A-PLANE.md#reaching-the-plane-from-outside). Run `cernanto mcp` with your remote context for the client's authentication steps.

**An operator token grants access to the whole plane**, including every namespace and the plane's API. An agent URL limits the tools listed at that URL. It does not limit the token's permissions.

Use a trusted client. An operator can create a separate token with `cernanto token create helpdesk-client` and revoke it later with `cernanto token revoke helpdesk-client`. Keep the value out of chat, shared files and source control. When the instructions name `CERNANTO_MCP_TOKEN`, make it available to the process running the client. A desktop app launched outside the terminal may have a different environment.

A 401 response means the plane needs a valid token. Check that the client can send the Authorization header. A client that requires OAuth alone needs a compatible sign-in service in front of the plane.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
