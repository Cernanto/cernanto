# Comparing Cernanto

[Documentation](README.md) · [Project README](../README.md)

Cernanto is a programming language and runtime for AI agents and workflow automation. When a rule changes, what do you want to edit? You can change the steps on a canvas, update application code or revise a specification in plain English that compiles into a program.

The alternatives below overlap. LangGraph supports both predefined workflows and dynamic agents, and Mastra has an explicit workflow engine. Durable execution is also a core feature of several workflow engines. In Cernanto, you keep the English specification as your source. The compiler checks the implementation against contracts and tests.

- [LangGraph: workflows and agents](https://docs.langchain.com/oss/python/langgraph/workflows-agents)
- [Mastra: workflows](https://mastra.ai/docs/workflows/overview)

## Comparing with n8n, Make, Zapier or Power Automate

Compare your current workflow with the [support follow-up](../agents/examples/notebooks/support-follow-up.md). In Cernanto, you describe the steps in English. Check how you would edit the workflow, recover from a failure and connect the services you use.

- **A crash in the middle of a run.** The runtime journals agent calls, supported operations, timers and judgments. A restarted process recovers from that journal. If an external service accepts a write just before a crash, the service needs a way to recognize a retry. See [execution guarantees](RUNTIME-AND-GUARANTEES.md#guarantees-and-limits).
- **Git and review.** Review the English changes directly in Git, without exporting the workflow as JSON.
- **Your coding assistant.** Ask your preferred editor or the [assistant in the web UI](UI.md#the-coding-assistant) to draft and revise the source. Existing code can be exposed through an npm package.
- **Triggers.** An agent can wait for a webhook, a worker can run on a schedule and your application can call an agent over HTTP.
- **Parallel steps.** Steps that do not depend on each other run at the same time.
- **Retries.** How to retry is a sentence of the source, such as "on a rate_limited error, wait the Retry-After seconds and try again".
- **Debugging.** Read a call as a conversation in the terminal or web UI. Turn on debug tracing to see the lines the compiled code writes as it runs.
- **Before it ships.** The compiled code is tested against the real services.
- **Connections.** Name an OpenAPI document, an MCP server or an npm package to connect a service, even if it isn't in a catalog.
- **Cost and custody.** It runs on your own machines under your own credentials, with no fee per task.

After installation you can work entirely in the browser. On [the Map](write/THE-MAP.md#make-a-system-on-it), draw a line from the support desk to chat. That adds chat to the desk’s `Uses:` list. Open the desk to say when to send a reminder. The blocks are agents, the lines show dependencies and the sentences inside each agent decide what happens next.

Run the [support notebook](../agents/examples/notebooks/support-follow-up.md) against the sandbox. Answer one ticket and leave another waiting. Compare the two conversations in [Trace](UI.md#an-agents-tabs). You can keep those calls in Git alongside the same source a colleague edits in an IDE.

You can keep your existing workflow in n8n or Make. A Cernanto agent can [serve an HTTP API](write/SERVING-AN-API.md), so you can call it from a single HTTP step when you need a model's judgment and a policy check.

If you need a visual canvas, a catalog of ready-made connections or a hosted service, a visual tool may fit better. Cernanto doesn't offer those features or import existing workflows. Either approach can run in production.

## The next stop: Temporal, Inngest, Restate or AWS Step Functions

A durable workflow engine lets you write and maintain workflow code or a state-machine definition. In Cernanto you maintain English source and its package. Tasks, services and workers replay recorded steps after interruption. A job runs live and fails if interrupted. A raw external action can repeat during replay. See [recovery guarantees](RUNTIME-AND-GUARANTEES.md#guarantees-and-limits).

What happens to calls already in progress when you deploy a change? In Temporal, old workflows need to be able to replay their history. You can keep branches for the old and new paths, or use versioned deployments and keep the old workers until their workflows finish.

In Cernanto, the new task version accepts new calls while the old one finishes its existing calls. If the old process dies, the newest version can replay an interrupted task from its journal. An interrupted job returns an error to its caller. A new service version starts with fresh memory. [Deploying over running work](RUNTIME-AND-GUARANTEES.md#deploying-over-running-work) explains what happens for each agent type.

For long-running workflows, compare how the engine bounds replay. On eligible Linux servers with CRIU and the snapshot key configured, Cernanto can save process memory and cut the journal at that point. Recovery restores the snapshot and replays later records. A local plane takes no process snapshots. Idle tasks can still cut their logs, while services keep a journal for the life of the version. See [The journal and snapshots](inside/JOURNAL-AND-SNAPSHOTS.md).

## Coming from an agent framework: LangGraph, CrewAI, Mastra or an agent SDK

With many frameworks you maintain the orchestration in Python or TypeScript. They can combine workflows and model-driven agents. The [OpenAI Agents SDK](https://openai.github.io/openai-agents-python/tools/#agents-as-tools) supports agents as tools with structured inputs as well as handoffs. [LangGraph](https://docs.langchain.com/oss/python/langgraph/persistence) supports persistence and recovery.

In Cernanto you maintain the procedure in English. The compiler generates TypeScript and tests. The code can ask a model a typed question or call a [loop agent](write/LOOP-AGENTS.md) for an investigation. The loop exposes named, typed functions and the caller decides what to do with the answer. Change a compatible loop to a task and redeploy under the same contract. Both run on the same infrastructure, with durable calls and traces.

With an agent SDK, you write and maintain the orchestration code in a language the SDK supports. Examples include the OpenAI Agents SDK, the Claude Agent SDK, Google's Agent Development Kit (ADK) and the Microsoft Agent Framework, the successor to AutoGen and Semantic Kernel.

## Coming from spec-driven development: Spec Kit, Kiro or a coding assistant with a spec file

These approaches use specifications to guide a coding assistant. Compare how each keeps the specification and implementation aligned and what it supplies for testing, packaging and execution. In Cernanto the English stays the source. The compiler checks imports and normally runs independent live tests for compiled procedures. Choose a provider CLI or a model API in [assistant setup](RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services).

## Coming from Python or TypeScript

You can keep using the services and packages your application already depends on.

- **An existing Python or TypeScript service** can stay where it runs. Name its OpenAPI document on a `Uses:` line.
- **Python packages** run outside the agent. Expose the logic through a service with an OpenAPI document or an MCP server, then name that dependency.
- **TypeScript libraries** can be public or private npm packages. Add them like any other dependency.
- **Your application calls a deployed agent** over HTTP. The refund desk implements an OpenAPI document and listens for itself on the port its source names, so any client calls it:

```python
import requests
r = requests.post("http://127.0.0.1:7434/api/default/examples/workflows/refund-desk/refund-requests",
                  json={"orderId": "A-1012", "message": "The notebooks arrived but I ordered the wrong size. They are unused, still in the box. Could I get a refund?"})
print(r.json())
```

```ts
const r = await fetch(
  'http://127.0.0.1:7434/api/default/examples/workflows/refund-desk/refund-requests',
  {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      orderId: 'A-1012',
      message:
        'The notebooks arrived but I ordered the wrong size. They are unused, still in the box. Could I get a refund?',
    }),
  },
);
console.log(await r.json());
```

If you already write Python or TypeScript, these are the Cernanto equivalents.

| You write today                                                                   | Here                                                                                                                                                              |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a function, a serverless handler                                                  | a task, the default: each call its own world, scaling out and to zero                                                                                             |
| a stateful microservice, an actor, a state row                                    | a service (`Type: service`): memory across calls and restarts, waits that cost nothing                                                                            |
| a package or a library                                                            | a module (`Type: module`): runs inside every agent that uses it                                                                                                   |
| an interface, dependency injection                                                | an interface (`Type: interface`): a contract every provider implements, bound by name at run time                                                                 |
| a cron job, a background process                                                  | a worker (`Type: worker`): a program that keeps its own time ("every weekday at 18:00")                                                                           |
| a subprocess, a retry-from-scratch job                                            | a job (`Type: job`): one live operation, its failure its answer, never run twice                                                                                  |
| import, requirements.txt, package.json                                            | a `Uses:` line that names it: an agent, an npm package, an MCP server, an OpenAPI document, a file                                                                |
| a queue, a retry policy, a state machine in a database                            | the journal: calls, operations, timers and judgments recorded and resumed after a crash; unjournaled effects run again, and an external write needs idempotency   |
| an LLM call with structured output, a classifier prompt                           | a judgment ("classify its message as billing, technical or account access"): a typed answer the code branches on, recorded once and never asked again on a replay |
| a human-in-the-loop step, an approval queue, a workflow that polls for the answer | a wait ("wait for a person to respond"): it costs nothing while it waits and resumes after a restart                                                              |
| a fan-out over a list, then a join                                                | "at the same time": calls and judgments that do not depend on each other run in parallel                                                                          |
| tool calling, function calling                                                    | a `Uses:` line that names the tool: its operations become typed functions the code calls, and the model answers without acting                                    |

You call a service through a function, whether it runs in the same process or on another server. You don't need to write a Dockerfile, set up a queue or cron table, or implement retries, service discovery or client stubs for these calls. You can work entirely in English. To inspect the generated TypeScript and the Node packages it uses, run `cernanto compiled <agent>`.

A service keeps its memory across calls and restarts of the same version. A new version starts with fresh memory. Calls waiting on the old memory start again from the beginning. Use a database for state that needs to survive a version change, as in the Postgres example.

<a id="the-architectural-choices"></a>

## How the approaches compare

The same library can support more than one architecture. In particular, a framework does not require a model to choose every step.

| Approach                                    | Source you maintain                                                   | What determines the next step                                 | Verification and recovery                                                      |
| ------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| A prompt-driven agent loop                  | Instructions plus application code                                    | A model, within the tools and limits the application provides | Depends on the application's tests and persistence design                      |
| A coding assistant writing application code | Usually the application code, often with a specification alongside it | The resulting program                                         | The checks and runtime you configure                                           |
| A durable workflow engine                   | Workflow code or a state-machine definition                           | The program, including any model calls you add                | Your tests and the engine's recovery semantics                                 |
| Cernanto compiled agent                     | English source and its package                                        | Generated TypeScript, with model judgments where needed       | Static checks, independent tests and durable execution according to agent type |
| Cernanto loop agent                         | English source and its package                                        | A coding assistant choosing among the granted tools           | Checked arguments and return values, journaled moves, no generated test suite  |

To inspect Cernanto's claims, read an agent's source and package, inspect its generated code and tests, and follow a restart walkthrough. Recompile the same source with another coding assistant and run the retained tests against the new implementation.

The [comparison examples](../agents/examples/comparison/README.md) put a refund policy beside a prompt-driven implementation and a compiled workflow. Consult that guide for the test setup and available measurements.

<a id="choosing-before-you-have-an-existing-stack"></a>

## Choosing a tool for a new project

Cernanto fits services, integrations, AI workflows, approval chains and other programs whose policy can be described and tested. Examples include document assistants, support desks, refund APIs and scheduled conversations.

Consider another approach when you want to wire each step on a canvas or own the implementation directly in another programming language. To choose between compiled code and model-driven exploration, [compare the invoice, refund and investigation examples](write/LOOP-AGENTS.md).

[Examples](../agents/README.md) · [Verification and runtime limits](RUNTIME-AND-GUARANTEES.md)

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
