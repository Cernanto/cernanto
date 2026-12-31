<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://cernanto.com/logo/cernanto-logo-on-dark.svg" />
    <img src="https://cernanto.com/logo/cernanto-logo-on-light.svg" alt="Cernanto" width="360" />
  </picture>
</h1>

<p align="center"><b>AI agents that run your logic as code and survive a crash.</b></p>

<p align="center">
  <a href="https://cernanto.com/ui#/notebooks/release/index">Try in browser</a> ·
  <a href="#quickstart">Quickstart</a> ·
  <a href="#change-the-english">Change the English</a> ·
  <a href="#examples">Examples</a> ·
  <a href="docs/README.md">Docs</a> ·
  <a href="#license">License</a>
</p>

When a model chooses every step, it can skip one. **Cernanto is a programming language for AI agents and workflows.** Describe your procedure in a `.cern.md` file using plain English. Cernanto compiles it into tested TypeScript. The runtime handles crash recovery, scaling and tracing. When the work changes, edit the same English file your team reviews in Git.

## An agent in English

**English is the source code.** Here’s the entire reminder agent in `ops/reminder.cern.md`.

```md
# Reminder

Given a message and a number
of minutes, wait that long,
then answer the message.
```

Send it “Check the order” with a one-minute wait. A minute later you get “Check the order” back. A coding assistant helps compile the reminder. Once compiled, it runs without calling a model. [Run the reminder](#run-the-reminder).

What if the reminder should sound friendlier? [Change the sentence and add `Uses: cernanto/llm`](docs/RUNTIME-AND-GUARANTEES.md#give-it-a-judgment). The code still handles the wait. Now a model rewrites the message.

In a **compiled agent**, code decides when to act. In a **loop agent**, a model can choose the next tool as new evidence comes in. [A compiled agent can call a loop to investigate](#compiled-agents-and-loop-agents). The runtime records progress so an interrupted task can resume.

## Quickstart

[Run the refund demo in your browser](https://cernanto.com/ui#/notebooks/release/damages). You don’t need to install anything, create an account or supply an API key. In the notebook toolbar, choose **Run → Run all cells**. The final **Status** reply shows one payment request for €24, even after the agent crashes. The demo runs compiled examples and simulates model replies and payments.

### Install locally

To run the notebooks with your own model or write an agent, [install Cernanto locally](https://cernanto.com/install).

You need **Node.js 26 or later** on macOS, Linux or Windows. Use a regular user account. The local runtime refuses to start as root. Claude Code on Linux also needs `bubblewrap` and `socat`.

If you already use Claude Code, Codex, Antigravity or Grok Build, Cernanto can use your existing sign-in. On the first start, `cernanto dev` looks for Claude Code, then Codex. For Antigravity, use `cernanto dev --assistant agy` as the second command. For Grok Build, use `cernanto dev --assistant grok`. [See all model options](docs/RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services), including model APIs and Ollama.

```bash
npm install -g cernanto
cernanto dev
```

On the first run, Cernanto shows what it’s downloading or starting and how long each step takes. Wait until you see `Cernanto is ready!` and the shell prompt returns. The runtime stays in the background, so you can continue in the same terminal.

If setup fails, follow the printed instructions and run `cernanto dev` again. Use `cernanto doctor` to repeat the checks. [First start help](https://cernanto.com/install#first-start-help)

The runtime listens on port `7434` on all network interfaces by default. Local requests can connect without a token. Remote requests require one. [Network and access details](docs/write/MCP-AND-API.md)

**Try the precompiled counter** in your browser or terminal. The numbers below assume you’re the only person using a fresh counter.

- [Installed web UI](#start-in-the-browser) · Get a number without cloning the repository.
- [Terminal](#start-in-the-terminal) · Run the counter, then edit the helpdesk in the same checkout.
- [Your own agent](#run-the-reminder) · Compile the reminder from the opening example.

### Start in the browser

After you start Cernanto, run this command to open the local UI. The browser demo and your local installation use separate workspaces.

<!-- lab manual: opens the browser on the reader's computer -->

```bash
cernanto ui
```

In **default → Notebooks → Welcome**, press **Shift+Enter** to run each cell. Call `next` twice. You should see `1`, then `2`. [Crash this demo counter](agents/notebooks/index.md#3-crash-the-ticket-machine) and call it again. The next number is `3`.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/cernanto-ui-notebook-welcome-dark.webp" />
  <img src="docs/pictures/cernanto-ui-notebook-welcome-light.webp" alt="Welcome shows the counter’s English source, the Next command and its first reply, 1." width="840" />
</picture>

### Start in the terminal

If you already cloned this repository, open a terminal in its `agents/` directory and skip the first two commands. Otherwise, run all four commands. You only need to deploy the collection once. If you already ran Welcome, first remove its counter with `cernanto delete examples/basics/counter`.

```bash
git clone https://github.com/cernanto/cernanto
cd cernanto/agents
cernanto deploy examples/basics/ examples/sandbox/ examples/workflows/
cernanto call examples/basics/counter next
```

The first call should return `1`. To test recovery, run `cernanto crash examples/basics/counter` on this demo and repeat the last call. The new process returns `2`. Use `cernanto trace examples/basics/counter` to inspect the calls.

[Get examples without Git](docs/RUNTIME-AND-GUARANTEES.md#get-the-examples-without-git) · [Write your own agent](https://cernanto.com/install#write)

## Change the English

Continue in `agents/` from the [terminal quickstart](#start-in-the-terminal). The [helpdesk](agents/examples/workflows/helpdesk.cern.md) answers questions from a sample handbook and names its source. This call uses your configured model.

```bash
cernanto call examples/workflows/helpdesk ask question="Who approves expenses over 5000 euros?"
```

You should get an answer like this. The wording can vary.

<!-- lab output -->

```json
{ "answered": true, "answer": "Dana Swope, the finance lead.", "page": "expenses.md" }
```

Suppose replies must now fit in a two-sentence chat preview. In `examples/workflows/helpdesk.cern.md`, replace `the answer from those pages and name that page` with `the answer from those pages, in at most two sentences, and name that page`. Keep the final period.

<!-- lab edit examples/workflows/helpdesk.cern.md
the answer from those pages and name that page
=>
the answer from those pages, in at most two sentences, and name that page
-->

```bash
cernanto deploy examples/workflows/helpdesk
```

Ask the expense question again. Check that the reply fits in two sentences and still cites the handbook. Then ask for the Berlin office’s Wi-Fi password. The handbook has no answer, and the helpdesk should say so. Keep both cases in a [notebook](docs/write/NOTEBOOKS.md) for the next change.

### Call it from your coding assistant or your app

The helpdesk file never mentions a web server. Every deployed agent exposes an **MCP server and an HTTP API**. Ask the same question from your application.

```bash
curl -s -X POST http://127.0.0.1:7434/api/default/examples/workflows/helpdesk/ask \
  -H 'content-type: application/json' \
  -d '{"question":"Who approves expenses over 5000 euros?"}'
```

The API returns the function’s result as JSON. To let Claude Code ask the same question, register the helpdesk’s MCP address.

<!-- lab manual: adds a server to the reader's own Claude Code -->

```bash
claude mcp add --transport http helpdesk http://127.0.0.1:7434/mcp/default/examples/workflows/helpdesk
```

Ask Claude Code to use the helpdesk to answer the expense question. For other clients, open **Agent info → Address → Connect to…** or run `cernanto mcp examples/workflows/helpdesk`. [Connect your agent to an AI assistant](docs/write/CONNECT-MCP.md) · [OpenAPI, MCP and authentication](docs/write/MCP-AND-API.md)

## Run the reminder

After [setup](#quickstart), open a terminal in a new folder outside any checkout. Create an `ops/` folder and save [the program above](#an-agent-in-english) as `ops/reminder.cern.md`. Run this command from the parent folder of `ops/`.

<!-- lab manual: the reader creates this workspace and the setup guide tests both versions -->

```bash
cernanto ops/reminder.cern.md
```

The first compile can take a few minutes. When it finishes, Cernanto prints a command to call the reminder. Use it with the message `Check the order` and a wait of one minute. You should get those exact words back.

Try [the version that rewrites the message](docs/RUNTIME-AND-GUARANTEES.md#give-it-a-judgment) with the same input. You can inspect the generated TypeScript and tests in `ops/.cern/reminder.cern`. Keep that package with the English source in Git.

## How it works

You could write a reminder in TypeScript. Six months later, the support lead wants triage notified whenever the team gets a reminder. Which file does the next engineer change?

In the [support walkthrough](agents/examples/notebooks/support-follow-up.md), the author adds eleven words to the English program.

> If nobody responds within the response window, send the team one reminder on the same channel **and tell the triage channel that the ticket is still open**.

The result still says `reminder`. To see what changed, look in the simulated `#triage` channel.

```text
Ticket T-7005 is still open: Engineering was reminded on #engineering.
```

1. **Edit the English.** The compiler reads the program and its dependencies. When you change a rule, it can update the TypeScript it previously tested.
2. **Check the translation.** A separate session writes tests from the English and the typed contract without seeing the implementation. The compiler checks the generated code and runs the tests.
3. **Keep what passed.** Commit the English file and the tested `.cern` package together. Keep the package in the `.cern/` folder beside the source. The package contains the source, implementation, tests, contract and manifest. Deploying it unchanged can reuse the tested code.

You can inspect the TypeScript when debugging. The next edit goes in the English file. [The compiler itself is written in Cernanto](cernanto/compile.cern.md).

[Why compile an AI agent?](https://cernanto.com/why) · [Inside a recorded compile](docs/inside/INSIDE-A-COMPILE.md) · [Inside the package](docs/inside/THE-PACKAGE.md)

## Compiled agents and loop agents

A user can open a support ticket but cannot attach a screenshot. Is the file too big, has a network setting changed, or is the project out of storage?

The [IT desk](agents/examples/workflows/it-desk.cern.md) checks the published size limit in code. If the file fits and the failure is unexplained, the desk calls a [read-only investigator](agents/examples/workflows/incident-investigation.cern.md). The investigator uses `Type: loop`. A model chooses which records to inspect next. Its report lists what it found, the IDs of the supporting records and any questions it couldn’t answer. It cannot change the network settings.

The [investigation notebook](agents/examples/notebooks/loop-finds-out.md) follows two fictional tickets with the same symptom. One leads to a shared gateway, the other to a storage quota. A third ticket has missing logs. What can the investigator still conclude?

## Safe by construction

A model can propose an action. In a compiled agent, you can require the code to check that proposal before it acts.

A buyer orders 40 packs of BX12, twelve units per pack. We simulate a model reading BX24, twice as many units per pack. Both products are in stock. Should the desk reserve 480 units or 960?

The [sales desk](agents/solutions/sales-orders/desk.cern.md) must find the proposed part code in the buyer’s original line before it reserves stock. Here is the relevant TypeScript from its compiled package.

```ts
if (!joined.includes(l.partNumber))
  problems.push(`Line ${l.partNumber}: the part code is not in the literal line.`);
```

The desk asks for clarification and reserves **nothing**. When the buyer orders BX24, the desk reserves all 960 units. [Inspect all three orders](agents/solutions/notebooks/sales-orders.md).

### What changes when the model chooses the next step?

- **Authority.** The refund window is 30 days. In a [scripted test](agents/examples/comparison/README.md#recorded-policy-checks), the model asked the shop to pay on day 40. The loop agent refunded €74. The compiled desk checked the delivery date and paid €0. We forced the mistake to see what would happen. This test can’t tell us how often a model would make it.
- **Model cost.** In a [50-line invoice review](agents/examples/notebooks/invoice-review.md), both agents caught the same €150 discrepancy. Model calls cost $0.0713 for the loop and $0.0143 for the compiled agent. We measured one run of each on Claude Sonnet 5.5. The figures include cache effects and exclude compilation and hosting.

## Work that survives a restart

The [support agent](agents/examples/workflows/support-follow-up.cern.md) classifies a ticket, tells the team and waits. Its [walkthrough](agents/examples/notebooks/support-follow-up.md#2-interrupt-the-desk) interrupts the process during that wait. The runtime recovers the call and reuses the recorded classification.

<a id="what-the-runtime-gives-your-agents"></a>

### What the runtime handles for you

- **Durable execution.** The runtime records calls, timers and model answers in a journal. After a crash, a task resumes where it stopped. An interrupted job call fails. [The journal and snapshots](docs/inside/JOURNAL-AND-SNAPSHOTS.md)
- **Fast recovery.** On supported Linux servers, CRIU snapshots shorten replay for long-running work.
- **High availability.** [Several Linux servers](docs/run/SEVERAL-SERVERS.md) in one availability zone share a store and run agents as plain processes under systemd. If one server fails, its agents restart on the others.
- **Scalability.** [Agents that keep no memory](docs/write/AGENT-TYPES.md) between calls scale out across your servers as demand grows. When idle, they can scale down to zero copies.
- **Change an agent while it runs.** A new task version takes new calls while the old one finishes calls in progress. A new service version starts with fresh memory. [Versions side by side](docs/inside/VERSIONS-SIDE-BY-SIDE.md)
- **Observability.** By default the runtime [traces](docs/run/TRACES.md) your agents’ calls, judgments and failures without extra code.

### Guarantees and limits

- **Recovery.** The journal records calls, timers, operations and model results. A destination may accept a write just before the worker stops. Preventing duplicates then requires support from that destination, such as an idempotency key.
- **Verification.** Tests can miss a requirement. Fresh compilations and model judgments can differ. Loop agents have checked contracts and currently have no generated tests or verification stamp.
- **State.** A service retains its memory across crashes of the same version. A new version starts with fresh memory. Use a database for state that must outlive a version.
- **Data.** Compilation can send source, contracts and relevant files to your assistant. Model calls can include inputs, history and tool results. Review permissions and use sample data first.

[Execution guarantees and upgrades](docs/RUNTIME-AND-GUARANTEES.md) · [Security model](docs/inside/SECURITY-MODEL.md)

## Where you work

Edit `.cern.md` files in your IDE or run `cernanto skill` in a workspace to give your coding assistant the language guide. Use the CLI to deploy and trace calls. In the [web UI](docs/UI.md), open **Trace** to inspect a call or the **Map** to see which agents work together.

### What’s holding up the €1,860 invoice?

The buyer ordered 60 kg of coffee at €28.50 per kilo. All 60 kg arrived, but the supplier billed €31 per kilo. Who can approve the extra €150?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/cernanto-ui-map-invoice-dark.webp" />
  <img src="docs/pictures/cernanto-ui-map-invoice-light.webp" alt="The invoice agent is waiting for Lior’s approval in the simulated chat." width="840" />
</picture>

The desk waits for Lior. In the [recorded sandbox run](docs/write/THE-MAP.md), it posted the €1,860 bill as `AP-3004` after he approved it. This example uses simulated services and scripted model replies.

[Run the invoice notebook](agents/examples/notebooks/invoice-approval.md#4-an-invoice-that-does-not-match). Your entry ID can differ. Run the `ledgerEntries` cell, find invoice `HK-77812` and compare its entry ID with the one in the desk’s reply.

### Decision models

Use `cernanto/decision` to classify or rank, `cernanto/llm` to read or write text and `cernanto/search` for research. A decision can use a language model or a decision model such as Jev. [Decision models, certainty and provider settings](docs/HOW-IT-WORKS.md#decision-models-jev-and-llms)

<a id="no-catalog-decides-what-you-can-reach"></a>

### Connect to services beyond the catalog

Connect an existing service through [OpenAPI, MCP or npm](docs/write/OPENAPI-AND-MCP.md). Use the same typed interface in each workspace and choose a provider for each one. [See the invoice desk with Gmail, Slack and PostgreSQL](agents/examples/workflows/PROVIDERS.md#invoice-approval).

## Examples

- [Welcome](agents/notebooks/index.md) walks through the counter. [Examples](agents/examples/notebooks/index.md) includes approvals, retries, loop investigations and calls to real services.
- [Business solutions](agents/solutions/notebooks/index.md) use simulated companies. [Replay 1,000 advertising campaigns](agents/solutions/notebooks/campaign-optimization.md) and see which 400 proposed budgets change when you edit one instruction. Try [returns and warranty](agents/solutions/notebooks/returns.md), [commercial lease audits](https://cernanto.com/solutions/lease-recovery) or [supplier invoices](https://cernanto.com/solutions/supplier-invoices).
- [Browse by problem](https://cernanto.com/notebooks#workflows) or [explore the examples in the repository](agents/README.md).

## Comparing Cernanto

Pick a process your team runs today. Who chooses the next action? What survives a crash? Compare the work it would take to move that process to each platform.

- Compare [enterprise agent platforms](https://cernanto.com/comparisons/enterprise-agents) including IBM watsonx Orchestrate, Salesforce Agentforce, Microsoft Copilot Studio, UiPath and Camunda.
- Compare [agent frameworks](https://cernanto.com/comparisons/agent-frameworks) such as LangGraph, CrewAI and agent SDKs, or see how [durable execution](https://cernanto.com/comparisons/durable-execution) works in Temporal, Inngest and Restate.
- Explore [workflow automation](https://cernanto.com/comparisons/workflow-automation) with n8n, Zapier and Make, or [specification-driven development](https://cernanto.com/comparisons/spec-driven-development) with Spec Kit and Kiro.

[Compare with Python or TypeScript](docs/COMPARISONS.md) · [Review the measured runs](https://cernanto.com/comparisons)

## Where it runs

Start on your laptop. The same tested package can run on your servers or in a cloud account you manage. Configure connections, credentials and storage for the destination. [From laptop to production](docs/run/FROM-LAPTOP-TO-SERVERS.md) · [Operating guide](docs/RUNNING-A-PLANE.md)

## License

You keep your English source, generated application code, tests and traces. Moving to another runtime requires replacing the Cernanto services your agent uses.

The language and package formats, CLI, documentation and examples use **Apache 2.0**. The compiler, runtime, web UI and platform are source-available under **BSL 1.1**. You can run your own agents in production for free at any scale. Infrastructure and model costs still apply. The grant restricts paid competitive offerings, including hosted and embedded products.

[License by folder](LICENSE) · [Production use and commercial licensing](docs/RUNTIME-AND-GUARANTEES.md#applications-and-platform-services)

## Documentation

[All guides](docs/README.md) · [Writing agents](docs/WRITING-AGENTS.md) · [Loop agents](docs/write/LOOP-AGENTS.md) · [Testing](docs/write/TESTING.md) · [Notebooks](docs/write/NOTEBOOKS.md) · [FAQ](docs/FAQ.md)

## Contributing

Share an agent in [Discussions](https://github.com/Cernanto/cernanto/discussions) or [report a problem](https://github.com/Cernanto/cernanto/issues) with the smallest source that reproduces it. See the [contributing guide](https://github.com/Cernanto/cernanto/blob/main/.github/CONTRIBUTING.md) for proposals, patches and the contributor agreement.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
