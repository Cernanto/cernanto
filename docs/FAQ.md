# Frequently asked questions

[Documentation](README.md) · [Project README](../README.md)

## What is Cernanto?

Cernanto is a programming language and runtime for agents and workflows. You write a Markdown file in plain English. A task compiles to TypeScript and normally runs live tests. A loop lets a coding assistant choose the steps at runtime. See [Choosing an agent type](write/AGENT-TYPES.md) for the available types.

## Is it an AI agent framework or a workflow engine?

Cernanto is a programming language with features of both. As in a multi-agent framework, agents can call each other, use tools, keep state and wait for human approval. For durable execution, the runtime records calls and timers in a journal so work can resume after a crash. You describe how the agents work together in English. There's no SDK to import or orchestration code to write. The compiler generates that code for you.

## Is it a low-code or no-code tool?

Cernanto is a programming language. You write what the agent should do in English, in a `.cern.md` file. You can edit that file in your IDE or in the browser. For an ordinary task the compiler generates TypeScript and tests the result.

## Do I need programming experience?

You can start with the [Welcome notebook](../agents/notebooks/index.md) and run an agent one step at a time. After someone sets up the runtime, you can do this in a browser. To change a rule, you need to be able to say exactly what should happen. If a purchase requires approval above €500, should the agent ask at exactly €500? Try €500 and €501 and compare the answers.

## Is there a UI?

Yes. Run `cernanto ui` to open it. In [Agents](UI.md#an-agents-tabs), fill in a form and read the call as a conversation in Trace. Edit the English in Source. On [the Map](write/THE-MAP.md), draw a connection to add a dependency and watch calls travel along it. Each block represents a whole agent. The agent’s source describes its steps.

## Can I use only my IDE and the CLI?

Yes. Write the English yourself or work directly with a coding assistant such as Claude Code. Use `cernanto compile` to check a change, `cernanto deploy` to deploy it, `cernanto call` to run it and `cernanto trace` to investigate the answer. You can keep the source and package in Git and run the [CLI](run/CLI.md) in a pipeline. `cernanto dev` leaves the browser closed.

## What can I do with a notebook?

A [notebook](write/NOTEBOOKS.md) is Markdown with runnable Cernanto commands. Reproduce a bug, vary an input, walk a colleague through a decision or keep the checks you run after a deploy. Git can keep the steps and sample inputs alongside the agent. A shared file opens without running anything. Each call you run acts on the selected namespace. [The notebooks page](https://cernanto.com/notebooks) shows some of them at work.

## Is it an alternative to n8n, Zapier, Make or Power Automate?

Yes, if you want to maintain the workflow in English and run it on your own machines. Cernanto compiles the English to code, tests it and provides durable execution. Install it from a terminal. You can work with Git and your coding assistant or use the [web UI](UI.md) to edit and deploy agents and see how they connect. Cernanto doesn't offer a visual canvas of steps, a catalog of ready-made connections or a hosted service. If you need those, a visual tool may suit you better. You can also keep your current workflow and call Cernanto from one HTTP step. [Comparing with n8n, Make, Zapier or Power Automate](COMPARISONS.md#comparing-with-n8n-make-zapier-or-power-automate) explains the tradeoffs.

## Is there a connector for my service?

You don't need a Cernanto-specific connector. Run `cernanto search <service>` to look for an npm package, an OpenAPI document or an MCP server. If the service offers one, name it on a `Uses:` line and describe what the agent should do. The compiler writes the integration and tests it against the live service.

The examples under [`examples/connections/`](../agents/examples/connections/README.md) cover all three options and include Slack, Gmail, Postgres, Stripe, HubSpot and Jira. [Search and the registry](write/SEARCH-AND-REGISTRY.md) follows one such line from the search result to the code. See [which systems the business examples use](https://cernanto.com/solutions#systems).

## Is it an alternative to Temporal, Inngest or Restate?

Yes, if you want durable execution and prefer to maintain your workflow in plain English. Cernanto's journal records completed steps so work can resume after a crash. Where a workflow engine asks you to write the workflow code, Cernanto generates it from the English source, checks it for determinism and runs live tests. [The next stop](COMPARISONS.md#the-next-stop-temporal-inngest-restate-or-aws-step-functions) has the whole comparison.

## How is it different from LangChain, LangGraph, CrewAI or an agent SDK?

Many frameworks let you combine predefined workflows with model-driven agents. In Cernanto you maintain the procedure in English. The compiler generates and tests code. The program can call a loop through an ordinary typed function when it needs an investigation. [Compare the programming models](COMPARISONS.md#coming-from-an-agent-framework-langgraph-crewai-mastra-or-an-agent-sdk)

## Can my coding assistant write Cernanto agents?

Yes. `cernanto skill` installs the language's skill for Claude Code, Codex and any assistant that reads Agent Skills. Describe the agent in a sentence. The assistant can write and deploy it, inspect the compiler's inputs and the trace, then revise the English. See [Use your coding assistant](RUNTIME-AND-GUARANTEES.md#use-your-coding-assistant) for the workspace and global installation paths, and [the skill's page](https://cernanto.com/docs/skill) for what the guide tells an assistant.

## Is it open source?

You can read and change the source. The CLI, package-format kit, documentation, examples and interfaces use Apache 2.0. The compiler, runtime, web UI and platform use BSL 1.1, with each version converting to Apache 2.0 after four years. Internal production use is expressly permitted at any scale. A separate license is needed when a paid product offers the licensed work to third parties on a hosted or embedded basis and significantly overlaps the capabilities defined in the grant. See [the license map and examples](RUNTIME-AND-GUARANTEES.md#license) and [the full grant](../cernanto/LICENSE).

## Do I need an API key, and what does it cost?

[A local model with Ollama](RUNTIME-AND-GUARANTEES.md#a-local-model-with-ollama) needs neither a subscription nor an API key. For a hosted service, use a supported provider CLI sign-in or configure an API key. [OpenCode](RUNTIME-AND-GUARANTEES.md#use-a-model-api) also connects to a model API without a provider CLI. Access and billing depend on your provider and plan. The startup check, compilation, judgments and loops can use quota. Live tests can incur service charges. Check `cernanto ls` for model usage reported by the provider.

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

Check the package's verification stamp and read its tests. Workers, interfaces and loops don’t carry a live verification stamp. A deploy with `--no-verify` skips the live check.

For a compiled task, service, job or module, a separate session writes tests from the source and contract without seeing the implementation. By default, the tests use real dependencies except those you replace with `Mocks:`.

The tests and the implementation can both misunderstand the same instruction. Read a real trace and add important cases to [the Tests section](write/TESTING.md).

## Does it work with local models?

Yes. On Apple Silicon, we recommend **Inkling 2 Mini 26B DFlash 2** with `minimal` reasoning effort and a 262,144-token context. [The setup with Ollama](RUNTIME-AND-GUARANTEES.md#a-local-model-with-ollama) shows how to run it without a subscription or API key and verify the active context during a compile. Another local server, such as vLLM or LM Studio, is [a model API](RUNTIME-AND-GUARANTEES.md#use-a-model-api) with its own address.

By default, decisions use the configured language model. You can also [configure a compatible decision endpoint](HOW-IT-WORKS.md#configuring-a-compatible-decision-endpoint) separately.

## Is a model called at run time?

A compiled agent can run without any model calls. When a step needs a judgment, the code sends a model a specific question. Dependencies can also ask a model. For example, a compiled IT desk can ask a loop to investigate an unfamiliar service failure. Each time you call a loop agent, a coding assistant chooses the steps. That uses model tokens even for a simple answer.

## Can an agent act on its own?

A compiled agent follows the procedure in its code. A model's answer can influence which branch it takes. A loop can choose among the tools it was given, including tools that write or pay. For a refund, give the loop read-only access and have compiled code check eligibility, amount and approval before calling the payment service. [The security model](inside/SECURITY-MODEL.md#recorded-an-invoice-the-desk-could-not-approve-by-itself) and [Safety](https://cernanto.com/safety) show the check that stops a wrong action.

## When should I use a loop agent?

For customer support, define the permitted topics, questions and escalation rules in code. Ask a model to classify a message if necessary. A good first loop is an internal investigation for an engineer, with read-only tools and a checkable result. [Compare two IT tickets](write/LOOP-AGENTS.md#two-tickets-at-the-same-it-desk).

## Can I combine a loop with compiled agents?

Yes. A task can call a named function on a loop, receive a checked result or a failure, and continue in code. The loop can call the agents its source grants. The runtime checks the shape of each answer. Your code still needs to check any facts that authorize an action.

## Can I turn a loop into a compiled task?

Yes, for a compatible source. Change `Type: loop` to `Type: task` and deploy again. The compiler writes and tests code against the existing contract. Callers can stay the same. Change it back and redeploy to return to a model choosing steps. Loop tests are currently kept as source and do not run. [Try the switch](write/LOOP-AGENTS.md#switch-between-a-loop-and-a-task).

## What happens when a model isn't sure?

If a judgment is inconclusive, the code gets an error it can handle. One option is to ask a person to decide.

You can set a `certainty` threshold for any decision except a ranking. For engines that return probabilities, such as Jev, the default is 0.7. For a yes-or-no question, the engine uses the probability of yes. With the default threshold, 0.7 or higher means yes, 0.3 or lower means no, and anything in between is inconclusive. See [Judgments](write/JUDGMENTS.md#how-a-judgment-runs).

## Does my data leave my machine?

The plane and its store run on machines you choose. Your configuration and the features you use determine what leaves them. A hosted assistant can receive startup checks, sources, contracts, granted files, attachments, questions and conversations. A loop can also send tool descriptions, results and history.

Installation, search, publishing, Git, webhook delivery, icons, optional web access and your agents' own network requests can contact other services. See [what leaves your machines](inside/SECURITY-MODEL.md#what-leaves-your-machines) and [what the browser sends](UI.md#what-the-browser-asks-outside-the-plane).

## How is a plane secured, and who can reach it?

On servers, the host job runs as root and other agents share an unprivileged user. Restrict network access, terminate TLS at your front end and give each operator a separate token. Operator rights cover all namespaces. The web UI works locally or through a tunnel. Configuration calls hide marked values in traces, but application logs and debug lines can expose them. See [the security model and its limits](inside/SECURITY-MODEL.md#where-it-stops) and [server setup](RUNNING-A-PLANE.md).

## What does it have for observability, governance and audit?

Use `cernanto ls` for calls and resource usage and `cernanto trace` to follow a call. Set tracing per agent with `cernanto traces`. Most platform agents start with tracing off. The compiler, language-model agent, decision implementations and coding assistant modules default to on. See [trace settings](run/TRACES.md#on-debug-or-off) for verification runs, retention and exceptions.

Export any evidence you need to keep. Traces can expire, and the runtime can drop them under load.

A package lets you review its source, contract, dependencies and, where generated, implementation, tests and model information. Import checks limit dependencies. Permitted filesystem, command and network access still depend on the agent type and host. Keep credentials in accounts or secret settings. See [the review checklist](https://cernanto.com/comparisons/enterprise-agents#checklist).

## Can I stop a call or an agent?

Use `cernanto cancel <call-id>` or **Cancel** in the call menu. A confirmed cancellation stops runtime waits and prevents new durable work in that call. If the CLI cannot confirm cancellation, check the trace. The call may have ended or its copy may be unavailable. Already submitted requests can still take effect.

`cernanto delete <agent-id>` removes the agent, its memory and call records. Dependencies block deletion unless you force it. Redeploying starts a new life. See [Start over, or stop](run/WATCHING-AND-DEBUGGING.md#start-over-or-stop).

## How do I see what my agents cost?

`cernanto ls` shows each agent's token usage and the cost when the model provider reports it, alongside calls, CPU and memory use. To see the model calls for one request, use `cernanto trace`. For a compiled agent, model usage depends on which steps need a judgment. A long procedure can run without a model call. [Watching the plane](RUNTIME-AND-GUARANTEES.md#watching-the-plane) explains each column.

## What does an install download, and from where?

The installer downloads two packages from npm, the CLI (`cernanto`) and the runtime (`@cernanto/runtime`). Both programs are written by hand.

Like other agents, the platform agents come from the Cernanto registry. The runtime lists the packages for its release and identifies each one by its digest. Each machine downloads the packages it needs and checks them against that list.

A server also downloads the release’s version of Node.js from nodejs.org and verifies the download against the published checksums. On a closed network, specify a mirror for each host. [Install the release](RUNNING-A-PLANE.md#install-the-release) gives the commands. [How a release is installed](run/HOW-A-RELEASE-IS-INSTALLED.md) explains each step.

## What does the local plane take on a laptop?

The local plane runs the platform and your agents as Node processes. Memory use depends on active copies, loaded packages and the assistant you run. Compare `cernanto ls -n cernanto` with `cernanto ls` at idle and during a representative workload. Measure child processes and any local model separately. See [What each column says](run/WATCHING-AND-DEBUGGING.md#what-each-column-says).

## What do I keep if I stop using Cernanto?

You keep your English source and packages. For compiled procedures you can extract the TypeScript, tests and contract from [the package](inside/THE-PACKAGE.md). Running the code elsewhere requires replacements for generated dependency clients, runtime operations and recovery. Interfaces carry declarations. A loop keeps its instructions and contract and relies on an assistant at runtime.

## Does it run on more than one server?

Yes. You can add servers for capacity and high availability. Each server runs the same host job as a systemd unit and runs agents as ordinary processes. The servers share a store backed by DynamoDB and S3 in your account. A controller uses measured load to decide where to run copies of each agent. The runtime routes each call to a live copy. If a server fails, its agents recover on the others using their journals. A laptop runs the same platform on a single machine. [Where it runs](RUNTIME-AND-GUARANTEES.md#where-it-runs), [Running a plane](RUNNING-A-PLANE.md) and [Several servers](run/SEVERAL-SERVERS.md) have the whole shape.

## Can staging and production share one plane?

Yes. Give staging and production separate namespaces on the same plane. Both can use the same agent IDs while keeping settings, logins, memory and traces separate. An agent can reach its own namespace and the built-in agents. Deploy to staging with `cernanto deploy -n staging <id>`. Use `-n` to choose a namespace and `cernanto ls -A` to list agents across all namespaces. You start in `default` unless you select another namespace. Namespaces help prevent accidental mix-ups. They don't enforce quotas or access permissions. [Run staging beside production with namespaces](NAMESPACES.md) has the rules.

## What happens to running calls when I deploy a new version?

A task's old version finishes existing calls as the new version takes new ones. A service starts with fresh memory. Calls waiting only on the old memory start over. A call with an armed timer or outstanding recorded work can remain on the old version, so a later approval can miss the waiting request. See [what a deploy does to a wait](write/WAITING.md#what-a-deploy-does-to-a-wait) and [the rules for each type](RUNTIME-AND-GUARANTEES.md#deploying-over-running-work).

## What is it for, and what is it not for?

Cernanto is for business logic, including services, integrations, workflows, schedulers and data movement. You could write a support desk, an approval process, a refund API or an assistant that answers questions about your documents. For kernels, games or numerical computing, choose a different tool. The same goes if you want a visual editor with nothing to install.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
