# Comparing Cernanto

[Documentation](README.md) · [Project README](../README.md)

Cernanto is a programming language and runtime for AI agents and workflow automation. The main choice is what you want to maintain: a visual workflow, application code, or a specification in natural language compiled into a program.

The alternatives below overlap. LangGraph supports both predefined workflows and dynamic agents, and Mastra has an explicit workflow engine. Durable execution is also a core feature of several workflow engines. Cernanto's distinction is the maintained source and the compilation, contracts and testing around it.

- [LangGraph: workflows and agents](https://docs.langchain.com/oss/python/langgraph/workflows-agents)
- [Mastra: workflows](https://mastra.ai/docs/workflows/overview)

## Comparing with n8n, Make, Zapier or Power Automate

A procedure drawn on a visual canvas becomes plain English, as in the [support follow-up](../agents/examples/workflows/support-follow-up/README.md). The differences to evaluate are the authoring model, the runtime behavior and the integrations you need:

- **A crash in the middle of a run.** The runtime journals agent calls, supported operations, timers and judgments. A restarted process recovers from that journal. External writes still need idempotency at the action/record boundary; [execution guarantees](RUNTIME-AND-GUARANTEES.md#guarantees-and-limits) describes the limits.
- **Git and review.** The source lives in git and is reviewed as a diff, where an exported JSON was.
- **Your coding assistant.** Claude Code, Codex, Antigravity or Grok Build writes and changes the source from a sentence, and code you already have rides as an npm package.
- **Triggers.** A webhook the agent waits on, a worker that keeps its own time, or a call from your application over HTTP.
- **Parallel steps.** Steps that do not depend on each other run at the same time.
- **Retries.** How to retry is a sentence of the source, such as "on a rate_limited error, wait the Retry-After seconds and try again".
- **Debugging.** One trace shows the whole call, read as a conversation in the terminal or in the plane's web UI, with the debug lines of the compiled code when you turn them on.
- **Before it ships.** The compiled code is tested against the real services.
- **Connections.** A service is connected by naming its OpenAPI document, an MCP server or an npm package, so no catalog decides what you can reach.
- **Cost and custody.** It runs on your own machines under your own credentials, with no fee per task.

After installation you can work entirely in the browser. On [the Map](write/THE-MAP.md#make-a-system-on-it), draw a line from the support desk to chat. That adds chat to the desk’s `Uses:` list. Open the desk to say when to send a reminder. The blocks are agents, the lines show dependencies and the sentences inside each agent decide what happens next.

Run the [support notebook](../agents/examples/notebooks/support-follow-up.md) against the sandbox. Answer one ticket and leave another waiting. Compare the two conversations in [Trace](UI.md#an-agents-tabs). You can keep those calls in Git alongside the same source a colleague edits in an IDE.

It can also stand beside the tool you have. An agent can [serve an HTTP API](write/SERVING-AN-API.md), so a workflow you keep in n8n or Make calls it from one HTTP step, for the part that needs a judgment and a policy that holds, and the rest of the workflow stays where it is.

Choose a visual tool when its canvas of steps, its catalog of ready-made app connections or its hosted service fits your team: Cernanto has none of them, and no import of a workflow. The right choice depends on those requirements, not on whether the workflow is important enough for production.

## The next stop: Temporal, Inngest, Restate or AWS Step Functions

A common next stop is the code-first road: a durable workflow engine, with a coding assistant writing the TypeScript. The guarantee here is the same kind, durable execution: every call, timer and judgment is journaled, a crash or a restart resumes where it stopped, and a replay answers the calls already made from the journal, so a retry repeats one operation, never the sequence before it. The difference is what you keep. There you write and maintain the workflow yourself, as code held deterministic by the engine's rules or as a state machine definition; here the English stays the source, the compiler writes the code, a gate checks its determinism, and a second session tests it live before it ships. Keep an engine when you want that code in your own hands and in your own language. DBOS, Hatchet and Trigger.dev stand on the same road: with each, the workflow or the task is code you write and keep.

Changing a workflow that has runs in progress is where the daily work differs. With Temporal, for one, a change to workflow code has to stay safe for the runs that replay it, so you add branches to the code for the old path and the new one, or you tag your workers and roll them out as versioned deployments, keeping the older version until its workflows have drained. Here a deploy is the whole of it: a task's new version starts beside the old one and takes the new calls, and the old one takes no new call and stays up to finish the ones it holds. Two limits apply: when the old version's process is lost before it finishes, the newest version takes its calls over, a task's replayed from its journal and a job's answered to its caller as an error, and a service's new version starts with fresh memory. [Deploying over running work](RUNTIME-AND-GUARANTEES.md#deploying-over-running-work) has each kind.

Long runs differ too. An engine that recovers by replay alone has to bound what it replays: Temporal warns once a workflow's history passes 10,240 events, ends the execution past 51,200, and has you carry the state into a fresh run with Continue-As-New. Here the runtime does that work, on Linux servers: once a copy's journal has grown it takes a snapshot of the process's memory and cuts the journal at the snapshot, so a recovery loads the snapshot and replays the short journal after it, and you write nothing for it. A laptop takes no snapshot: a task's journal is still cut there, at a moment no call is running, and a service's grows for the life of its version.

## Coming from an agent framework: LangGraph, CrewAI, Mastra or an agent SDK

With many frameworks you maintain the orchestration in Python or TypeScript. They can combine workflows and model-driven agents. The [OpenAI Agents SDK](https://openai.github.io/openai-agents-python/tools/#agents-as-tools) supports agents as tools with structured inputs as well as handoffs. [LangGraph](https://docs.langchain.com/oss/python/langgraph/persistence) supports persistence and recovery.

In Cernanto you maintain the procedure in English. The compiler generates TypeScript and tests. The code can ask a model a typed question or call a [loop agent](write/LOOP-AGENTS.md) for an investigation. The loop exposes named, typed functions and the caller decides what to do with the answer. Change a compatible loop to a task and redeploy under the same contract. Both run on the same infrastructure, with durable calls and traces.

The agent SDKs stand on the same side of this comparison: the OpenAI Agents SDK, the Claude Agent SDK, Google's Agent Development Kit (ADK) and the Microsoft Agent Framework, the successor of AutoGen and Semantic Kernel. With each, the orchestration is code you write and keep, in the languages its SDK offers.

## Coming from spec-driven development: Spec Kit, Kiro or a coding assistant with a spec file

These approaches use specifications to guide a coding assistant. Compare how each keeps the specification and implementation aligned, and what it supplies for testing, packaging and execution. Cernanto is a compiler and a runtime around that step: the English stays the source, the code may reach only what it names, gates and independent live tests decide whether it ships, and a change to a sentence edits the code it wrote. It drives the same assistants, Claude Code, Codex, Antigravity or Grok Build.

## Coming from Python or TypeScript

What you keep of your existing stack:

- **An existing Python or TypeScript service** is one `Uses:` line that names its OpenAPI document, and it stays where it runs.
- **Python packages** do not run inside an agent; expose the logic as a service with an OpenAPI document, or as an MCP server, and name it.
- **TypeScript logic** rides as an npm package, published or private, and is named like any other.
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

And the shape of what you write instead:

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

Microservices without the infrastructure: a call to a service is a function call, in process or across servers, and no Dockerfile, queue, retry loop, cron table, service discovery or client stub is yours to write. You never write TypeScript and never need to read it; when you want to, it is plain Node with the packages you named, and `cernanto compiled <agent>` prints it. State lives in a service's memory across calls and restarts; a redeploy starts a fresh version with fresh memory, in which its waiting calls start again from their first line, so what must outlive a version goes to a database, as the Postgres example shows.

## The architectural choices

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

## Choosing before you have an existing stack

Cernanto fits services, integrations, AI workflows, approval chains and other programs whose policy can be described and tested. Examples include document assistants, support desks, refund APIs and scheduled conversations.

Consider another approach when you want to wire each step on a canvas or own the implementation directly in another programming language. To choose between compiled code and model-driven exploration, [compare the invoice, refund and investigation examples](write/LOOP-AGENTS.md).

[Examples](../agents/README.md) · [Verification and runtime limits](RUNTIME-AND-GUARANTEES.md)

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
