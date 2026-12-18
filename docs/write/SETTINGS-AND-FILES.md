# Settings, files and where each thing goes: a new row in a table takes a deploy that writes no code

[Documentation](../README.md) · [Project README](../../README.md)

`const teams = teamsSchema.parse(JSON.parse(readFileSync(teamsJson, 'utf8')));` is how the support follow-up reads its table of teams: from a file its source names, checked at every call, never from a prompt. Here's the other way, at a company that rents out holiday houses. Its agent reads a guest's "we arrive Friday" and answers the chance of rain at the house that day. Its prompt says how to read the arrival day and which forecast tool to call, and lists every house with its coordinates and time zone; the model's name and its API key sit in the code around it. Then the company takes on a lakeside cabin. That's one line of the table, but the table sits in the same text as the rules, and the model reads that text on every message. Nothing in the rules changed, yet what the model reads did, so you run your saved messages through again and read every answer. One day a cabin guest asks about Friday, the model reads the line above the cabin's, and the guest hears it'll be dry at a lake where it rains all day.

A prompt is a quick place for a table while you're still finding out what the agent should do, and the model reads it with no parsing code. Once the table settles, though, it's data, and a model shouldn't read what code can look up.

Cernanto, a new programming language whose sources are plain English, gives each of those things a place of its own. The rules are sentences of the source. A table is a file the source grants, packed into the agent's package and read by code. A value the operator picks for the plane your agents run on is a setting, and a key your agent signs in with is an account the auth agent keeps. The compiler uses a model too, the coding assistant, and it decides once, at the compile: it writes the code that reads the file and the setting, a second session writes tests from the source without seeing that code, and the tester on the plane runs them live before the package ships. After that, a new row reaches every new call with no model deciding how the table is read. We added a lake cabin to the table of the guest agent from [OpenAPI and MCP as typed functions](OPENAPI-AND-MCP.md#where-each-value-comes-from), `arrival-weather`, and deployed it again. Here's the recorded log's line for its code:

```text
12:24:36  arrival-weather  write code   machine-checked change: assets: ~1, +0, -0; re-gating the previous compile
```

No session wrote code or tests, and the deploy, live tests included, took 21 seconds.

## One agent, three places

Cernanto's support follow-up example puts a rule, a table and a setting each in its own place. It tells the team that handles a new support ticket, and reminds that team once when nobody responds in time ([`support-follow-up.cern.md`](../../agents/examples/workflows/support-follow-up.cern.md)):

```md
Uses:

- examples/sandbox/crm
- cernanto/decision
- file:support-follow-up/teams.json
- interfaces/chat
- cernanto/config
```

Its prose says "The teams by category and their channels are in the teams file", and no sentence repeats the table, `support-follow-up/teams.json`:

```json
{
  "teams": {
    "billing": { "name": "Finance", "channel": "#finance" },
    "technical": { "name": "Engineering", "channel": "#engineering" },
    "account access": { "name": "Support", "channel": "#support" }
  },
  "triage": { "name": "Support leads", "channel": "#triage" }
}
```

The package's `code/index.ts` (`agents/examples/workflows/.cern/support-follow-up.cern`) reads it like this, with the lines between cut, the ticket's read and the judgment among them:

```ts
import { setting } from './agents/cernanto-config.js';
import { teamsJson } from './assets.js';
...
const teamSchema = z.object({ name: z.string(), channel: z.string() });
const teamsSchema = z.object({
  teams: z.object({
    billing: teamSchema,
    technical: teamSchema,
    'account access': teamSchema,
  }),
  triage: teamSchema,
});
...
const teams = teamsSchema.parse(JSON.parse(readFileSync(teamsJson, 'utf8')));
...
const team = teams.teams[category];
```

The file is read and checked with zod at every call, and the team is looked up by the category. The model is asked one question, which category the ticket's subject and body fit, if any, and the table never reaches it.

The window is the setting, and its rule is a sentence of the source:

```md
The response window is the minutes
given with the request, else the minutes the configuration names under
`response-window-minutes`, else two days.
```

The code, once the team has been told:

```ts
if (ticket.responses.length > 0) return { ...base, outcome: 'response' };

let minutes = given;
if (minutes === undefined) {
  const { value } = await setting('response-window-minutes');
  const parsed = typeof value === 'string' ? Number(value) : value;
  minutes =
    typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0 ? parsed : TWO_DAYS_MINUTES;
}
```

`given` is the window the request brought. The request's minutes win, then the operator's, then the source's two days, and the code falls back to the two days for a value that isn't a positive number too. The setting is read only when a call gets this far: a ticket sent to triage has already returned, and so has one already answered, on the line above.

## Where a fact goes

Ask what a change of it should change. Say Finance moves to another channel. That's one entry of the table: you edit `teams.json` and deploy, and the code that reads it stays as it was. Say the company adds a fourth kind of ticket, shipping. That's a change of the rule. The source names the three categories, the judgment chooses among the same three or none, and the schema above carries them as the table's keys, so a `shipping` entry added to `teams.json` alone is dropped when the file is parsed, and a key renamed there fails every call. A new category is a change of the source, and the compile that reads it amends the code.

The rule of thumb, with the examples' facts:

- **A small, fixed fact the rule rests on** stays in the source, where the tests see it: the follow-up's three categories, the rooms and prices `rates` names in a sentence in [Contracts](../inside/CONTRACTS.md#the-contract-derived-from-the-code), and the grace and the cap of `late-fee` in [Inside a compile](../inside/INSIDE-A-COMPILE.md).
- **Data that grows or changes on its own**, a table or a set of pages the code reads, is a granted file: the houses, the teams, the helpdesk's handbook.
- **A value the operator chooses for a plane**, which the code handles whatever it is, is a setting: a response window, a channel, a model, the engine that answers `cernanto/decision`.
- **A credential your agent signs in with** is an account, kept by the auth agent, `cernanto/auth`.
- **What the work writes, or what must outlive a version,** belongs to an agent that owns storage ([Versions side by side](../inside/VERSIONS-SIDE-BY-SIDE.md#where-it-stops)).

Moving the desk's posts to Slack shows where the lines fall ([The real form](../../agents/examples/workflows/support-follow-up/README.md#the-real-form)). Which provider the desk posts on is the interface's own setting, `default`, so `cernanto config interfaces/chat default=examples/connections/slack` moves it with nothing recompiled. The Slack app's bot token and signing secret are an account, which the next call asks for. The channels in `teams.json` become Slack's channel ids, edited and deployed like Finance's move, and the app is invited to each of those channels in Slack.

## How a file reaches the code

A granted file goes from the tree to the line that reads it:

```text
support-follow-up/teams.json         in the workspace, beside the source
        |  the compile packs it
files/teams.json                     in the package, its hash in the manifest
        |  the plane lays the version's folder out from the package
assets/teams.json, dist/assets.js    in that folder: the file, and a module that exports its path as teamsJson
        |  the version's copies boot from that folder
readFileSync(teamsJson, 'utf8')      the code reads the file and checks it at every call
```

A path on `Uses:` is read from the source's folder, or from the workspace root when it starts with `/`. A grant that ends with `/` is a folder: its files are packed, and `dist/assets.js` exports it as a record of paths keyed by each file's path inside the folder. The helpdesk grants `file:helpdesk/docs/` and its code reads every page of `docs`; the language-model agent, `cernanto/llm`, grants `file:llm/prompts/` and its code reads each prompt as `prompts[name]` (each in its package's `code/index.ts`, `agents/examples/workflows/.cern/helpdesk.cern` and `cernanto/.cern/llm.cern`). A file the Tests section grants rides with the tests, under `tests/assets/` in the package, and a change of it is read as a change of the Tests section ([`change.cern.md`](../../cernanto/compile/change.cern.md)).

## How a setting reaches the code

A setting takes a shorter road. The operator writes it under **Config** in the agent's **Settings** tab of the web UI ([An agent's tabs](../UI.md#an-agents-tabs)), or from the cli, and the same command without `=60` reads it back:

```sh
cernanto config examples/workflows/support-follow-up response-window-minutes=60
```

The value is JSON when it parses as JSON, so `60` is a number and `C01` is the text `C01`, and `response-window-minutes=null` removes it. `cernanto/config` keeps it under the agent that reads it, in that agent's namespace, so staging and production can run one package with two windows ([Run staging beside production with namespaces](../NAMESPACES.md#what-each-copy-keeps)). The agent grants `cernanto/config` and reads its own settings by their bare names, `setting` for one and `settings` for several. A setting nobody set reads as `null`, and that's when the follow-up takes its two days. The agent writes none, and a name with a slash or a dot is refused with "a setting is one word under your agent; another agent's value comes through its function". Every ask carries the secret mark, so a trace shows that the agent asked and how the ask ended, and never the name or the value ([`config.cern.md`](../../cernanto/config.cern.md)).

A write compiles nothing and starts nothing again, so a new value reaches the code the next time it reads. The language-model agent's code reads its `model` and `effort` settings on every call. The follow-up reads its window when a call gets as far as the wait, and a call already waiting keeps the minutes it read, which the code handed to the wait. The helpdesk's bot, a worker, reads its two channels once, before its loop (`code/index.ts` in `agents/examples/workflows/helpdesk/.cern/bot.cern`), so a new channel reaches it when its program runs again: `cernanto restart examples/workflows/helpdesk/bot`.

The follow-up's tests need no setting of their own: its Tests section has them give a minute with each request, which wins over the operator's window. A fact the tests need and the source must not carry, such as the Jira project they create tickets in, is a setting at the tester's place, the agent's id followed by `/tests`. The Jira example's Tests section grants `cernanto/config` on its own `Uses:` line and says "The project is the one the tests read from the configuration under `project`" ([`jira.cern.md`](../../agents/examples/connections/jira.cern.md)). The tests the second session wrote read it by its bare name before any case runs, through the same `setting` the agent's code imports (`tests/examples-connections-jira.test.ts` in `agents/examples/connections/.cern/jira.cern`, its checks of the value cut):

```ts
before(async () => {
  const { value } = await setting('project');
  ...
});
```

The operator sets it once per plane, at the key `examples/connections/jira/tests/project`, as the example's [README](../../agents/examples/connections/jira/README.md#verify-it) does:

```sh
cernanto config examples/connections/jira/tests project=SUP
```

The agent's test form, which the tests call, reads the agent's own settings, so the live round runs on the values the deployed agent reads, and the tester reads its own place alone. A deploy whose tests read a setting nobody set stops there, changes nothing, and prints the `cernanto config` line that sets it.

An account your agent signs in with is the auth agent's, asked for by the first call that needs it ([Accounts and sign-ins](ACCOUNTS-AND-SIGN-INS.md)). And the code has no road through the environment: the compile's determinism scan refuses any property of `process` in an agent's code, a job's `pid` and `kill` aside, with the hint "configuration comes from the arguments and from the plane's settings, read through cernanto/config" ([`gates.cern.md`](../../cernanto/compile/gates.cern.md)).

## Recorded: a new house in the table

On 2026-12-05 we landed the guest agent's package as it stood in a namespace of its own on the dev plane, `docs-demo`, and deleted it after. Its compiled code takes each house's coordinates and time zone from `houses.json` and checks them with zod. We added one house to the file,

```json
{ "name": "Lake Cabin", "latitude": 46.5, "longitude": 6.6, "timeZone": "Europe/Zurich" }
```

and deployed again. Here's the log, cut to the agent's steps and the summary. The cut lines are the namespace line and the compile's header, the plan and the prepare, the round's deploy, the verify step's other lines (the pair it deployed, the tester's two calls of the agent, and the agent's two calls of the language-model agent), the store, the compile's closing line, and the trace's handle at the end of the last line with what follows it:

```text
arrival-weather: the granted file houses.json moved since the package was compiled; compiling it
12:24:36  arrival-weather  write code   machine-checked change: assets: ~1, +0, -0; re-gating the previous compile
12:24:36  arrival-weather  check code   ok entry, tsc, determinism, type-verify (resumed code)  1s
12:24:36  arrival-weather  write tests  reusing the deployed tests (1 file): the contract was kept and the Tests section is unchanged
12:24:37  arrival-weather  check tests  ok entry, tsc, determinism, type-verify  1s
12:24:46  arrival-weather  verify       tester  ✔ answers the day after tomorrow named by its weekday, with a chance from 0 to 100  6.7s
12:24:53  arrival-weather  verify       tester  ✔ answers null when the message names no arrival day  6.9s
12:24:53  arrival-weather  verify       ok 2 tests passed  14s
12:24:53  arrival-weather  done         verified live  18s

AGENT            WRITE CODE  WRITE TESTS  RUN TESTS  RESULT         TIME
arrival-weather  -           reused       2 ok       verified live  18s
done   1 agent verified live   21s
```

The cli found that the file no longer matched the hash the package records. The change record held that file alone, and a moved file alone asks for no judgment ([`change.cern.md`](../../cernanto/compile/change.cern.md)), so `WRITE CODE` reads `-`. The previous code passed the gates again in a second, and since the contract was kept and the Tests section hadn't moved, the deployed tests ran live and passed; the compile then wrote the package again beside the source, the new file in it. Each test's call asked the language-model agent for an arrival day: the agent still asks its model that at run time. Then we asked about the cabin:

```sh
cernanto call -n docs-demo arrival-weather arrivalWeather 'message=We arrive tomorrow' sentOn=2026-12-05 'house=Lake Cabin'
```

```text
{"arrivalDay":"2026-12-06","rainChancePercent":0}
```

A 0 percent chance doesn't show which coordinates the forecast was asked for, but the code does. [OpenAPI and MCP as typed functions](OPENAPI-AND-MCP.md#where-each-value-comes-from) quotes the agent's forecast call from its compiled code, filled from the house's entry:

```ts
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

So the cabin's coordinates and time zone came from the entry we added, read by code. The arrival day is still the model's answer, and what a wrong day can do is what the code lets it: ask for the wrong day's forecast at the right house.

A sentence costs more only where it moves the rule, as two recorded edits of `late-fee`'s source in [Inside a compile](../inside/INSIDE-A-COMPILE.md#three-more-deploys-and-what-each-one-kept) show, and a setting takes no deploy at all:

| What moved                                 | What follows                                                                               | As recorded                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| A sentence, reworded with its meaning kept | One judgment, then the package refreshed with no code edited                               | `late-fee`: done in 5s                                                     |
| A sentence of the rule, a policy edit      | A judgment plans the change, a session amends the code, the tests are updated and run live | `late-fee`'s cap, 10 to 15 percent: two lines in 11s, verified live in 43s |
| A granted file                             | The previous code gated again, the deployed tests run live                                 | `arrival-weather`'s houses: verified live in 18s, the whole deploy 21s     |
| A setting                                  | No deploy: the code reads it the next time it asks                                         | nothing to deploy                                                          |

## The model decided once

The coding assistant that wrote the follow-up's code, `claude-sonnet-5-5` at `medium` through Claude Code as its package's `provenance` records, had the teams file in its workspace, and it decided once how the table and the window are read, down to what a window that isn't a positive number falls back to. A second session that never saw that code wrote four tests from the source and the contract, and the tester on the plane ran them against the sandbox CRM and chat; the package's `verified` stamp records that they passed, on 2026-12-03. Had one failed, a triage would have judged where the fault lay: a fix sent to the code or to the tests, and the round run again, or, where the platform was at fault, the round run again once with no edit ([When a test fails: the triage](../inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)). The package keeps what passed, and a later compile changes only what moved, as the cabin's deploy did.

So a new channel in `teams.json`, deployed, or a new window in the configuration reaches every new call that reads it, and no model decides again how either is read, where the opening's agent has its model read the table again on every message. A model still answers where the code asks it at run time: the follow-up asks for the category, and the guest agent for the arrival day. That answer is typed and kept to the branches the code allows, a fresh case can read differently on two runs, and the tests prove only the cases they ran ([Judgments](JUDGMENTS.md#the-model-decided-once)).

## Where it stops

A granted file is packed into the package, so a version runs with the file it was deployed with, and a change of it reaches the agent by a deploy. A task's call already in flight finishes under the version it began on, with that version's file ([Versions side by side](../inside/VERSIONS-SIDE-BY-SIDE.md)). Data that changes between deploys belongs in a setting when the operator chooses it, or in an agent that owns storage when the work writes it.

A setting is kept under its namespace's name. One left under that name after the namespace is removed stays in the store, and a namespace made later under the same name reads it again ([Namespaces](../RUNNING-A-PLANE.md#namespaces) in Running a plane says how a setting is kept under a name the plane doesn't list).

## Try it

The [Support follow-up notebook](../../agents/examples/notebooks/support-follow-up.md) lets you inspect a stored reply, read the response window and override it for one ticket.

With no plane at all, from the `agents/` folder of a clone, with the cli installed:

```sh
cernanto contract examples/workflows/.cern/support-follow-up.cern
cernanto compiled examples/workflows/.cern/support-follow-up.cern
```

The first prints the follow-up's card, whose `files` line names `teams.json`, the file its package carries; in the second, find `teamsJson` and `setting(`. With `cernanto dev` running and Claude Code, Codex, Antigravity or Grok Build signed in for the call's one judgment ([Quickstart](../../README.md#quickstart)), set the window to a minute and call a seeded ticket, giving no window:

```sh
cernanto deploy examples/workflows/support-follow-up
cernanto config examples/workflows/support-follow-up response-window-minutes=1
cernanto call examples/workflows/support-follow-up followUp ticketId=T-7003
```

The package in the clone is verified and current, so the deploy lands it with no compile. Nobody has answered `T-7003`, so the call reaches the wait, reads your minute there and sends its reminder a minute later, where the default would wait two days; `response-window-minutes=null` puts the two days back. Then change the `technical` entry's channel in `examples/workflows/support-follow-up/teams.json`, deploy again, and call `T-7005`, which the tutorial's recordings classify as technical:

```sh
cernanto deploy examples/workflows/support-follow-up
cernanto call examples/workflows/support-follow-up followUp ticketId=T-7005 responseWindowMinutes:=1
```

Look for `machine-checked change` on the deploy's `write code` line, and compare the answer's `channel` with your entry. The desk's [Make it yours](../../agents/examples/workflows/support-follow-up/README.md#6-make-it-yours) changes a sentence of its rule too.

The split helps wherever your agent runs: move the table out of your prompt into a file your code reads and checks, and ask the model only the question the table can't answer.

## Where to go next

- [What an agent works with](../WRITING-AGENTS.md#what-an-agent-works-with), [The built-in agents](../WRITING-AGENTS.md#the-built-in-agents) and [Tests](../WRITING-AGENTS.md#tests) in Writing agents, the author's rules for grants, settings and a test's settings.
- [Inside a compile](../inside/INSIDE-A-COMPILE.md#when-the-code-is-written-again), for every road a later compile takes.
- [Accounts and sign-ins](ACCOUNTS-AND-SIGN-INS.md), for the accounts the auth agent keeps.
- [Run staging beside production with namespaces](../NAMESPACES.md#what-each-copy-keeps), for the settings each copy keeps.
- [The store](../inside/THE-STORE.md#what-is-kept-where), for what the plane keeps where.
- [Traces: on, debug or off](../WRITING-AGENTS.md#traces-on-debug-or-off), the Settings tab's third part, whose change starts an agent again as a new version.
- [The cli's commands](../run/CLI.md#cernanto-config), for every option of `cernanto config`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
