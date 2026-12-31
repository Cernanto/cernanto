# How Cernanto works

[Documentation](README.md) · [Project README](../README.md)

This guide explains the translation from a source to a running agent. For the syntax and authoring rules, use [Writing agents](WRITING-AGENTS.md).

## From source to package

An ordinary task follows these steps on its first verified deploy.

```text
agent.cern.md     an agent in plain English, in git: the source you maintain
      |
   compile        your coding assistant writes TypeScript from the source
      |
    gates         type-check the code and check its imports and structure
      |
    tests         a second session writes them from the source and never sees the code
      |
  live tests      run the tests against the deployed agent with any declared mocks
      |
 agent.cern       the package: the source, the code, the tests and the contract, committed beside the source
      |
  the plane       run the task and record its durable operations
```

When you edit a source, the compiler can amend the existing code and update the affected tests. A compiled task can ask a model for a judgment or call a loop. During recovery it reuses completed, recorded operations. [Choosing an agent type](write/AGENT-TYPES.md) explains what changes for a job, a service, a worker, a module, an interface or a loop.

The generated TypeScript is inspectable. After deploying an agent, these commands show its source, implementation, tests and public contract:

```bash
cernanto source examples/workflows/helpdesk
cernanto compiled examples/workflows/helpdesk
cernanto tests examples/workflows/helpdesk
cernanto contract examples/workflows/helpdesk
```

The `compiled` command also accepts a local `.cern` package path, so inspection does not require starting the runtime. For example, from `agents/`:

```bash
cernanto compiled examples/workflows/.cern/helpdesk.cern
```

In the plane's [web UI](UI.md), an agent's Source, Compiled and Contract tabs show the same.

## Typed contracts and composition

The source is one part of a system, and the file's kind says how each part lives:

| Part                                   | Type      | Its responsibility                                                        |
| -------------------------------------- | --------- | ------------------------------------------------------------------------- |
| `examples/workflows/support-follow-up` | task      | applies the routing policy to one request: classify, route, wait, remind  |
| `examples/sandbox/crm`                 | service   | owns the tickets and holds the wait for a response                        |
| `interfaces/chat`                      | interface | the chat operations the workflow depends on: send a message, wait for one |
| `examples/sandbox/chat`                | service   | implements that interface over the fictional company's channels           |
| `examples/connections/slack`           | task      | implements the same interface against Slack                               |
| `teams.json`                           | file      | the teams by category and their channels, named by the workflow           |

An agent’s contract lists its operations, inputs and results. Agents that call it compile against that contract. An interface is a contract that several providers share. For example, the company’s chat service and the Slack example both implement the chat interface. The workflow calls that interface. To switch providers, change the binding. The workflow keeps the same contract.

The invoice approval workflow also uses the email interface. It gets a rate from an agent that needs no key. A model reads the PDF, and code does the arithmetic. A purchasing service keeps the orders, receipts and books.

A task handles a call. A service keeps state across calls within a version. A worker keeps running, while a job performs a live operation. A module runs inside the agents that use it. An interface defines a shared contract. [Choosing an agent type](write/AGENT-TYPES.md) explains how each type recovers.

**The default is a compiled task.** A procedure can call a model to interpret a request and still control every step in code. With `Type: loop` the compiler writes a typed contract and a coding assistant chooses the steps at each call. A loop runs with a task's lifecycle. A compiled task can call it for an investigation, check the findings and continue. [When to delegate an investigation](write/LOOP-AGENTS.md)

## Language-model calls: cernanto/llm

The language-model agent reads values from unstructured material and writes text. Its generated calls return the types the program needs:

| Function      | Result                                    |
| ------------- | ----------------------------------------- |
| `llmList`     | A list of strings                         |
| `llmNumber`   | A number                                  |
| `llmDate`     | A date-parseable string                   |
| `llmConcise`  | A concise string                          |
| `llmDetailed` | A fuller answer, summary or drafted reply |

Each call takes a context object, a constant prompt and optional settings. The context can include images or PDFs. A structured result is assembled in code from the relevant readings; arithmetic and policy checks remain code.

The [expense desk](../agents/examples/notebooks/expense-desk.md) demonstrates this with a receipt photo. It reads the merchant, purchase date and total separately, then checks the amount against its approval limit. The [helpdesk](../agents/examples/notebooks/helpdesk.md) uses `llmDetailed` to answer from selected handbook pages.

A typed result is not a guarantee that the model interpreted the source correctly. Missing information can produce a `judgment-inconclusive` error, which the generated program handles according to the source. Read the [agent's source](../cernanto/llm.cern.md) for its validation and prompt procedure.

## Decision models: Jev and LLMs

A workflow is full of small decisions: is this a refund request, which
team handles it, how severe is it, which of these articles answer the
question. A source says each in a sentence, and the generated code asks
it with one of five functions, `decideIf`, `decideWhich`,
`decideLevel`, `decideFilter` and `decideRank`, each answering a
boolean or one of the values the code passed, so the next line is an
`if`, a `switch`, a comparison or a loop. A decision the case does not
settle is an error the code catches, never a guess.

Which engine decides is the plane's setting, not the source's. By default
it is the language model your coding assistant runs on. With a key of its
own it is a decision model, such as TypeSafe's Jev, which answers in
probabilities and writes no text:

```bash
cernanto config cernanto/decision/model model=typesafe/jev-latest api-key=YOUR_JEV_API_KEY
cernanto config cernanto/decision default=cernanto/decision/model
```

The web UI sets the same under **Settings → Decisions**, and asks the
model one question before it saves. Reading a value out of text and
writing text stay with cernanto/llm. A decision model reads text; a
picture in a decision is refused with a message naming the key.

### Configuring a compatible decision endpoint

The [decision interface](../cernanto/decision.cern.md) defines the shared contract. The [agent that asks a decision model](../cernanto/decision/model.cern.md) reads the settings below on each call. They have the names a [model API](RUNTIME-AND-GUARANTEES.md#use-a-model-api) has for the coding assistant.

| Setting on `cernanto/decision/model` | Purpose                                                                                                                                      |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `model`                              | The provider, a slash, and the provider's own name for the model                                                                             |
| `api-key`                            | The provider's API key; a server of your own may need none                                                                                   |
| `base-url`                           | The address with its version path. Cloudflare and a server of your own need it; on any other provider it replaces the provider's own address |
| `certainty`                          | The default certainty threshold; defaults to `0.7`                                                                                           |

Choose an endpoint that supports decision requests. Replace `<model-id>` with an ID available from that provider, including the publisher prefix where required.

| Provider                                                                           | `model`                            | It also needs                                                                              |
| ---------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------ |
| [TypeSafe](https://docs.typesafe.ai/introduction)                                  | `typesafe/jev-latest`              | `api-key`                                                                                  |
| [OpenAI](https://developers.openai.com/api/docs/guides/decisions)                  | `openai/<model-id>`                | `api-key`                                                                                  |
| Google                                                                             | `google/<model-id>`                | `api-key`                                                                                  |
| [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/models/clef/) | `cloudflare-workers-ai/<model-id>` | `api-key`, and `base-url=https://api.cloudflare.com/client/v4/accounts/<account id>/ai/v1` |
| OpenRouter                                                                         | `openrouter/<model-id>`            | `api-key`                                                                                  |
| Vercel AI Gateway                                                                  | `vercel/<model-id>`                | `api-key`                                                                                  |
| Baseten                                                                            | `baseten/<model-id>`               | `api-key`                                                                                  |
| DigitalOcean                                                                       | `digitalocean/<model-id>`          | `api-key`                                                                                  |
| Ollama on this machine                                                             | `ollama/<tag>`                     | Nothing                                                                                    |
| Your own server                                                                    | `openai-compatible/<name>`         | `base-url`, and `api-key` if the server asks for one                                       |

You can change the provider without changing consumers. Change its key and its address in the same command: `base-url=null` returns to the provider's own address. A server of your own must speak the request Jev takes, at `<base-url>/systemone`.

## Testing, and when it is wrong

A separate session writes tests from the source and contract. In this recorded run, a test asked [DeepWiki](../agents/examples/connections/deepwiki.cern.md) about a repository with no documentation. The implementation tried to split a missing value. Triage sent the failure back to the code session. The next round passed.

This excerpt shows elapsed time from the failure in that run. The agent ID and individual step durations are omitted. To inspect the current example, run `cernanto tests examples/connections/deepwiki` after deploying it.

```text
 0 s   verify       FAIL says the documentation does not answer when DeepWiki holds none for the repository: Cannot read properties of undefined (reading 'split')
 0 s   triage       who is at fault
22 s   triage       ok the code
22 s   fix code     the live tests fail
32 s   fix code     fixed the live tests fail
33 s   check code   ok entry, tsc, determinism, type-verify
53 s   verify       ok 2 tests passed
```

### When the source itself was ambiguous, and tests that must not act

If a sentence is ambiguous, the tests and the code can share the same misunderstanding. Look for it in the trace. Clarify the sentence in the source and add a test for the case. For example, the support desk counts a response whether it arrived before the team got the alert or at any time afterward. Its tests cover that rule.

```md
a response recorded on the ticket, even one recorded before the team
was told, ends the wait as a response, with no reminder
```

Tests run live. If a workflow sends mail or refunds money, sign in to a second account with the provider under the name `tester`. Another option is to use a `Mocks:` line to replace the dependency that would perform the action. All other dependencies stay live. Use `cernanto compiled <agent>` to see the generated code, `cernanto tests <agent>` to read the tests and `cernanto trace` to see what ran. Set tracing to `debug` with `cernanto traces <agent> debug`, then add `--debug` to see the lines the compiled code writes at each operation. When prose is not enough, existing code is an npm package one `Uses:` line away.

## Connect your services

An agent can use an OpenAPI document, an MCP server, or an npm package. Name it on the `Uses:` line and describe the work. The compiler gives the coding assistant typed declarations for the dependency. The running code uses your configured account. A current package keeps the version of the document or tool listing from its compile. A new compile checks changes to that input.

### Two connections in full, and what the setup is

The first example reads a public forecast without a key. The second connects to an internal service that requires authentication.

```md
# Open-Meteo

Uses: openapi:https://raw.githubusercontent.com/open-meteo/open-meteo/main/openapi/forecast.yml

Given latitude and longitude, answer tomorrow’s forecast in the place’s
own time zone. Give the date, high and low in degrees Celsius, the day’s
maximum hourly precipitation probability in percent and one word for the sky.

Use the daily weather code to choose that word. Codes 0 and 1 mean clear.
Codes 2, 3, 45 and 48 mean cloudy. Codes 71, 73, 75, 77, 85 and 86 mean snow.
Codes 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97 and 99
mean rain. Report an error for any other code or an incomplete forecast.
```

```md
# Order Lookup

Uses: openapi:https://orders.acme.internal/openapi.json

Given an order id, answer its status and its total.
```

For your own private API, use the agent ID and account name from its sign-in request. Supply the token when prompted.

```sh
cernanto auth login acme/orders orders.acme.internal   # answers the agent's ask: paste the token
```

Use a separate test account for operations that change data, or replace the dependency with a mock in `## Tests`. To serve an API, name its document on `Implements:` and describe how the operations should behave. The [router](write/SERVING-AN-API.md#one-address-on-every-server) handles the address and port.

An agent that uses `cernanto/webhook` has its own endpoint. It waits for events such as a Stripe payment, a GitHub push or a form submission. On a laptop or home lab, the free hosted relay at hooks.cernanto.com forwards each event to the open wait as it arrives. You don’t need a public IP address, DNS record or certificate.

The eleven examples in [`examples/connections/`](../agents/examples/connections/README.md) use real services. Four need no key (the ECB’s euro rates, Open-Meteo, DeepWiki and ntfy). Seven use an account (Slack, Gmail, its shared Google client module, Jira, Postgres, Stripe and HubSpot).

Each example has a few lines of source beside its package. Call it by ID. If it needs an account, it asks on the first call that uses it. Each desk’s README shows the changes to connect it to a real service. For a service outside these examples, write the same kind of file and name the service on a `Uses:` line.

Two published interfaces let a workflow reach people by mail or chat. Write the workflow once against [`interfaces/email` and `interfaces/chat`](../agents/README.md#the-two-interfaces). A single setting selects the provider for each interface.

## A minimal timer

This small agent isolates durable waiting:

```md
# Reminder

Given a message and a number of minutes, wait that long, then answer
the message.
```

The call waits and returns the supplied message as its result. A notification workflow would also name the email or chat service that delivers it. The runtime journals the wait so it can recover after a process restart; the machine must be available to execute the continuation.

The [support follow-up](../agents/examples/notebooks/support-follow-up.md) is the fuller example: classify a request, notify a team, wait for a response and send a reminder.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
