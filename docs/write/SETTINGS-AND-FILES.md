<a id="settings-files-and-where-each-thing-goes-a-new-row-in-a-table-takes-a-deploy-that-writes-no-code"></a>

# What belongs in the source, a file or a setting?

[Documentation](../README.md) · [Project README](../../README.md)

Suppose the team that handles billing moves to a new chat channel. A month later the support desk adds a category for shipping. Who should get a reminder, and how long should the desk wait?

Those changes belong in different places. Edit the team table when a channel changes. Edit the source to add a category. Set the response window on the plane to change how long the desk waits. Only the first two changes require a deploy.

<a id="one-agent-three-places"></a>

## The rule, the team file and the response window

The support agent notifies the team responsible for a new ticket. If nobody replies in time, it sends one reminder ([`support-follow-up.cern.md`](../../agents/examples/workflows/support-follow-up.cern.md)):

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

In `code/index.ts` inside [the support package](../../agents/examples/workflows/.cern/support-follow-up.cern), the team schema requires all three categories and a triage channel.

```ts
const teamSchema = z.object({ name: z.string(), channel: z.string() });
const teamsSchema = z.object({
  teams: z.object({ billing: teamSchema, technical: teamSchema, 'account access': teamSchema }),
  triage: teamSchema,
});
```

For a known ticket, `followUp` reads the file, validates it and asks the model to classify the subject and body.

```ts
const { teams, triage } = teamsSchema.parse(JSON.parse(await readFile(teamsJson, 'utf8')));
const message = `Subject: ${ticket.subject}\n\n${ticket.body}`;
const category = await classify(ticket.subject, ticket.body);
```

An inconclusive classification goes to triage. Otherwise `const team = teams[category];` selects the team from the file.

The window is the setting, and its rule is a sentence of the source:

```md
The response window is the minutes
given with the request, else the minutes the configuration names under
`response-window-minutes`, else two days.
```

After notifying the team, the agent returns immediately if the ticket already has a response. Otherwise it calls `windowMinutes`.

```ts
async function windowMinutes(requested: number | undefined): Promise<number> {
  if (requested !== undefined) return requested;
  const { value } = await setting('response-window-minutes');
  debug('configured response window: %s', inspect(value, { depth: null }));
  if (value === null || value === undefined) return twoDaysInMinutes;
  return z.coerce.number().nonnegative().parse(value);
}
```

The request takes precedence. When it omits the window, a missing or null setting gives two days. The agent converts a configured value to a number and requires it to be nonnegative. **Zero is valid.** It skips the timed wait and can lead straight to a reminder if there is still no response. Negative numbers and nonnumeric text fail validation.

<a id="where-a-fact-goes"></a>

## Where should you make the change?

If Finance moves to another channel, update the entry in `teams.json` and deploy. The code that reads the table stays the same.

Adding a fourth kind of ticket changes the rule. The source lists three categories, the model can choose one of those three or none, and the schema expects those categories as keys. Add `shipping` to `teams.json` alone and the parser drops it. Rename a required key and every call fails. To add a category, change the English source so the compiler can update the code.

The rule of thumb, with the examples' facts:

- **A small, fixed fact the rule rests on** stays in the source, where the tests see it: the follow-up's three categories, the rooms and prices `rates` names in a sentence in [Contracts](../inside/CONTRACTS.md#the-contract-derived-from-the-code), and the grace and the cap of `late-fee` in [Inside a compile](../inside/INSIDE-A-COMPILE.md).
- **Data that grows or changes on its own**, a table or a set of pages the code reads, is a granted file: the houses, the teams, the helpdesk's handbook.
- **A value the operator chooses for a plane**, which the code handles whatever it is, is a setting: a response window, a channel, a model, the engine that answers `cernanto/decision`.
- **A credential your agent signs in with** is an account, kept by the auth agent, `cernanto/auth`.
- **What the work writes, or what must outlive a version,** belongs to an agent that owns storage ([Versions side by side](../inside/VERSIONS-SIDE-BY-SIDE.md#where-it-stops)).

Moving the desk's posts to Slack shows where the lines fall ([Provider settings](../../agents/examples/workflows/PROVIDERS.md#support-follow-up)). Which provider the desk posts on is the interface's own setting, `default`, so `cernanto config interfaces/chat default=examples/connections/slack` moves it with nothing recompiled. The Slack app's bot token and signing secret are an account, which the next call asks for. The channels in `teams.json` become Slack's channel ids, edited and deployed like Finance's move, and the app is invited to each of those channels in Slack.

## How a file reaches the code

A granted file goes from the tree to the line that reads it:

```text
support-follow-up/teams.json         in the workspace, beside the source
        |  the compile packs it
files/teams.json                     in the package, its hash in the manifest
        |  the plane prepares this copy's folder from the package
assets/teams.json, dist/assets.js    in that folder: the file, and a module that exports its path as teamsJson
        |  the version's copies boot from that folder
readFileSync(teamsJson, 'utf8')      the code reads the file and checks it at every call
```

A path on `Uses:` is read from the source's folder, or from the workspace root when it starts with `/`. A grant that ends with `/` is a folder: its files are packed, and `dist/assets.js` exports it as a record of paths keyed by each file's path inside the folder. The helpdesk grants `file:helpdesk/docs/` and its code reads every page of `docs`; the language-model agent, `cernanto/llm`, grants `file:llm/prompts/` and its code reads each prompt as `prompts[name]` (each in its package's `code/index.ts`, `agents/examples/workflows/.cern/helpdesk.cern` and `cernanto/.cern/llm.cern`). A file the Tests section grants rides with the tests, under `tests/assets/` in the package, and a change of it is read as a change of the Tests section ([`change.cern.md`](../../cernanto/compile/change.cern.md)).

## How a setting reaches the code

You can change a setting directly. In the web UI, open the agent's **Settings** tab and choose **Config** ([An agent's tabs](../UI.md#an-agents-tabs)), or use the CLI command below. Omit `=60` to read the current value.

```sh
cernanto config examples/workflows/support-follow-up response-window-minutes=60
```

Cernanto parses valid JSON values. It treats `60` as a number and `C01` as the text `C01`. Use `response-window-minutes=null` to remove the setting. `cernanto/config` keeps it under the agent that reads it, in that agent's namespace, so staging and production can run one package with two windows ([Run staging beside production with namespaces](../NAMESPACES.md#what-each-copy-keeps)). The agent grants `cernanto/config` and reads its own settings by their bare names, `setting` for one and `settings` for several. An unset value returns `null`. In that case the follow-up waits two days. An agent can read its own settings but can’t write them. If a name contains a slash or dot, the error says "a setting is one word under your agent; another agent's value comes through its function". Each request is marked secret. The trace shows that the agent requested a setting and how the request ended, but omits the name and value ([`config.cern.md`](../../cernanto/config.cern.md)).

Changing a setting requires no compile or restart. The code sees the new value the next time it reads that setting. The language-model agent's code reads its `model` and `effort` settings on every call. The follow-up reads its response window just before it starts waiting. Changing the setting won't shorten or extend a wait already in progress. The helpdesk's bot, a worker, reads its two channels once, before its loop (`code/index.ts` in `agents/examples/workflows/helpdesk/.cern/bot.cern`), so a new channel reaches it when its program runs again: `cernanto restart examples/workflows/helpdesk/bot`.

The follow-up's tests need no setting of their own: its Tests section has them give a minute with each request, which wins over the operator's window. A fact the tests need and the source must not carry, such as the Jira project they create tickets in, is a setting at the tester's place, the agent's id followed by `/tests`. The Jira example's Tests section grants `cernanto/config` on its own `Uses:` line and says "The project is the one the tests read from the configuration under `project`" ([`jira.cern.md`](../../agents/examples/connections/jira.cern.md)). The tests the second session wrote read it by its bare name before any case runs, through the same `setting` the agent's code imports (`tests/examples-connections-jira.test.ts` in `agents/examples/connections/.cern/jira.cern`, its checks of the value cut):

```ts
before(async () => {
  const { value } = await setting('project');
  ...
});
```

The operator sets it once per plane, at the key `examples/connections/jira/tests/project`, as the example's [notebook](../../agents/examples/notebooks/jira.md#before-you-run) does:

```sh
cernanto config examples/connections/jira/tests project=SUP
```

The agent's test form, which the tests call, reads the agent's own settings, so the live round runs on the values the deployed agent reads, and the tester reads its own place alone. A deploy whose tests read a setting nobody set stops there, changes nothing, and prints the `cernanto config` line that sets it.

An account your agent signs in with is the auth agent's, asked for by the first call that needs it ([Accounts and sign-ins](ACCOUNTS-AND-SIGN-INS.md)). And the code has no road through the environment: the compile's determinism scan refuses any property of `process` in an agent's code, a job's `pid` and `kill` aside, with the hint "configuration comes from the arguments and from the plane's settings, read through cernanto/config" ([`gates.cern.md`](../../cernanto/compile/gates.cern.md)).

## Recorded: a new house in the table

The [guest example](OPENAPI-AND-MCP.md#where-each-value-comes-from) reads each house's coordinates and time zone from `houses.json`. The example change adds a house to the table.

```json
{ "name": "Lake Cabin", "latitude": 46.5, "longitude": 6.6, "timeZone": "Europe/Zurich" }
```

The CLI compares the file with the hash recorded in the package. When only the [granted file changes](../../cernanto/compile/change.cern.md), the compiler can recheck the existing code, reuse the tests and run them against the new data. The resulting package includes the changed file. The model still interprets the arrival date at runtime.

In this example, pass today's date as the date the guest wrote the message. On macOS or Linux, the shell can supply it.

```sh
cernanto call arrival-weather arrivalWeather 'message=We arrive tomorrow' sentOn="$(date +%Y-%m-%d)" 'house=Lake Cabin'
```

Look for tomorrow's date in `arrivalDay` and the forecast in `rainChancePercent`. To check which coordinates were used, inspect the [forecast call](OPENAPI-AND-MCP.md#where-each-value-comes-from) in the code.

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

[Inside a compile](../inside/INSIDE-A-COMPILE.md#three-more-deploys-and-what-each-one-kept) shows how the compiler handles two edits to a late-fee rule.

| Change                                         | What happens                                                                            |
| ---------------------------------------------- | --------------------------------------------------------------------------------------- |
| Reword a sentence without changing its meaning | The compiler can refresh the source in the package and keep the code.                   |
| Change a rule                                  | The compiler plans the change, amends the code and updates and runs the relevant tests. |
| Edit a granted file                            | The compiler rechecks the code and reruns the tests with the new file.                  |
| Change a setting                               | The next read sees the new value without a deploy.                                      |

## The model decided once

The support follow-up's code determines how to read the team table and validate the window. To see what passed, inspect `tests/support-follow-up.test.ts` and the `provenance.verified` field in the package. The tests use the sandbox CRM and chat. [Triage](../inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage) distinguishes a code problem from a problem with a test.

If you change a channel in `teams.json`, deploy the file so new calls can read it. If you change the window in the configuration, new calls see it when they read that setting. The compiled code already knows how to read both values. The agent in the opening example asks a model to read the table again for each message.

A model still answers the questions the code asks at run time. The follow-up asks for the category, and the guest agent asks for the arrival day. The answer has a type, and the code limits which branches it can take. Two runs can still interpret a new case differently. The tests cover only the cases they ran ([Judgments](JUDGMENTS.md#the-model-decided-once)).

## Where it stops

Each version runs with the file in its package. Deploy again to give the agent a changed file. A task's call already in flight finishes under the version it began on, with that version's file ([Versions side by side](../inside/VERSIONS-SIDE-BY-SIDE.md)). Data that changes between deploys belongs in a setting when the operator chooses it, or in an agent that owns storage when the work writes it.

A setting is kept under its namespace's name. One left under that name after the namespace is removed stays in the store, and a namespace made later under the same name reads it again ([Namespaces](../RUNNING-A-PLANE.md#namespaces) in Running a plane says how a setting is kept under a name the plane doesn't list).

## Try it

The [Support follow-up notebook](../../agents/examples/notebooks/support-follow-up.md) lets you inspect a stored reply, read the response window and override it for one ticket.

Run these commands from the `agents/` folder in your checkout. You only need the CLI.

```sh
cernanto contract examples/workflows/.cern/support-follow-up.cern
cernanto compiled examples/workflows/.cern/support-follow-up.cern
```

The first prints the follow-up's card, whose `files` line names `teams.json`, the file its package carries; in the second, find `teamsJson` and `setting(`. With `cernanto dev` running and a coding assistant configured for the call's one judgment ([Quickstart](../../README.md#quickstart)), set the window to a minute and call a seeded ticket, giving no window:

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

Look for `machine-checked change` on the deploy's `write code` line, and compare the answer's `channel` with your entry. The desk's [Make it yours](../../agents/examples/notebooks/support-follow-up.md#make-it-yours) changes a sentence of its rule too.

The split helps wherever your agent runs: move the table out of your prompt into a file your code reads and checks, and ask the model only the question the table can't answer.

## Where to go next

- [What an agent works with](../WRITING-AGENTS.md#what-an-agent-works-with), [The built-in agents](../WRITING-AGENTS.md#the-built-in-agents) and [Tests](../WRITING-AGENTS.md#tests) in Writing agents, the author's rules for grants, settings and a test's settings.
- [Inside a compile](../inside/INSIDE-A-COMPILE.md#when-the-code-is-written-again), for every road a later compile takes.
- [Accounts and sign-ins](ACCOUNTS-AND-SIGN-INS.md), for the accounts the auth agent keeps.
- [Run staging beside production with namespaces](../NAMESPACES.md#what-each-copy-keeps), for the settings each copy keeps.
- [The store](../inside/THE-STORE.md#what-is-kept-where), for what the plane keeps where.
- [Traces: on, debug or off](../WRITING-AGENTS.md#traces-on-debug-or-off), the Settings tab's third part, whose change starts an agent again as a new version.
- [CLI reference](../run/CLI.md#cernanto-config), for every option of `cernanto config`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
