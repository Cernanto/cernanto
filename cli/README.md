# cernanto

The CLI for [Cernanto](https://cernanto.com), a programming language for AI agents and workflows.

**AI agents that run your logic as code and survive a crash.** A standard AI agent lets a model choose every step, so it can skip one. Cernanto compiles your English into tested TypeScript and runs it with crash recovery, scaling and tracing.

**English is the source code.** This is the entire program for a reminder agent.

```md
# Reminder

Given a message and a number
of minutes, wait that long,
then answer the message.
```

## Install

Use **Node.js 26 or later** on a trusted macOS, Linux or Windows machine. Run as an ordinary user.

```sh
npm install -g cernanto
```

## First run

[Connect a coding assistant](#connect-a-coding-assistant) for setup and compilation. Claude Code on Linux also needs `bubblewrap` and `socat`. Startup sends a short test prompt that can use provider quota.

```sh
cernanto dev
```

The first download can be quiet. Wait for `Cernanto is ready!` and the shell prompt. The runtime stays in the background, so you can continue in the same terminal.

The runtime listens on all network interfaces on port `7434` by default. Local requests can connect without an operator token. Remote requests require one.

If a check fails, follow the printed instructions and run `cernanto dev` again. Use `cernanto doctor` to repeat the checks on a running system. [First start help](https://cernanto.com/install#first-start-help)

For a first result before compiling anything, [try the counter in your browser](#in-the-browser).

### In the terminal

Create a workspace in a new folder. No repository checkout is needed.

```sh
mkdir acme
cd acme
mkdir ops
```

Save the reminder above as `ops/reminder.cern.md`. From `acme`, run the file.

```sh
cernanto ops/reminder.cern.md
```

The first compile can take a few minutes. Cernanto generates TypeScript, writes and runs tests, deploys the agent and prints a command to call it. Use that command with the message `Check the order` and a wait of `1` minute.

After a minute, the agent returns `Check the order`. This version makes no model calls when it runs.

```sh
cernanto ls
cernanto trace ops/reminder
```

The trace shows what happened during the call. Keep `ops/reminder.cern.md` and its tested package, `ops/.cern/reminder.cern`, together in Git. The package contains the generated TypeScript, tests and contract. [How to store the files](https://cernanto.com/docs/runtime-and-guarantees#one-file-of-your-own)

### Change the English

Now you want a friendlier message. Replace the contents of the same file.

```md
# Reminder

Uses: cernanto/llm

Given a message and a number
of minutes, wait that long,
then rewrite the message as
a friendly reminder and
answer it.
```

```sh
cernanto deploy ops/reminder
```

Call it again with the same input. The wait is still one minute. This time a language model rewrites the message, so the wording can vary and the call can use provider quota. [Follow both versions](https://cernanto.com/install#change-reminder)

### From your coding assistant or your app

```sh
cernanto contract ops/reminder
```

Every deployed agent exposes an MCP server and an HTTP API. The contract shows the functions, arguments and addresses. Connect your assistant to the MCP address or use the OpenAPI document at the API address. [See a working HTTP request and MCP setup](https://cernanto.com/docs/mcp-and-api).

To have your coding assistant write an agent, run `cernanto skill` in your workspace. It installs the language guide for assistants that read Agent Skills. Ask it to write an agent for your own workflow and show you the English before deploying. [Describe your own agent](https://cernanto.com/install#draft).

### In the browser

Prefer to try a precompiled agent first? Open the UI before deploying anything.

```sh
cernanto ui
```

Open **default → Notebooks → Welcome**. Press **Shift+Enter** to run each cell. Call the counter twice. On a fresh counter you get `1`, then `2`. Follow **Crash the counter** on this demo. If nobody else called it, the next number is `3`.

![The Welcome notebook shows the English source of the counter, a call to Next and the answer 1.](https://raw.githubusercontent.com/Cernanto/cernanto/main/docs/pictures/cernanto-ui-notebook-welcome-light.webp)

The CLI and browser use the same agents. Open **Agents** to inspect a trace, edit the source or follow connections on the Map.

## Connect a coding assistant

Use one you already have, with the provider’s sign-in command in your own terminal, or a model API with no coding assistant installed. The last column selects it explicitly when starting Cernanto.

| Assistant   | Sign in                                                   | Select                              |
| ----------- | --------------------------------------------------------- | ----------------------------------- |
| Claude Code | `claude auth login`                                       | `cernanto dev --assistant claude`   |
| Codex       | `codex login`                                             | `cernanto dev --assistant codex`    |
| Antigravity | `agy login`                                               | `cernanto dev --assistant agy`      |
| Grok Build  | `grok login`                                              | `cernanto dev --assistant grok`     |
| A model API | A provider, a model and your key, or a local Ollama model | `cernanto dev --assistant opencode` |

On a fresh installation, `cernanto dev` takes a signed-in Claude Code, then Codex. With neither, it asks which assistant or model API to use. Select Antigravity or Grok Build explicitly because your personal rules apply to judgments and searches.

A model API can be OpenAI, Anthropic, Google, OpenRouter, Ollama or your own server. Cernanto asks for the provider, the model and the key, and tests it before saving. In a script, set it with one command:

```sh
cernanto config cernanto/assistant/opencode model=anthropic/claude-sonnet-5-6 api-key=YOUR_API_KEY
```

[Providers, API keys and local models](https://cernanto.com/docs/runtime-and-guarantees#coding-assistants-model-access-and-local-services)

## What it puts on your machine

The first `cernanto dev` installs the matching [runtime](https://www.npmjs.com/package/@cernanto/runtime) under `~/.cernanto` and gets platform packages from the Cernanto registry.

The web UI, MCP servers and HTTP APIs share the runtime’s port. Use sample data first. The compiler can send source and dependency contracts to your assistant. [Runtime and data flow](https://cernanto.com/docs/runtime-and-guarantees)

## Stopping, upgrading, removing

- **Stop** with `cernanto dev down`. Your data stays on disk. Start again with `cernanto dev`.
- **Upgrade** with `npm install -g cernanto@latest`, then run `cernanto dev down` and `cernanto dev`.
- **Uninstall** with `npm uninstall -g cernanto` after stopping. This leaves the runtime and data under `~/.cernanto`. Back up anything you need before deleting that directory.
- **Reset** only to discard data. `cernanto dev reset` erases local runtime data and keeps settings and logins. Adding `--purge` erases those too.

## Documentation

Run `cernanto --help` or `cernanto <command> --help` for usage.

- [Write agents](https://cernanto.com/language) and [choose between compiled and loop agents](https://cernanto.com/docs/loop-agents). A loop lets a model choose which tool to call next.
- [Run examples](https://cernanto.com/examples) or [try a business simulation](https://cernanto.com/solutions). [Get the examples without Git](https://cernanto.com/docs/runtime-and-guarantees#get-the-examples-without-git).
- [Read the repository](https://github.com/Cernanto/cernanto) · [All guides](https://cernanto.com/docs) · [Ask a question](https://github.com/Cernanto/cernanto/discussions)

## License

The CLI and language format use Apache 2.0. The compiler and runtime use BSL 1.1. You can run your own agents free in production at any scale. Allow for model and infrastructure costs. The grant restricts paid competitive offerings, including hosted and embedded products. [License terms](https://github.com/Cernanto/cernanto/blob/main/LICENSE)
