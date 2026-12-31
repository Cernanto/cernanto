# cernanto

The CLI for [Cernanto](https://cernanto.com), a programming language for AI agents and workflows.

**AI agents that run your logic as code and survive a crash.** When a model chooses every step, it can skip one. Cernanto compiles your English into tested TypeScript that calls a model only when a step needs judgment. The runtime handles crash recovery, scaling and tracing.

**English is the source code.** This is the entire program for a reminder agent.

```md
# Reminder

Given a message and a number
of minutes, wait that long,
then answer the message.
```

## Install

Use Node.js 26 or later on macOS, Linux or Windows. Run Cernanto as a regular user.

```sh
npm install -g cernanto
```

## First run

Cernanto can use your existing Claude Code, Codex, Antigravity or Grok Build sign-in. For Antigravity or Grok Build, [choose the assistant explicitly](#connect-a-coding-assistant). Claude Code on Linux also needs `bubblewrap` and `socat`.

```sh
cernanto dev
```

The first run shows what Cernanto is downloading or starting and how long each step takes. Wait for `Cernanto is ready!` and the shell prompt. The runtime stays in the background, so you can continue in the same terminal.

The runtime listens on all network interfaces on port `7434` by default. Local requests can connect without an operator token. Remote requests require one.

If a check fails, follow the printed instructions and run `cernanto dev` again. Use `cernanto doctor` to repeat the checks on a running system. [First start help](https://cernanto.com/install#first-start-help)

To try Cernanto before compiling your own agent, [run the precompiled counter in your browser](#in-the-browser).

### In the terminal

Create a new folder for your workspace. You don’t need to clone the repository.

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

To make the reminder sound friendlier, replace the contents of the same file.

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

Call it again with the same input. The reminder still waits one minute. This time it calls a language model to rewrite the message. The wording can vary, and the call may count against your provider quota. [Follow both versions](https://cernanto.com/install#change-reminder)

### From your coding assistant or your app

```sh
cernanto contract ops/reminder
```

Every deployed agent exposes an MCP server and an HTTP API. The contract shows the functions, arguments and addresses. Connect your assistant to the MCP address or use the OpenAPI document at the API address. [See a working HTTP request and MCP setup](https://cernanto.com/docs/mcp-and-api).

To have your coding assistant write an agent, run `cernanto skill` in your workspace. It installs the language guide for assistants that read Agent Skills. Ask your assistant to draft an agent for your workflow and show you the English before deploying it. [Describe your own agent](https://cernanto.com/install#draft).

### In the browser

Prefer to try a precompiled agent first? Open the UI before deploying anything.

```sh
cernanto ui
```

Open **default → Notebooks → Welcome**. Press **Shift+Enter** to run each cell. Call the counter twice. On a fresh counter you get `1`, then `2`. In **Crash the ticket machine**, run the crash cell, then call the counter again. If nobody else has called it, the next number is `3`.

![The Welcome notebook shows the English source of the counter, a call to Next and the answer 1.](https://raw.githubusercontent.com/Cernanto/cernanto/main/docs/pictures/cernanto-ui-notebook-welcome-light.webp)

The CLI and browser use the same agents. Open **Agents** to inspect a trace, edit the source or follow connections on the Map.

## Connect a coding assistant

If you’re already signed in to your assistant, use the command in the last column. You can also use a model API without installing an assistant.

| Assistant   | Sign in if needed                                         | Select                              |
| ----------- | --------------------------------------------------------- | ----------------------------------- |
| Claude Code | `claude auth login`                                       | `cernanto dev --assistant claude`   |
| Codex       | `codex login`                                             | `cernanto dev --assistant codex`    |
| Antigravity | `agy login`                                               | `cernanto dev --assistant agy`      |
| Grok Build  | `grok login`                                              | `cernanto dev --assistant grok`     |
| A model API | A provider, a model and your key, or a local Ollama model | `cernanto dev --assistant opencode` |

On a fresh installation, `cernanto dev` looks for a signed-in session with Claude Code first, then Codex. If it finds neither, it asks which assistant or model API you want to use. Select Antigravity or Grok Build explicitly because your personal rules apply to judgments and searches.

You can use OpenAI, Anthropic, Google, OpenRouter, Ollama or your own server. Cernanto asks which provider and model to use, requests a key if needed and tests the connection before saving your settings. In a script, you can configure the model with one command.

```sh
cernanto config cernanto/assistant/opencode model=anthropic/claude-sonnet-5-6 api-key=YOUR_API_KEY
```

[Providers, API keys and local models](https://cernanto.com/docs/runtime-and-guarantees#coding-assistants-model-access-and-local-services)

<a id="what-it-puts-on-your-machine"></a>

## What Cernanto installs on your machine

The first `cernanto dev` installs the matching [runtime](https://www.npmjs.com/package/@cernanto/runtime) under `~/.cernanto` and gets platform packages from the Cernanto registry.

The web UI, MCP servers and HTTP APIs share the runtime’s port. Use sample data first. The compiler can send source and dependency contracts to your assistant. [Runtime and data flow](https://cernanto.com/docs/runtime-and-guarantees)

<a id="stopping-upgrading-removing"></a>

## Stop, upgrade, uninstall or reset Cernanto

- **Stop** with `cernanto dev down`. Your data stays on disk. Start again with `cernanto dev`.
- **Upgrade** with `npm install -g cernanto@latest`, then run `cernanto dev down` and `cernanto dev`.
- **Uninstall.** Stop the runtime first. Then run `npm uninstall -g cernanto`. The runtime and your data stay in `~/.cernanto`. Before you delete that directory, back up anything you need.
- **Reset.** If you want to discard local runtime data but keep settings and logins, run `cernanto dev reset`. Add `--purge` only if you also want to erase settings and logins.

## Documentation

Run `cernanto --help` or `cernanto <command> --help` for usage.

- [Write agents](https://cernanto.com/language) and [choose between compiled and loop agents](https://cernanto.com/docs/loop-agents). A loop lets a model choose which tool to call next.
- [Run examples](https://cernanto.com/examples) or [try a business simulation](https://cernanto.com/solutions). [Get the examples without Git](https://cernanto.com/docs/runtime-and-guarantees#get-the-examples-without-git).
- [Read the repository](https://github.com/Cernanto/cernanto) · [All guides](https://cernanto.com/docs) · [Ask a question](https://github.com/Cernanto/cernanto/discussions)

## License

The CLI and language format use Apache 2.0. The compiler and runtime use BSL 1.1. You can run your own agents free in production at any scale. Allow for model and infrastructure costs. The grant restricts paid competitive offerings, including hosted and embedded products. [License terms](https://github.com/Cernanto/cernanto/blob/main/LICENSE)
