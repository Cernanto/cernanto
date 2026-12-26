# Frequently asked questions

[Documentation](README.md) · [Project README](../README.md)

## What is Cernanto?

A natural-language programming language and a durable runtime for AI agents and workflow automation. Each agent is a Markdown file in plain English; the compiler turns it into typed, tested TypeScript, and the runtime runs it with durable execution on a laptop or on your own servers.

## Is it an AI agent framework or a workflow engine?

It covers the ground of both, as a language. Like a multi-agent framework, it gives you agents that call each other, use tools, keep memory and wait for a person, the human-in-the-loop step. Like a durable workflow engine, it journals every call and timer and resumes after a crash. There is no SDK to import and no orchestration code to write: the agents are written in English, and the compiler writes the code between them.

## Is it a low-code or no-code tool?

Cernanto is a programming language. You write what the agent should do in English, in a `.cern.md` file. You can edit that file in your IDE or in the browser. The compiler turns your instructions into TypeScript and tests the result.

## Do I need programming experience?

You can start with the [Welcome notebook](../agents/notebooks/index.md) and run an agent one step at a time. After someone sets up the runtime, you can do this in a browser. To change a rule, you need to be able to say exactly what should happen. If a purchase requires approval above €500, should the agent ask at exactly €500? Try €500 and €501 and compare the answers.

## Is there a UI?

Yes. Run `cernanto ui` to open it. In [Agents](UI.md#an-agents-tabs), fill in a form and read the call as a conversation in Trace. Edit the English in Source. On [the Map](write/THE-MAP.md), draw a connection to add a dependency and watch calls travel along it. Each block represents a whole agent. The agent’s source describes its steps.

## Can I use only my IDE and the CLI?

Yes. Write the English yourself or work directly with a coding assistant such as Claude Code. Use `cernanto compile` to check a change, `cernanto deploy` to deploy it, `cernanto call` to run it and `cernanto trace` to investigate the answer. You can keep the source and package in Git and run the [CLI](run/CLI.md) in a pipeline. `cernanto dev` leaves the browser closed.

## What can I do with a notebook?

A [notebook](write/NOTEBOOKS.md) is Markdown with runnable Cernanto commands. Reproduce a bug, vary an input, walk a colleague through a decision or keep the checks you run after a deploy. Git can keep the steps and sample inputs alongside the agent. A shared file opens without running anything. Each call you run acts on the selected namespace. [The notebooks page](https://cernanto.com/notebooks) shows some of them at work.

## Is it an alternative to n8n, Zapier, Make or Power Automate?

Yes, when you want to maintain the procedure as English and run it on your own machines. Cernanto compiles the English to code, tests it and provides durable execution. You work on it in a terminal, with git and your coding assistant, or in the plane's [web UI](UI.md), which writes and deploys a source and draws every agent and what it uses on one screen. It is installed from a terminal, and it has no canvas of steps, no catalog of ready-made connections and no hosted service, so a visual tool may be the better fit when you want those. It can also stand beside the tool you have, called from one HTTP step. [Comparing with n8n, Make, Zapier or Power Automate](COMPARISONS.md#comparing-with-n8n-make-zapier-or-power-automate) explains the tradeoffs.

## Is there a connector for my service?

You do not need one from us. If the service has an npm package, an OpenAPI document or an MCP server, name it on a `Uses:` line of your agent and say the work; the compile writes the integration and tests it on the real service. `cernanto search <service>` finds what to name. The examples under [`examples/connections/`](../agents/examples/connections/README.md) show each way, among them Slack, Gmail, Postgres, Stripe, HubSpot and Jira. [Search and the registry](write/SEARCH-AND-REGISTRY.md) follows one such line to its code, and [the solutions' systems](https://cernanto.com/solutions#systems) list what the business examples connect.

## Is it an alternative to Temporal, Inngest or Restate?

Yes, when you would rather keep plain English than the workflow code. The guarantee is the same kind, durable execution: what is often called a checkpoint at every step is the journal here, and a crashed process resumes from it. With a workflow engine you write and maintain the workflow code; here the compiler writes it from the source, checks its determinism and tests it live. [The next stop](COMPARISONS.md#the-next-stop-temporal-inngest-restate-or-aws-step-functions) has the whole comparison.

## How is it different from LangChain, LangGraph, CrewAI or an agent SDK?

Many frameworks let you combine predefined workflows with model-driven agents. In Cernanto you maintain the procedure in English. The compiler generates and tests code. The program can call a loop through an ordinary typed function when it needs an investigation. [Compare the programming models](COMPARISONS.md#coming-from-an-agent-framework-langgraph-crewai-mastra-or-an-agent-sdk)

## Can my coding assistant write Cernanto agents?

Yes. `cernanto skill` installs the language's skill for Claude Code, Codex and any assistant that reads Agent Skills. Then ask for the agent in a sentence: the assistant writes the agent, deploys it, reads what the compile read and the trace, and fixes the words. See [Use your coding assistant](RUNTIME-AND-GUARANTEES.md#use-your-coding-assistant) for the workspace and global installation paths, and [the skill's page](https://cernanto.com/docs/skill) for what the guide tells an assistant.

## Is it open source?

The source is open: you can read it, change it and run it in production at any scale, free. The language surface, the cli, the examples and the interfaces are open source under Apache 2.0. The compiler, the runtime, the web UI and the platform are under BSL 1.1, and every release becomes Apache 2.0 four years after it ships. Until then one use is reserved: a paid product that offers its customers an agent or workflow platform based on Cernanto, hosted or embedded, takes a commercial license. It limits nobody who runs their own agents. It is self-hosted, and [License](RUNTIME-AND-GUARANTEES.md#license) has the map. [The License page](https://cernanto.com/license) says the same with examples.

## Do I need an API key, and what does it cost?

On your own machine, no. [A local model with Ollama](RUNTIME-AND-GUARANTEES.md#a-local-model-with-ollama) needs neither a subscription nor a key. With a hosted assistant, a compile and an agent's judgments run on the coding assistant you are already signed in to, Claude Code, Codex, Antigravity or Grok Build, with your own Claude, ChatGPT, Google AI or Grok subscription and under its provider's terms; the provider's tool uses that sign-in where it lies, and Cernanto never reads or keeps it. An API key works instead: [the coding assistant's own](RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services), or [a model API](RUNTIME-AND-GUARANTEES.md#use-a-model-api) such as OpenAI, Anthropic, Google, OpenRouter or your own server, with no coding assistant installed. A plane on servers always runs on a key. Cernanto itself is free on your own machines, with no fee per call or per task. A [decision model](HOW-IT-WORKS.md#decision-models-jev-and-llms) such as Jev, when you point the plane at one, answers on its own key, and an agent that reaches a service asks for its own account, such as a Slack bot token, on the first call that needs it.

## Can I use Cernanto in a commercial application?

Yes, provided the application is not a competitive offering as defined in the Additional Use Grant. The grant expressly says that using Cernanto as an internal implementation component does not, by itself, make an application competitive. An expense service or support assistant is assessed by the platform capabilities it offers customers, including within a larger Product. Writing the agents for customers does not by itself exempt an offering of platform execution or management capabilities. [The license examples](RUNTIME-AND-GUARANTEES.md#applications-and-platform-services) explain the distinction, and [When do I need a commercial license?](https://cernanto.com/license#selling) shows four cases.

## Can I offer a Cernanto platform to other organizations?

A separate license is needed for a competitive offering: a Product offered to third parties on a paid basis that significantly overlaps the Licensed Work's agent or workflow platform capabilities. This covers hosted or managed services, including services operated in customers' own cloud accounts, and software customers operate themselves. Including the engine, or requiring it to be accessed or downloaded for the Product to operate, is embedded use. There is no small-company revenue exception. [The engine license](../cernanto/LICENSE) defines the scope.

Products not provided on a paid basis are not competitive. A Product that was non-competing when first made generally available does not become competing merely because Cernanto adds capabilities. Changes to that Product's own features or pricing must still be assessed against the grant.

## Does every paid integration need a separate license?

No. Being paid and using Cernanto is not enough by itself: the Product must also meet the hosted-or-embedded and significant-overlap conditions. An editor integration or general-purpose infrastructure tool does not automatically become a competing agent platform.

The grant expressly permits assistance with a customer's own permitted use without that assistance, by itself, becoming a competitive offering. A Product offered with those services is still assessed under the grant, wherever it runs and regardless of the number of customers. A Product that supplies substantial agent-authoring, compilation, deployment, execution or management functionality needs closer assessment.

## What if a hosted platform charges only for compute?

It is paid if its provider charges for infrastructure or usage required to use the platform as offered, including compute or model usage. The grant also includes support covering the Product and charges bundled into a broader offering. A separate platform fee is not required. Being paid alone does not establish significant overlap with Cernanto's platform capabilities.

Your independent cloud or model bill for your own deployment is not a charge by another Product's provider. General-purpose infrastructure is not automatically an agent-platform competitor because a customer installs Cernanto on it. These answers summarize the rules in [the engine license](../cernanto/LICENSE); they do not add new restrictions.

## How do I know the code does what my source says?

The compiler ships no code that fails its tests. A second session writes them from the source and the contract without seeing the code, and they run live: against the deployed agent, the other agents it uses, its npm packages and the real service, on a test account where the agent must act. A `Mocks:` line under `## Tests` replaces the one dependency a test must not really call, and the deploy says which way an agent was proven. That is strong evidence and not a proof: two sessions can share a misunderstanding of the source, so read the trace of a real call, and pin a case in a testing sentence when it matters. [Tests](WRITING-AGENTS.md#tests) and [Guarantees and limits](RUNTIME-AND-GUARANTEES.md#guarantees-and-limits) have the rest.

## Does it work with local models?

Yes. On Apple Silicon, we recommend **Inkling 2 Mini 26B DFlash 2** with `minimal` reasoning effort and a 262,144-token context. [The setup with Ollama](RUNTIME-AND-GUARANTEES.md#a-local-model-with-ollama) shows how to run it without a subscription or API key and verify the active context during a compile. Another local server, such as vLLM or LM Studio, is [a model API](RUNTIME-AND-GUARANTEES.md#use-a-model-api) with its own address.

By default, decisions use the configured language model. You can also [configure a compatible decision endpoint](HOW-IT-WORKS.md#configuring-a-compatible-decision-endpoint) separately.

## Is a model called at run time?

A compiled agent can run without any model calls. When a step needs a judgment, the code sends a model a specific question. Dependencies can also ask a model. For example, a compiled IT desk can ask a loop to investigate an unfamiliar service failure. Each loop call uses a coding assistant to choose the steps, which costs model usage even if the answer is simple.

## Can an agent act on its own?

A compiled agent follows the procedure in its code. A model's answer can influence which branch it takes. A loop can choose among the tools it was given, including tools that write or pay. For a refund, give the loop read-only access and have compiled code check eligibility, amount and approval before calling the payment service. [The security model](inside/SECURITY-MODEL.md#recorded-an-invoice-the-desk-could-not-approve-by-itself) and [Safety](https://cernanto.com/safety) show the check that stops a wrong action.

## When should I use a loop agent?

For customer support, define the permitted topics, questions and escalation rules in code. Ask a model to classify a message if necessary. A good first loop is an internal investigation for an engineer, with read-only tools and a checkable result. [Compare two IT tickets](write/LOOP-AGENTS.md#two-tickets-at-the-same-it-desk).

## Can I combine a loop with compiled agents?

Yes. A task can call a named function on a loop, receive a checked result or a failure, and continue in code. The loop can call the agents its source grants. The runtime checks the shape of each answer. Your code still needs to check any facts that authorize an action.

## Can I turn a loop into a compiled task?

Yes, for a compatible source. Change `Type: loop` to `Type: task` and deploy again. The compiler writes and tests code against the existing contract. Callers can stay the same. Change it back and redeploy to return to a model choosing steps. Loop tests are currently kept as source and do not run. [Try the switch](write/LOOP-AGENTS.md#switch-between-a-loop-and-a-task).

## What happens when a model isn't sure?

The code is told. A judgment the case doesn't settle fails as inconclusive, an error the code handles, usually by handing the case to a person. Every decision but a rank also takes a `certainty`: on an engine that answers in probabilities, such as Jev, a yes must reach it, 0.7 unless set, a no must fall to one minus it, and anything between is inconclusive. [Judgments](write/JUDGMENTS.md#how-a-judgment-runs) has the details.

## Does my data leave my machine?

For data residency, the plane and its store run on your own machines: a laptop, or servers in the account and region you chose. What leaves them is this. During a compile, the source, the contracts and the files it names go to your coding assistant. At runtime a judgment sends its context to the chosen model. A loop can also send the assistant its instructions, inputs, tool descriptions, results and conversation history. Your agents contact the services you grant. A webhook delivery crosses the relay on its way to you.

The plane's web UI adds four reads that your browser makes itself, each of a public list and with nothing of the plane in it: the Cernanto registry's packages, npm's search and the MCP Registry's with the words typed into a source's `Uses` field, and a directory of public OpenAPI documents, read whole. The plane looks up one thing by itself: the picture that stands for an npm package, an MCP server or an OpenAPI document that a source names or a search finds, asked for by the name of the package or of its site. [What the browser asks outside the plane](UI.md#what-the-browser-asks-outside-the-plane) names who is asked.

## How is a plane secured, and who can reach it?

It is software you run on your own machines, so the boundary is your own network and cloud account. On servers the host job alone runs as root: every agent runs as one unprivileged user with no capability, and nothing an agent can write is run or trusted by root. The copies listen on the servers' private addresses, admitted among the plane's servers alone. From outside, the plane takes a request only with an operator token, minted by name with `cernanto token create` and revoked by name, each with an operator's rights, and TLS is the front you put before it. The plane's web UI sends no token, so it works on the plane's own machine, or through a tunnel to it. The whole configuration is secret, and no trace carries a setting. These are mechanisms to weigh against your own requirements, not a security approval. [Running a plane](RUNNING-A-PLANE.md) has the server's rules.

## What does it have for observability, governance and audit?

Observability comes with the runtime, with nothing to add to an agent's source: calls, judgments and failures are traced under the agent they belong to, `cernanto trace` reads a request back as a conversation, and `cernanto ls` lists each of your agents with its calls, CPU, memory and model tokens; the plane's [web UI](UI.md) shows the same in a browser. What is stored of an agent's calls is its own setting, `cernanto traces <agent> on|debug|off`: your agents start at `on`, `debug` adds the debug lines the compiled code writes, `off` stores nothing, and the platform's agents, the ones a release installs, stand at `off` unless you set them, the compiler, the language-model agent and the decision agents aside. Governance is in the compile: generated code reaches only what its source names, since an import of anything else fails a gate, a model answers a typed question and cannot act, and credentials are held by the plane, connected once by an operator and never written in an agent's source. For an audit, the package holds the source, the code, the tests and the model that wrote the code. The traces are for observing and are not a complete audit trail: they are kept for seven days at most, and under heavy load the oldest records are dropped and counted, so a record you must keep is one you copy out, as `cernanto trace -o json` prints it. [Watching the plane](RUNTIME-AND-GUARANTEES.md#watching-the-plane) and [What an enterprise needs](WHY-CERNANTO.md#what-an-enterprise-needs) have the rest. [Ten questions a review asks](https://cernanto.com/comparisons/enterprise-agents#checklist) answers each with what stands today and where it stops.

## Can I stop a call or an agent?

Yes, each in one way. `cernanto cancel <call-id>` ends one call: the agent stops it at its next step, and a running call's menu in the web UI has **Cancel**. `cernanto delete <agent-id>` removes an agent from the plane, and the agents that depend on it block the delete unless you force it. There is no hold: nothing pauses an agent and keeps it deployed. A delete also removes the agent's memory and the records of its calls, and a new deploy of its package starts it empty. [Start over, or stop](run/WATCHING-AND-DEBUGGING.md#start-over-or-stop) has the commands, and [Can we stop it at once?](https://cernanto.com/comparisons/enterprise-agents#can-we-stop-it-at-once) is the same question as a reviewer asks it.

## How do I see what my agents cost?

`cernanto ls` lists each of your agents with the tokens of the model requests made for it, and their price where the provider reports one, beside its calls, its CPU and its memory. `cernanto trace` shows the model calls of one request. A compiled agent asks a model only where its source asks for a judgment, so the figure follows the judgments and not the length of the procedure. [Watching the plane](RUNTIME-AND-GUARANTEES.md#watching-the-plane) explains each column.

## What does an install download, and from where?

Two packages from npm, the cli (`cernanto`) and the runtime (`@cernanto/runtime`), which are the programs written by hand. The platform's agents are packages of the Cernanto registry, like any agent's: the runtime carries the list of them for its version, each named by its digest, each package pulled is held to that list, and a machine pulls the ones that fit it. A server's install also takes the release's own Node from nodejs.org, held to its checksums. A closed network names a mirror of each host. [Install the release](RUNNING-A-PLANE.md#install-the-release) has the commands, and [How a release is installed](run/HOW-A-RELEASE-IS-INSTALLED.md) follows the whole road.

## What does the local plane take on a laptop?

The local plane is the whole self-hosted platform on one machine: the router, the plane's API, the controller, the compiler and the rest, about fifteen resident agents, each a Node process. On a fresh plane of release 0.9.2 we measured those processes at 2.7 to 3.2 GB of memory summed as resident memory, and 1.9 to 2.4 GB with the pages they share counted once. A task of your own parks when idle and takes nothing at rest, while a service and a job keep their copies up. `cernanto ls` shows what each agent's copies use ([What each column says](run/WATCHING-AND-DEBUGGING.md#what-each-column-says)).

## What do I keep if I stop using Cernanto?

The package: your source, the TypeScript the compile wrote, its tests and its typed contract, in one plain tar file committed beside the source ([The package](inside/THE-PACKAGE.md)). The TypeScript and the tests are yours to take, and the tests are standard `node:test` files. To run the code elsewhere, you replace what the plane gives it: each call to another agent goes through a module the plane writes for the package (`./agents/*.js`), and so does each OpenAPI or MCP operation, while the journal and the replay belong to the runtime ([A call is a function call](inside/A-CALL-IS-A-FUNCTION-CALL.md)). A review of lock-in asks about the model provider too: it is one setting, the plane's coding assistant, and the steps of a compiled agent that ask for no judgment need no model ([Coding assistants, model access and local services](RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services)).

## Does it run on more than one server?

Yes, for capacity and for high availability. The same host job runs on each server over one store the servers share, DynamoDB and S3 in your own account. A controller places every agent's copies on the servers by their measured load, each call is sent to a live copy found by the copies' records, and a dead server's agents come back on the others from their journals. A server runs the host job as a systemd unit, and the agents as plain processes. A laptop runs the same platform on one machine. [Where it runs](RUNTIME-AND-GUARANTEES.md#where-it-runs), [Running a plane](RUNNING-A-PLANE.md) and [Several servers](run/SEVERAL-SERVERS.md) have the whole shape.

## Can staging and production share one plane?

Yes. A plane holds its agents in namespaces: the same project stands in each under the same ids, with its own settings, logins, memory and traces, and an agent reaches its own namespace and the built-in agents alone. `cernanto deploy -n staging <id>` lands a copy, `-n` on any command acts in it, and `cernanto ls -A` lists every namespace. You need none of it to begin: a command that names no namespace acts in `default`. A namespace is a name, with no quota and no permission of its own, so it keeps copies apart by mistake and not by force. [Run staging beside production with namespaces](NAMESPACES.md) has the rules.

## What happens to running calls when I deploy a new version?

Versioning is the runtime's work, and you write nothing for the calls in flight. A task's new version starts beside the old one and takes the new calls, and the old one takes no new call and stays up to finish the ones it holds. A service is replaced: its new version starts with fresh memory, and its waiting calls start again. Agents that call the changed one keep running when its contract held. [Deploying over running work](RUNTIME-AND-GUARANTEES.md#deploying-over-running-work) has each kind and the limits, and [Versions side by side](inside/VERSIONS-SIDE-BY-SIDE.md) follows one deploy.

## What is it for, and what is it not for?

It is for the logic layer, programs that act: services, integrations, workflows, schedulers and data movement, such as a support desk, an approval chain, a refund API or an assistant over your documents. Kernels, games and numerics ask for something else, and so does anyone who wants a visual editor with nothing to install.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
