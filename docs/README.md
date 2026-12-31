# Cernanto documentation

[Project README](../README.md) · [Website](https://cernanto.com) · [Discussions](https://github.com/cernanto/cernanto/discussions)

Cernanto is a new programming language whose sources are plain English. The guides are grouped below: start here, write agents, how it works inside, and run a plane.

## Start here

- [Quickstart](../README.md#quickstart): install Cernanto and try the counter in your terminal or browser.
- [How it works](HOW-IT-WORKS.md): English to TypeScript, contracts, typed model calls, tests and integrations.
- [Why Cernanto](WHY-CERNANTO.md): the maintained source, compiled procedures and design rationale.
- [Comparisons](COMPARISONS.md): LangGraph, CrewAI, Mastra, n8n, Temporal, other tools and existing Python or TypeScript code.
- [The web UI](UI.md): call an agent from a form, follow the conversation in Trace, edit connections on the Map or work through a notebook.
- [Notebooks](write/NOTEBOOKS.md): run your first agent, reproduce a bug and share the steps as a Markdown file in Git.
- [FAQ](FAQ.md): fit, costs, model access, local models and data.
- [Examples](../agents/README.md): start with Welcome or pick a runnable recipe.

## Write agents

- [Writing agents](WRITING-AGENTS.md): the language, dependencies, tests and development loop.
- [The skill your coding assistant reads](../cli/skills/cernanto/SKILL.md): the rules a coding assistant follows when it writes, deploys and changes an agent.
- [Choosing an agent type](write/AGENT-TYPES.md): how your choice affects memory, scaling, recovery and deployment.
- [When to use a loop agent](write/LOOP-AGENTS.md): compare two IT tickets, automate the known steps and delegate a read-only investigation through a typed function.
- [Interfaces](write/INTERFACES.md): define a shared contract and switch providers with one setting.
- [Judgments](write/JUDGMENTS.md): typed questions to a model or a decision engine, and when a rule in code fits better.
- [What a model sees](write/WHAT-A-MODEL-SEES.md): see what the code sends to the model and why each judgment uses only that context.
- [OpenAPI and MCP](write/OPENAPI-AND-MCP.md): call an API or an MCP server through typed functions that the compiler checks and tests live.
- [Agents as MCP servers and APIs](write/MCP-AND-API.md): call any deployed agent from your coding assistant over MCP or from an app over HTTP. Each agent has an OpenAPI document. You don’t need to write a server.
- [Connect your agent to an AI assistant](write/CONNECT-MCP.md): choose your MCP client, connect to an agent or a namespace, and check which tools the client can see.
- [Serving an API](write/SERVING-AN-API.md): give an agent your OpenAPI document and call its operations at the agent's address.
- [Accounts and sign-ins](write/ACCOUNTS-AND-SIGN-INS.md): see when a call asks for an API key or browser sign-in and how to use multiple accounts.
- [Settings and files](write/SETTINGS-AND-FILES.md): decide what belongs in the source, a file or a setting and how to change each one.
- [Waiting for people, events and time](write/WAITING.md): an approval, an event or a timer written as a sentence and kept across a crash.
- [The webhook relay](write/WEBHOOK-RELAY.md): a provider's webhooks with one grant, and no public address, certificate or open port.
- [Testing](write/TESTING.md): see how a second session writes tests from the source, how they run against live services and how to specify your own cases.
- [The Map](write/THE-MAP.md): see how running agents connect, follow a call and edit dependencies on one screen.
- [Search and the registry](write/SEARCH-AND-REGISTRY.md): find what an agent can use in npm, the MCP Registry, OpenAPI directories and the registry, and publish your own.
- [Examples on real services](../agents/examples/connections/README.md): each way to reach a service, through OpenAPI, MCP or npm, with a key or a sign-in.
- [The email and chat interfaces](../agents/README.md#the-two-interfaces): the two contracts a workflow reaches people through, whichever provider serves them.

## How it works inside

- [Inside a compile](inside/INSIDE-A-COMPILE.md): see how incremental compilation reuses code and tests after an edit and how triage handles a failed live test.
- [Contracts](inside/CONTRACTS.md): see how Cernanto derives a contract from code, when it keeps the contract and which changes trigger a recompile of callers.
- [The package](inside/THE-PACKAGE.md): the one file that holds an agent's source, code, tests, contract and pins.
- [A call is a function call](inside/A-CALL-IS-A-FUNCTION-CALL.md): an `await` in the compiled code becomes a call between processes, recorded on both sides.
- [The journal and snapshots](inside/JOURNAL-AND-SNAPSHOTS.md): see what the journal records, how a call resumes after a crash and when a snapshot helps.
- [Versions side by side](inside/VERSIONS-SIDE-BY-SIDE.md): a new version takes new calls while the old one finishes its own.
- [The store](inside/THE-STORE.md): use files and SQLite on a laptop or DynamoDB and S3 on servers without changing the agent's source.
- [The security model](inside/SECURITY-MODEL.md): the steps fixed at the compile, the accounts kept apart, and what a judgment can decide.
- [The platform in its own language](inside/PLATFORM-IN-ITS-OWN-LANGUAGE.md): the compiler, the controller and the plane's API as sources you can read.
- [Platform source](../cernanto/): the compiler and the controller, written in Cernanto.

## Run a plane

- [Runtime, setup and guarantees](RUNTIME-AND-GUARANTEES.md): local setup, recovery, state across versions, data flow and licensing.
- [Running a plane on servers](RUNNING-A-PLANE.md): install and operate on your own Linux servers.
- [Several servers](run/SEVERAL-SERVERS.md): see where copies run and how agents recover on other servers after a failure.
- [From your laptop to your servers](run/FROM-LAPTOP-TO-SERVERS.md): use contexts and tokens to deploy a tested package to your servers without recompiling it.
- [How a release is installed](run/HOW-A-RELEASE-IS-INSTALLED.md): the two npm packages, the platform from the registry, and how each piece is checked.
- [Namespaces](NAMESPACES.md): staging beside production on one plane, or a copy for each engineer or team, under the same agent ids.
- [Git](run/GIT.md): keep a namespace in a Git repository and deploy by pulling changes or following a branch automatically.
- [Watching and debugging](run/WATCHING-AND-DEBUGGING.md): check an agent's costs and follow a call step by step in the CLI or web UI.
- [Traces](run/TRACES.md): compare the three trace settings, what the runtime records automatically and the debug output from compiled code.
- [The cli's commands](run/CLI.md): every command, argument and option, generated from the cli.

## Review Cernanto for a company

A reading path for a risk, security or operations review, in this order:

1. [What it has for observability, governance and audit](FAQ.md#what-does-it-have-for-observability-governance-and-audit): what gets traced, what the compiler checks and what an auditor can review.
2. [The security model](inside/SECURITY-MODEL.md): what the code can reach, where the keys are, what leaves your machines and where it stops.
3. [Guarantees and limits](RUNTIME-AND-GUARANTEES.md#guarantees-and-limits): what recovery covers, and what it leaves to you.
4. [Running a plane on servers](RUNNING-A-PLANE.md): who runs as what, who reaches the plane from outside, and what to expect.
5. [Traces](run/TRACES.md): the three settings, what is recorded and for how long.
6. [Stopping a call or an agent](run/WATCHING-AND-DEBUGGING.md#start-over-or-stop): cancel a call, delete an agent, and no hold.

## Tutorials

- [Welcome](../agents/notebooks/index.md): run `cernanto ui` and choose **Notebooks → Welcome** in `default`. Try the counter, recover it after a crash or change one sentence in a copy.
- [Example notebooks](../agents/examples/notebooks/index.md): choose a lesson by what it needs. Open **Notebooks → Examples** in the examples namespace to run one.
- [Solution notebooks](../agents/solutions/notebooks/index.md): play the buyer, send a document or interrupt a payment in a simulated business process.
- [Helpdesk tutorial](../agents/examples/notebooks/helpdesk.md): use your handbook, add a chat bot and change its policy.
- [Support follow-up tutorial](../agents/examples/notebooks/support-follow-up.md): route a ticket, wait, interrupt, recover and connect Slack or Jira.

## Contribute

Read the [public contributing guide](https://github.com/Cernanto/cernanto/blob/main/.github/CONTRIBUTING.md), share an agent in [Discussions](https://github.com/cernanto/cernanto/discussions), or open an [issue](https://github.com/cernanto/cernanto/issues) with a source that reproduces the problem.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
