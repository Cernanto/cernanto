# cernanto

The command line of [Cernanto](https://cernanto.com), a programming language for AI agents and workflows: written in plain English, compiled to verified TypeScript, run durably on your own machines.

Write an agent in a `.cern.md` file in your IDE or ask Claude Code, Codex or another coding assistant to write it. The compiler checks the generated TypeScript and runs tests written from the English. [How the checks work](https://cernanto.com/safety)

This package installs the CLI and starts a local runtime on first use of `cernanto dev`. Compile, deploy, call and trace agents entirely from your terminal. The optional web UI works with the same agents.

## What you need

- Node.js 26 or later, on macOS, Linux or Windows. Claude Code on Linux also needs `bubblewrap` and `socat`.
- A coding assistant with model access. Use Claude Code, Codex, Antigravity or Grok Build with a subscription or API key, or OpenCode 2 with a local Ollama model. [Choose an assistant](#connect-a-coding-assistant).

## Install

```sh
npm install -g cernanto
```

## First run

Connect your coding assistant before you start. Startup checks the runtime and web UI, then sends the assistant a short test prompt that can use provider quota.

```sh
cernanto dev
```

When you see `Cernanto is ready!`, choose [the terminal](#in-the-terminal) or [the browser](#in-the-browser) for your first run. They both use the same counter. If a check fails, follow the printed instructions and run `cernanto dev` again. Use `cernanto doctor` to repeat the checks without changing settings.

### In the terminal

In a fresh namespace, deploy the counter from the repository.

```sh
git clone https://github.com/cernanto/cernanto
cd cernanto/agents
cernanto deploy examples/basics/counter
cernanto call examples/basics/counter next
cernanto call examples/basics/counter next
cernanto trace examples/basics/counter
```

A fresh counter returns `1`, then `2`. The trace shows the call that produced the answer.

```text
$ cernanto deploy examples/basics/counter
landed examples/basics/counter ...
landed 1 package; nothing to compile
...

$ cernanto call examples/basics/counter next
1
$ cernanto call examples/basics/counter next
2

$ cernanto trace examples/basics/counter
Counter · Next  ok  ...
```

The counter is a service. It keeps its count across calls and across a crash. `cernanto ls` lists your agents, and `cernanto contract examples/basics/counter` says what an agent does and how to call it.

### In the browser

```sh
cernanto ui
```

On a fresh installation, **Notebooks → Welcome** opens in `default`. Press **Shift+Enter** to run each cell. Read the counter’s English source, call it twice and inspect its code and tests. Follow **Crash the counter**. If you left it at `2` and nobody else called it, the next number is `3`. No checkout is needed.

![Welcome shows the counter’s source in English, the Next command and its first reply](https://raw.githubusercontent.com/cernanto/cernanto/main/docs/pictures/cernanto-ui-notebook-welcome-light.webp)

## Work with the same agents in your browser

In **Agents**, select the counter. **Trace** shows the calls you just made as a conversation. Press **Next** and the count continues. Edit the English in **Source** or connect agents on the **Map**.

Now follow the orange line below. The invoice desk is waiting for Lior. The supplier billed €1,860 against a €1,710 order. The desk needs his approval before it can post the bill.

![Invoice approval waiting on sandbox chat. The Map shows Gmail and Slack as alternative providers, with Stripe, HubSpot and PostgreSQL examples below.](https://raw.githubusercontent.com/cernanto/cernanto/main/docs/pictures/cernanto-ui-map-invoice-light.webp)

This run used a simulated company and scripted model replies. [Try the invoice](https://github.com/Cernanto/cernanto/blob/main/agents/examples/notebooks/invoice-approval.md#4-an-invoice-that-does-not-match) or [connect Gmail, Slack and PostgreSQL](https://github.com/Cernanto/cernanto/blob/main/agents/examples/workflows/invoice-approval/README.md#the-real-form).

A notebook is Markdown with Cernanto commands you can run. Keep a tricky input in Git, run it again after a change and share the case with a colleague. Start with [34 examples](https://github.com/Cernanto/cernanto/blob/main/agents/examples/notebooks/index.md) or [ten business simulations](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/notebooks/index.md).

### Get example sources without Git

To get the sources and their packages from the registry, use a new folder instead of the Git checkout. Two examples open ports 8080 and 8085 on all network interfaces. Deploy the full collection only once, on a trusted network.

```bash
mkdir agents
cd agents
cernanto registry get examples/
cernanto deploy examples/
```

## An agent of your own

Make a folder for your agents and put one file in it, `acme/ops/reminder.cern.md`:

```md
# Reminder

Given a message and a number of minutes, wait that long, then answer
the message.
```

From `acme`, `cernanto ops/reminder.cern.md` compiles it, writes and runs its tests, ships it and prints the line that calls it, in a few minutes. `cernanto dev` finds the coding assistant's login on its own; `cernanto dev --assistant claude` or `cernanto dev --assistant codex` chooses when both are signed in.

Your coding assistant writes agents well once it has the language's skill: in your workspace, `cernanto skill` installs it where Claude Code, Codex and any assistant that reads Agent Skills find it.

## Connect a coding assistant

- **Hosted.** Sign in with `claude auth login`, `codex login`, `agy login` or `grok login`. The provider’s tool uses its own sign-in. For Antigravity or Grok Build, explicitly choose `cernanto dev --assistant agy` or `cernanto dev --assistant grok` to accept your personal rules for judgments and searches.
- **Local.** Install OpenCode 2 and start Ollama with a tool-capable model. Choose `cernanto dev --assistant opencode`. Set the model with `cernanto config cernanto/assistant/opencode model=ollama/<tag>`.
- **API key.** [Configure an API key](https://cernanto.com/docs/runtime-and-guarantees#coding-assistants-model-access-and-local-services) and run `cernanto dev` again to verify access. If the assistant check fails, the runtime stays up for configuration.

<details>
<summary>What a successful start prints</summary>

With Claude Code connected, the first start looks like this.

```text
$ cernanto dev
Starting Cernanto <version>

✓ System requirements (Node.js 26.13.1)
Installing the runtime and platform packages...
✓ Runtime installed
✓ Platform ready
✓ Claude Code connected

Checking model access (uses a small amount of provider quota)...

✓ Model access verified

Cernanto is ready!

  Compile an agent    cernanto compile <agent>
  Deploy an agent     cernanto deploy <agent>
  Call an agent       cernanto call <agent> <function>
  Open the web UI     cernanto ui
  Stop the runtime    cernanto dev down

  Gateway             http://127.0.0.1:7434
```

Later starts still verify model access. A successful run normally prints three lines.

```text
Cernanto <version> is ready.
Gateway    http://127.0.0.1:7434
Assistant  Claude Code (verified)
```

</details>

## What it puts on your machine

The first `cernanto dev` installs the local runtime, [`@cernanto/runtime`](https://www.npmjs.com/package/@cernanto/runtime) from npm at the same version, under `~/.cernanto`, and pulls the platform's agents, which are packages of the Cernanto registry like any agent's. Then it starts the plane: its gateway on port 7434, which serves the web UI and takes a request with no operator token from this machine alone, with its data under `~/.cernanto`. An agent that serves an API of its own listens on its own port, on every address of the machine. It touches nothing else, and it runs as you, never as root.

## Stopping, upgrading, removing

- `cernanto dev down` stops the plane and keeps its data; `cernanto dev` starts it again.
- `cernanto dev reset` wipes the plane's data and starts fresh, keeping its settings and logins; `cernanto dev reset --purge` wipes those too.
- A new release: `npm install -g cernanto@latest`, then `cernanto dev down` and `cernanto dev`. The plane comes up on the new release with what it held; none of your generated code changes until you recompile.
- `npm uninstall -g cernanto` with `rm -rf ~/.cernanto` removes everything.

## Documentation

- [cernanto.com](https://cernanto.com): the examples with their recorded runs, and the comparisons with [n8n, Zapier and Make](https://cernanto.com/comparisons/workflow-automation), [Temporal, Inngest and Restate](https://cernanto.com/comparisons/durable-execution), [LangGraph, CrewAI and the agent SDKs](https://cernanto.com/comparisons/agent-frameworks) and [Spec Kit and Kiro](https://cernanto.com/comparisons/spec-driven-development).
- [The repository](https://github.com/cernanto/cernanto): what Cernanto is, the walkthrough, the guarantees and the limits.
- [Writing agents](https://github.com/cernanto/cernanto/blob/main/docs/WRITING-AGENTS.md): the author's guide, the whole language in one document.
- [The web UI](https://github.com/cernanto/cernanto/blob/main/docs/UI.md): the plane's own screen, tab by tab beside the command that does the same.
- [The Map](https://github.com/cernanto/cernanto/blob/main/docs/write/THE-MAP.md): every agent and what it uses on one screen, drawn from the sources that run.
- [Notebooks](https://github.com/Cernanto/cernanto/blob/main/docs/write/NOTEBOOKS.md) explains how to write, run and share a case.
- [The examples](https://github.com/cernanto/cernanto/blob/main/agents/README.md): the basics tour, the desks and the examples on real services.
- [Running a plane on servers](https://github.com/cernanto/cernanto/blob/main/docs/RUNNING-A-PLANE.md): the operator's guide.
- [Discussions](https://github.com/cernanto/cernanto/discussions): the fastest way to reach the people making Cernanto.

`cernanto --help` lists every command, and `cernanto <command> --help` says what one takes.

## License

This package, the cli, is under the Apache License, Version 2.0. The runtime it installs is under the Business Source License 1.1: internal production use is permitted at any scale, and other production use is permitted subject to the grant's restriction on hosted or embedded competitive offerings. The repository's [LICENSE](https://github.com/cernanto/cernanto/blob/main/LICENSE) is the map.
