# OpenAPI and MCP as typed functions

[Documentation](../README.md) · [Project README](../../README.md)

Picture a developer at a climbing gym whose members live in a CRM. When someone signs the waiver on the gym's site, the signer's contact has to be synced: found by email, updated or created, then read back as the CRM stored it. The CRM's OpenAPI document is large and nested, so her agent never sees it; someone wrote an MCP server over the API, and its tools are what the agent's model chooses among. On every signup the model works the job out again, one turn at a time: which tool to call and with what arguments, and which id from the last answer goes into the next call.

A strict tool schema can hold those calls to each tool's fields, but no schema says which id is the right one. Say the model gets it right 999 times in 1,000. The thousandth time it carries another member's id into the update, a valid id of the wrong person, and the CRM overwrites that member's name and phone with the signer's, with no error anywhere.

She could write the same agent in Cernanto, a new programming language whose sources are plain English: she'd name the CRM's document on a `Uses:` line and say the job in a sentence. The compiler uses a model too, the coding assistant, but it decides once, at the compile: which operations the job calls, in what order, on what condition and with what data. In Cernanto's HubSpot example, which does this job, the update takes the id its own search found:

```ts
const args = { path: { objectType: 'contacts', objectId: existing.id }, body: { properties } };
```

The type-check holds each call to the document's types, a second session's tests run the combination against the real HubSpot before it ships, and from then on every run takes the same path for the same input. When the steps are known before the agent runs, I don't think a model should be choosing them again on every call.

## The loop, in its own code

The comparison example's [`refund-loop.ts`](../../agents/examples/comparison/loop/refund-loop.ts) is such a loop: a refund desk on the model provider's SDK, with tools for a shop and a chat whose JSON schemas were written by hand. An agent handed an MCP server's tools runs the same loop, the server's schemas in `tools`. Shown with its other lines cut:

```ts
for (let turn = 0; turn < MAX_TURNS; turn += 1) {
  const response = await withRetries(() =>
    client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system,
      tools,
      messages: state.messages,
    }),
  );
  ...
    const input = use.input as Record<string, unknown>;
  ...
}
```

Every turn sends `system`, every tool and `state.messages` again; the reply's input is taken as a `Record<string, unknown>`, a tool's error goes back as text for another try, and after `MAX_TURNS`, twelve here, the loop gives up.

A misspelled field is no case against such a loop: Anthropic's documentation says "Setting `strict: true` on a tool definition guarantees Claude's tool inputs match your JSON Schema" ([Strict tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use)). What no schema settles is the value, which id and which amount. This loop's refund passes `amount: input.amount`, the amount its model chose, where the compiled refund desk over the same shop calls `refundOrder(order.id, order.total)`, the amount the order's record holds ([the comparison](../../agents/examples/comparison/README.md)). On LangChain's forum, in a thread titled ["Agent passes wrong data for the tool"](https://forum.langchain.com/t/4731), a developer writes that their agent "either picks different id or different entity from the list". A wrong amount refunds the wrong sum, and a wrong id updates another person's contact.

That shape earns its turns on open-ended work, where nobody can list the steps before the model has seen the case. Cernanto has [a loop agent](LOOP-AGENTS.md) for that work. The gym's sync isn't that kind of work: its steps were known the day she wrote it.

## Why there's an MCP server in front

The usual story is that MCP exists because an OpenAPI document is too much for a model to use at run time, so models need simpler tools that each combine several calls. Its creators put it differently. In [their interview with Latent Space](https://www.latent.space/p/mcp) in April 2025, they said "open API specifications are a very great tool," and added: "we think that they're just like too granular for what you want to do with LLMs." They called the two complementary. Anthropic's [guidance for tool writers](https://www.anthropic.com/engineering/writing-tools-for-agents) asks for combined tools: "Instead of implementing a `list_users`, `list_events`, and `create_event` tools, consider implementing a `schedule_event` tool which finds availability and schedules an event."

So a loop is rarely handed a provider's document whole. Given a tool per operation, its model still chooses the combination at run time; given a server whose author did the combining, it gets the steps and fields that author chose. The compile combines the operations once, over the whole document. Cernanto's HubSpot example grants HubSpot's objects API by its document, with no MCP server between ([`hubspot.cern.md`](../../agents/examples/connections/hubspot.cern.md)):

```md
Uses:

- openapi:https://api.hubspot.com/public/api/spec/v2/specs/release/22154/version/3
```

The copy its package pins, `openapi/api.hubspot.com-6781.json`, describes 12 operations on 9 paths with 38 schemas. One sentence of the source asks for the upsert:

> Given a contact's email, first and last name, and optionally a phone and a company, create the contact, or update the one that already has that email, and answer it as found; an update that gives no phone or company leaves the stored ones as they were.

It became one function, `upsertContact`, ending this way in the package's `code/index.ts` (debug lines left out):

```ts
const existing = await findByEmail(mail, acct);
if (existing !== null) {
  const args = { path: { objectType: 'contacts', objectId: existing.id }, body: { properties } };
  const updated = await patchCrmV3ObjectsObjectTypeObjectIdUpdate(args, acct);
  return readContact(updated.id, acct);
}
const args = { path: { objectType: 'contacts' }, body: { associations: [], properties } };
const created = await postCrmV3ObjectsObjectTypeCreate(args, acct);
return readContact(created.id, acct);
```

`findByEmail` is the search, `postCrmV3ObjectsObjectTypeSearchDoSearch`, and `readContact` the read, `getCrmV3ObjectsObjectTypeObjectIdGetById`: three calls a run, of four operations across the two branches, combined once into the function that guidance asks for. Each call is held to its operation's types, down to the fields the document marks required: the search's body carries `after: ''` and `sorts: []`, the create's `associations: []`. Every other operation stays a function of the module for the next sentence you write.

The package's provenance names the model that made those decisions, `claude-sonnet-5-5` at `medium` effort through Claude Code. A second session that never sees the code wrote tests from the source and the contract, and they ran against the real HubSpot on `example.com` contacts removed at the end. Part of them, from the package's `tests/examples-connections-hubspot.test.ts`:

```ts
const c1 = await upsertContact(email, 'Ada', 'Lovelace', '555-0100', 'Analytical');
...
const c2 = await upsertContact(email, 'Augusta', 'King');
assert.equal(c2.id, c1.id, `update keeps the contact: ${JSON.stringify(c2)}`);
...
assert.equal(c2.phone, '555-0100', `phone kept: ${JSON.stringify(c2)}`);
assert.equal(c2.company, 'Analytical', `company kept: ${JSON.stringify(c2)}`);
```

The second call gives the same email with no phone or company, so it takes the update branch and must keep both the contact and what the first call stored. These tests passed live on 2026-12-01. A failing test goes to a triage, which sends the fix to the code or to the tests, and the round runs again, as a compile of the DeepWiki example recorded ([Testing, and when it is wrong](../HOW-IT-WORKS.md#testing-and-when-it-is-wrong)). Once the tests pass, the decisions are locked in the package's code, a later compile changes only what moved ([Changing a deployed agent](../WRITING-AGENTS.md#changing-a-deployed-agent)), and every run takes the same path for the same input, where a loop's model decides again on every run.

## A server's tools, typed the same way

MCP serves what has no document, such as a program on your machine or a service whose tools were designed for agents, and Cernanto takes MCP servers too. The DeepWiki example grants `mcp:https://mcp.deepwiki.com/mcp` ([`deepwiki.cern.md`](../../agents/examples/connections/deepwiki.cern.md)), and its code, written once at the compile, reads the wiki's table of contents with one tool and asks the question with another only when there is one: `if (toc.length === 0) return none;`. Each tool's arguments are typed from the server's schema, under its names down to the capital `N`, each description a doc comment:

```ts
export interface AskWikiQuestionInput {
  /** GitHub repository or list of repositories (max 10) in owner/repo format. */
  repoName: string | string[];
  /** The question to ask about the repository. */
  question: string;
}
```

So a misspelled field is refused before anything runs. Recorded on 2026-12-04: a file with two calls written wrong on purpose, `forecast_day: 2` for Open-Meteo and `repo: 'facebook/react'` for DeepWiki, was type-checked against the two generated modules under the compile's own tsconfig, with TypeScript 5.9.3 (wrapped; the ellipses are TypeScript's):

```text
src/index.ts:6: error TS2561: Object literal may only specify known properties, but
  'forecast_day' does not exist in type '{ latitude: string; longitude: string; hourly?:
  ("temperature_2m" | "temperature_2m_min" | "temperature_2m_max" | "relative_humidity_2m" |
  "dew_point_2m" | "apparent_temperature" | ... 348 more ... | "geopotential_height_10hPa")[];
  ... 19 more ...; models?: ("best_match" | ... 49 more ... | "geosphere_claef_austria"...'.
  Did you mean to write 'forecast_days'?
src/index.ts:12: error TS2353: Object literal may only specify known properties, and
  'repo' does not exist in type 'AskWikiQuestionInput'.
```

In a compile, that report goes back to the coding assistant's session, and nothing ships until the check passes.

The types hold a field's name and type, and a document's enumerations: an item of Open-Meteo's `daily` must be one of its 22 names, of `hourly` one of 355. They lose a number's bounds, so `forecast_days: 20` passes though the document bounds it from 0 to 16, and the server may refuse it. A map lets any key through: HubSpot's `properties` is a map of strings, so a misspelled property name inside it passes, and the live tests are what meet it.

## Where each value comes from

The document settles a call's fields. The values are the other half, and a loop's model fills them from whatever its context holds: a day read in a customer's message, a number found in records pasted beside it. For the other side we wrote a source for this guide, compiled and called it on the dev plane in a namespace of its own, then deleted it. It grants Open-Meteo's document, `cernanto/llm` and `houses.json`, each house's latitude, longitude and time zone, and opens:

```md
Given a guest's message, the day the message was sent and the name of
the house the guest booked, answer the day the guest arrives and the
highest chance of rain at the house that day, as a percentage.
```

From its compiled code, the judgment's question and the lines between left out:

```ts
arrivalText = await llmDate(
  { message: text, sentOn: sentDay, sentOnWeekday: weekday },
  ...
);
...
const forecast = await getV1Forecast({
  query: {
    latitude: String(entry.latitude),
    longitude: String(entry.longitude),
    daily: ['precipitation_probability_max'],
    timezone: entry.timeZone,
    start_date: arrivalDay,
    end_date: arrivalDay,
  },
});
```

The judgment is handed three fields and nothing else: the message, the day it was sent and that day's weekday, which the code worked out. Its answer is checked in code for a date that doesn't parse, and a judgment that can't answer makes the function answer `null`. The house comes from `houses.json`, read by code and checked with zod, with no model. Open-Meteo's document declares `latitude` as text, the generated type is `latitude: string`, and the type-check held the code to writing the records' numbers as text.

The source compiled in one attempt, and its two tests, written by the second session without the code, passed live (`verified live 1m06s`). Then we sent it a guest's message, "Hi, we are driving down on Tuesday and should reach the house by four. Anything we need to bring?", sent 2026-12-05, for Shore House. Its recorded trace from the judgment on, the prompt and the call's id cut short:

```text
03:32:36  → LLM
            Llm date
            Prompt: On which calendar day does the guest arrive, per the message? ...
03:32:43  ← LLM  6.7s · $0.01 · claude-sonnet-5-5  ...
            2026-12-08

03:32:43  · openapi raw/getV1Forecast  224ms

03:32:43  → API  6.9s
            Arrival Day:         2026-12-08
            Rain Chance Percent: 93
```

The judgment's own trace shows its context: those three lines and nothing else. A message naming no day, "Hello, we are looking forward to our stay. Is there parking near the house?", ended at `← LLM  error: the information is not available in the context`, and the code answered `null` with no forecast call made.

The judgment is still the model's: in the comparison example's words, "a fresh case can read differently on two runs." What a wrong day can do is what the code lets it: ask for the wrong day's forecast at the right house. It can't pick the coordinates or add a call.

## How a grant becomes a typed function

A deploy that compiles and verifies takes this road; `cernanto compile` stops before the live tests, and a deploy of a current package lands it as it is.

```text
Uses: openapi:<url>   the grant (or mcp:<url>, or mcp:<command>)
       |
  pin                 the document or tool listing, kept in the package
       |
  generate            the typed module, with no model
       |
  the session         the coding assistant writes the calls
       |
  the gates           the type-check, against the generated module
       |
  the live tests      a second session's tests, on the real service
       |
  run time            each operation one record of the journal
```

The compile hashes a document's text as it was served and keeps the document as two-space JSON under its host and the hash's first four characters, so Open-Meteo's `.yml` is pinned as `openapi/raw.githubusercontent.com-19cf.json`; a tool listing is pinned by its hash, as `mcp/deepwiki.listing.json`. The generator, the compiler's lanes module ([`cernanto/compile/lanes.cern.md`](../../cernanto/compile/lanes.cern.md)), asks no model; the types come from `@hey-api/openapi-ts` (0.99.0 here).

Open-Meteo's operation has no `operationId`, so its function is named from its method and path, `getV1Forecast`, and its module after the host serving the document, `raw`. The function's doc comment is the operation's summary, else its description, else a stock sentence, the first line alone with any `*/` escaped, and each parameter's description rides its field. A list goes on the wire as one query pair per value, whatever the document says of `explode`: Open-Meteo's says `false` for `daily`, and each name still goes as a `daily` pair of its own. A tool's function hands back the server's result through an `as` cast that checks nothing.

A remote tool's function and a secured operation's take an optional `account`, for several accounts at one provider. One step beside the generator asks a model, the onboarding of a document that authenticates or of a server that refused the anonymous fetch: the coding assistant judges the operator's instructions, the scopes the work needs and the help url ([`cernanto/compile/prepare.cern.md`](../../cernanto/compile/prepare.cern.md)).

The session's folder holds the agent's own code, the previous compile's when it amends, and declarations alone for everything the agent uses. Each generated module's twin (DeepWiki's is `src/mcp/deepwiki.d.ts` in the compile's workspace) comes from TypeScript's declaration emit, keeping the doc comments and dropping the module's head comment, the lane's summary and the server's instructions ([`cernanto/compile/workspace.cern.md`](../../cernanto/compile/workspace.cern.md), step 8). A granted API's url written into a string is the determinism scan's finding CE236, a way around the module, unjournaled ([`cernanto/compile/gates.cern.md`](../../cernanto/compile/gates.cern.md)).

In a task, a service or a worker, each operation is one record of the agent's journal, of at most 8 MiB, which a replay reads instead of asking the provider again; a job keeps no journal ([Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits)). A local server, granted by its command (`mcp:TG_API_HASH=abcd npx -y @chaindead/telegram-mcp`), runs as a child of the agent's own process and must be on every machine of the plane ([What an agent works with](../WRITING-AGENTS.md#what-an-agent-works-with)). A deploy of a current package fetches nothing, so a moved document waits for the agent's next compile ([Changing a deployed agent](../WRITING-AGENTS.md#changing-a-deployed-agent)).

## The limit: a document is one server

Every operation is called at the document's server: the first in its own list of servers, or, for a document like Open-Meteo's that names none at its top level, the first server its paths name. A document whose operations name different servers is refused at its compile, so no operation carries the account's credential to another host:

```text
the document <document url> calls <the operation's function name> at <its base url> and its other operations at <the document's base url>: one document is one server and one account; grant each server's document apart
```

A secured operation can still pick another named account at that server through its `account` argument.

## Try it

DeepWiki's example needs no account and no model sign-in, and its package in the clone is verified, so a deploy lands it as it is. With `cernanto dev` running ([Quickstart](../../README.md#quickstart)), from the `agents/` folder of a clone:

```sh
cernanto deploy examples/connections/deepwiki
cernanto call examples/connections/deepwiki ask owner=facebook name=react "question=How does the reconciler decide which components to re-render?"
cernanto trace examples/connections/deepwiki
```

In the trace, look for two `mcp deepwiki` steps in the code's order; DeepWiki writes its own answers, so yours may read differently. With no plane at all, these print HubSpot's compiled code, the gym's job among it, and its tests:

```sh
cernanto compiled examples/connections/.cern/hubspot.cern
cernanto tests examples/connections/.cern/hubspot.cern
```

The OpenAPI half of the type-check works in a repository of yours too, since the types come from `@hey-api/openapi-ts`. For a service of yours, `cernanto search openapi <service>` or `cernanto search mcp <service>` prints the entry for `Uses:`; write a sentence of the work beside it, and with Claude Code, Codex, Antigravity or Grok Build signed in ([Coding assistants, model access and local services](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services)), `cernanto deploy <your agent's id>` compiles it.

## Where to go next

- Accounts and sign-ins, and [HubSpot's example](../../agents/examples/connections/hubspot/README.md#connect) for a secured document's first ask.
- Serving an API, where an `Implements:` line makes an agent a document's server ([Implementing an OpenAPI document](../WRITING-AGENTS.md#implementing-an-openapi-document)).
- The journal and snapshots ([Reaching the outside world](../WRITING-AGENTS.md#reaching-the-outside-world)).
- Search and the registry, for finding a grant.
- [Examples on real services](../../agents/examples/connections/README.md): eleven agents, each a short source beside its package.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
