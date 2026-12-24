# Judgments: the code asks a model one typed question and branches on its answer

[Documentation](../README.md) · [Project README](../../README.md)

Say you run a surf school, and every evening an agent answers the question your students ask: is tomorrow's lesson on? It's written the usual way, a model in a loop with a tool for the marine forecast, and the model drives. It decides when to call the tool and with which values (the beach's coordinates and the day), reads what comes back, decides whether the waves will do, writes the answer and decides when it's done. Every turn sends the instructions and the tool's definition back to the model with the whole conversation so far, and you pay for every turn. Say it gets all of that right 999 evenings in 1,000. On the thousandth evening it asks for today's forecast instead of tomorrow's, reads a gentle swell, and tells twelve beginners the lesson is on. Nobody looked at tomorrow's sea.

Why that conversation grows with every turn is the subject of the guide _What a model sees_; this one is about who decides the steps. A loop is the right shape for open-ended work, where nobody can list the steps before the model has seen the case. Cernanto has [a loop agent](LOOP-AGENTS.md) for that work. Tomorrow's lesson isn't that kind of work. Its steps were known the day you wrote the agent, and the one part that might need a model is a question in the middle: will these waves do? I'd rather a model answer that question than drive the whole evening.

Cernanto is a new programming language whose sources are plain English. Its compiler uses a model too, the coding assistant, but it decides once, at the compile: which calls the code makes, in what order and with what data, and what each judgment is asked. Where the work needs a model at run time, the compiled code asks it one typed question and takes the branch the answer picks. The model can't add a step or call a tool. For this guide we wrote one source, a surf check, and compiled it four times with nothing changed but its grants. Granted no model, its code compared the waves with two numbers of its own. Granted a decision, it asked `decideIf`, and the live tests caught its first code handing that decision numbers with no standard. In all four, the day is chosen by code. Here's the one granted both, with its other lines cut:

```ts
const forecast = await getV1Marine({
  query: {
    latitude: String(lat),
    longitude: String(lon),
    daily: ['wave_height_max', 'wave_period_max'],
    timezone: 'auto',
    forecast_days: 2,
    length_unit: 'metric',
  },
});
...
const date = forecast.daily?.time?.[1];
...
const good = await decision.decideIf(
  context,
  'Tomorrow is a good day to surf: the waves are big enough to ride and come in long enough in period to carry a surfer.',
  { certainty: 0.5 },
);
```

It asks for two days of forecast in the beach's own time zone and reads the second. One of its tests asked about a beach in Hawaii and got 5 December as tomorrow. In the same minute, the code read the 6th for a beach in Sydney. The surf check's compiles, tests and calls below are recorded.

## What a model can be asked

A source asks for a judgment by granting the agent that makes it on its `Uses:` line, and its sentences describe only the work ([The built-in agents](../WRITING-AGENTS.md#the-built-in-agents)). A decision, `cernanto/decision`, answers a branch. `cernanto/llm` reads a value out of content or writes a text. A question about the world goes to `cernanto/search`, which answers with a report of what the web says. Every function takes the context first (the whole of what is known for the question), then a constant prompt that embeds no value, then what a decision decides over, and its settings last. Each answers with a type the next line of code works with. The table pairs each function with a sentence from an example's source and the call the compile wrote for it, taken from `code/index.ts` in the package beside each source, under `.cern/`:

| Function       | The next line gets                                          | The source says                                                                                                                                     | The call in its package                                                                                                                                                         |
| -------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `decideIf`     | a `boolean`, for an `if`                                    | "whether they say the item is unused" ([refund desk](../../agents/examples/workflows/refund-desk.cern.md))                                          | `decision.decideIf({ message }, 'The customer says the item is unused.')`                                                                                                       |
| `decideWhich`  | one of the options, typed as their union, for a `switch`    | "decide what the customer asks for, a return, a refund, an exchange or something else" (refund desk)                                                | `decision.decideWhich({ message }, 'What does the customer ask for in the message?', ASKS)`                                                                                     |
| `decideLevel`  | one of the levels, typed as their union, for a comparison   | "place it on the scale cosmetic, inconvenient, blocking, data loss, from least to most" ([severity](../../agents/examples/basics/severity.cern.md)) | `client.decideLevel({ report: text }, 'How severe is the problem described in the report for the customers: cosmetic, inconvenient, blocking, or data loss.', SEVERITY_LEVELS)` |
| `decideFilter` | the code's own items that pass, best first, a `T[]`         | "choose the handbook pages that answer it" ([helpdesk](../../agents/examples/workflows/helpdesk.cern.md))                                           | `decision.decideFilter({ question: q }, 'The handbook page contains the answer to the question.', pages, { minItems: 1 })`                                                      |
| `decideRank`   | the code's own items in order, best first, a `T[]`          | "and, among them, the one page the answer comes from" (helpdesk)                                                                                    | `decision.decideRank({ question: q }, 'The page is the one the answer to the question mainly comes from.', relevant, { maxItems: 1 })`                                          |
| `llmList`      | a `string[]`                                                | "the sources you used" ([fact check](../../agents/examples/basics/fact-check.cern.md))                                                              | `llmList({ report }, 'Which published sources (urls or titles) does the report cite or read?')`                                                                                 |
| `llmNumber`    | a `number`                                                  | "the total paid" ([expense desk](../../agents/examples/workflows/expense-desk.cern.md))                                                             | `llmNumber(context, 'What is the total paid on the receipt in the picture, in euros?')`                                                                                         |
| `llmDate`      | a `string` the `Date` constructor accepts                   | "the date of purchase" (expense desk)                                                                                                               | `llmDate(context, 'What is the day the receipt in the picture shows as the date of purchase?')`                                                                                 |
| `llmConcise`   | a `string`, the shortest answer                             | "the merchant" (expense desk)                                                                                                                       | `llmConcise(context, 'What is the name of the merchant on the receipt in the picture?')`                                                                                        |
| `llmDetailed`  | a `string`, a full text                                     | "write the answer from those pages" (helpdesk)                                                                                                      | `llmDetailed({ question: q, pages: relevant }, 'Answer the question using only the handbook pages. Write a concise answer drawn from the pages.')`                              |
| `aiSearch`     | a `string`, a report of what the web says, with its sources | "check it against published sources" (fact check)                                                                                                   | `aiSearch({ claim: text }, 'Check the claim against published sources: say whether the sources support it, contradict it, or do not settle it, and list the sources read.')`    |

`decideWhich` and `decideLevel` answer with one of the exact strings the code passed. The answer is typed as their union when the list is a literal or `as const`, as the refund desk's `ASKS` and the severity example's `SEVERITY_LEVELS` are. The severity source also says "page at blocking or worse", and that became a comparison beside the judgment, `page: SEVERITY_LEVELS.indexOf(severity) >= SEVERITY_LEVELS.indexOf('blocking')`. The model places the incident on the scale, and the code decides whether to page.

The `cernanto/llm` contract draws the line: "A decision (a yes or no, one of named options, a level on a scale, the items of a list that pass a statement or their order) belongs to `cernanto/decision`, never here. There is no structured-object judgment: an object is compiled from one focused judgment per field, assembled in code." The expense desk's three readings follow that rule. A question about the world goes to `cernanto/search`, and its report then rides a judgment's context as a claim, which is how the fact check's two decisions read it. In the decision contract's words, "What TypeScript can compute is written as TypeScript."

The comparison example writes one refund policy both ways ([its README](../../agents/examples/comparison/README.md)), and its table says what runs the decision. In the loop written by hand, it's "the model, choosing tools turn by turn". In the compiled desk, it's "two bounded judgments (what is asked, whether the item is unused) recorded in the journal; the thirty days, the amount and the refund are code". Those two judgments are the refund desk's rows above. Its code checks the window with `(Date.now() - delivered.getTime()) / DAY_MS > 30` and refunds with `refundOrder(order.id, order.total)`. Whatever the judgments read in a message, the thirty days and the amount stay in the code.

### Who chooses the next lookup?

For a fixed procedure, use `cernanto/decision` to select among alternatives, `cernanto/llm` to extract or draft text, and `cernanto/search` to answer a question from the web. An invoice reviewer can compare 49 identical descriptions in code and ask a model about the one pair that differs. Give it only those two descriptions.

If a ticket describes uploads failing at only two offices, the right question could depend on a request log, a network path or a project quota. Let a read-only loop investigate and return evidence to an engineer. [Compare two IT tickets](LOOP-AGENTS.md#two-tickets-at-the-same-it-desk).

## How a judgment runs

`cernanto/llm` and `cernanto/decision/llm` call the coding assistant's `oneShot` directly. By default they use the same assistant as the compiler. Either can [select its own assistant](../RUNNING-A-PLANE.md#using-a-separate-assistant-for-values-or-decisions). On those two agents, a judgment generally goes like this, and the prompts of both turns are files you can open, under [`cernanto/llm/prompts/`](../../cernanto/llm/prompts/) and [`cernanto/decision/prompts/`](../../cernanto/decision/prompts/):

1. The code calls the function, and the agent refuses a bad input in words before anything reaches a model.
2. A first turn reasons in prose over the prompt and the context, rendered as one `Readable key: value` line per entry.
3. A second turn extracts the typed value under a JSON schema whose one field, `final_answer`, may be null. A null is the model's word that the information isn't available. A choice, a level, a filter and a rank come back as positions in the list the code passed, and the agent maps those positions back to the code's own values.
4. A null where a value is due, or a value that doesn't fit the type, fails the call with an error of kind `judgment-inconclusive`, which the calling code handles.

There are exceptions. A filter or a rank over no items runs no turn at all. A filter or a list with no minimum reads a null as the empty list. `llmNumber` also accepts a finite number given as a string. Whatever the engine, a judgment is a call. In a task, a service or a worker, the agent's journal records it, so a replay reads the recorded answer and never asks again. A job's body records nothing, so a judgment a job asks is traced, and it's asked again when the job's body runs again from the start ([How the agent lives](../WRITING-AGENTS.md#how-the-agent-lives)).

Which engine decides is a setting of the plane. A source grants `cernanto/decision` and names an engine only to pin one. A test may bind one by name, as [the search agent's](../../cernanto/search.cern.md) tests bind `cernanto/decision/llm`. To see the binding on your plane, run `cernanto config cernanto/decision`. The language-model engine answers with a single pick, so `certainty` changes nothing on it.

`cernanto/decision/model` sends each decision to a decision model, a kind of model made to judge and to answer in probabilities. Its `model` and `api-key` settings name the model and carry the provider's key: `typesafe/jev-latest` is TypeSafe's Jev, and OpenAI, Google, Cloudflare's Clef, a local Ollama and others are set the same way. It "reads text alone", and it logs each answer's probabilities as a debug line of its own trace, which is stored once that agent's traces are set to `debug` (`cernanto traces cernanto/decision/model debug`). On a decision model, `certainty` defaults to 0.7 unless the call or the engine's setting names another value. It's the probability a yes or no, or a chosen option, must reach. For a level, the engine adds the probability on the nearest level to the probabilities on the levels beside it. A filter keeps the items whose probability reaches it, and a rank always answers, with no cutoff. A yes or no or a chosen option that falls short is inconclusive. One setting moves every decision that names no engine to it: `cernanto config cernanto/decision default=cernanto/decision/model`. A consumer's code stays the same whichever engine serves ([the providers and their settings](../HOW-IT-WORKS.md#configuring-a-compatible-decision-endpoint)).

TypeSafe, the lab behind Jev, which it calls a System One model, puts the division of labor in one line: ["Jev makes judgments, code makes decisions."](https://typesafe.ai/blog/dont-call-it-a-decision-model) A source can also pin the engine for one agent with a sentence: "The desk's decisions are made by the implementor `cernanto/decision/model`." On 9 December 2026 we compiled a freight broker's desk twice, the second time with that sentence and Jev as the model. (The agent was called `cernanto/decision/jev` that day.) The code carries the id as a constant. We sent both desks the same four carrier messages, one run each on one machine, and the outcomes were the same. Each of the five decisions took between 7.0 and 11.4 seconds on the plane's default engine, a language model answered through the coding assistant, and between 0.2 and 0.4 seconds on Jev. The desk's four live tests took 2 minutes 10 seconds on the first engine and 45 seconds on the second. Reading the rate out of a carrier's message stayed with `cernanto/llm` in both runs, 5.1 to 9.4 seconds a reading: Jev picks among the answers a decision offers, and reading a value out of text and writing text are a language model's.

## One source, four compiles

Here's `surf-both`, with its license lines cut. The other three differ from it only in their title and their `Uses:` line:

```md
# Surf check (both)

Uses:

- openapi:https://raw.githubusercontent.com/open-meteo/open-meteo/main/openapi/marine.yml
- cernanto/decision
- cernanto/llm

Given a beach as latitude and longitude, answer whether tomorrow is a
good day to surf there and why, from the marine forecast of the waves
at the beach tomorrow, in the beach's own time zone: their highest
height and their longest period. Tomorrow is good when the waves are
big enough to ride and come in long enough to carry a surfer.
```

`surf-plain` grants Open-Meteo's marine document alone, `surf-llm` adds `cernanto/llm` and `surf-decision` adds `cernanto/decision`. The prose names neither agent, so the grants are the only thing that changed. We compiled all four from scratch in one deploy, in their own namespace on the dev plane, `docs-demo`, and deleted them afterwards. For each one, a second session of the coding assistant wrote the tests from the source and the contract without seeing the code. The tester on the plane then ran them live, against the real forecast:

| Grants beside the forecast | What decides "good"                           | Code attempts | Verified live in |
| -------------------------- | --------------------------------------------- | ------------- | ---------------- |
| none                       | two constants in the code                     | 1             | 38s              |
| `cernanto/llm`             | `llmConcise`, its text read as yes or no      | 1             | 1m11s            |
| `cernanto/decision`        | `decideIf`                                    | 2             | 1m34s            |
| both                       | `decideIf`, with `llmDetailed` for the reason | 2             | 2m07s            |

**No model granted.** The coding assistant turned "big enough to ride" and "long enough to carry a surfer" into two numbers, and the agent asks no model when it runs:

```ts
const MIN_HEIGHT_M = 0.6;
const MIN_PERIOD_S = 8;
...
const bigEnough = height >= MIN_HEIGHT_M;
const longEnough = period >= MIN_PERIOD_S;
const good = bigEnough && longEnough;
```

It also wrote them into the contract's doc comment: "Good means height of at least 0.6 m and period of at least 8 s." The session that wrote the tests had them there, and its one test passed as `answers with the forecast values, a verdict consistent with the thresholds, and tomorrow's local date`. The reason comes from a template, `` `Waves up to ${height} m with a period of ${period} s: big enough to ride and long enough to carry a surfer.` ``

**Only `cernanto/llm`.** With no decision granted, the yes or no went to a text judgment, even though the `cernanto/llm` contract assigns a yes or no to `cernanto/decision`. The code asks `llmConcise` to "Answer exactly yes or no." and reads the text that comes back, so any answer that doesn't start with "yes" counts as no. It asks `llmDetailed` for the reason at the same time, under `Promise.all`, so the reason is a second judgment of the same question and never sees the verdict:

```ts
const [verdict, reason] = await Promise.all([
  llmConcise(
    context,
    'Is tomorrow a good day to surf at this beach? It is good when the waves are big enough to ride and come in long enough to carry a surfer. Answer exactly yes or no.',
  ),
  llmDetailed(
    context,
    'Explain briefly whether tomorrow is a good day to surf at this beach, from the highest wave height and the longest wave period. It is good when the waves are big enough to ride and come in long enough to carry a surfer.',
  ),
]);
...
return { good: verdict.trim().toLowerCase().startsWith('yes'), reason };
```

It passed both its tests on the first attempt, but its verdict depends on how a string is spelled. The two compiles that granted a decision each needed a second attempt.

## The live tests caught a decision with no standard

Both compiles that granted a decision first handed `decideIf` the forecast's numbers with no standard to judge them by. In `surf-both`'s first round of live tests, this is the context its decision read for a beach in Sydney, as the decision engine rendered it for the model:

```text
Tomorrow: 2026-12-06
Highest wave height metres: 1.02
Longest wave period seconds: 9.6
```

The model answered, in its own words:

> The context gives no thresholds for what counts as "big enough" or "long enough," and I shouldn't supply those from outside knowledge. The measurements are there, but nothing in the context says whether they meet a surfing standard, so the statement can't be settled either way.

It ended its answer with `**not available**`, and the decision failed as inconclusive. That's the contract doing what it says: "A fact the context lacks fails the call as inconclusive rather than being guessed." The test failed with it. Here's the deploy's log, with the second round cut down to its result:

```text
11:14:01  surf-both          verify       FAIL answers a verdict, reason and tomorrow's numbers for a Sydney beach: the information is not available in the context  23s
11:14:01  surf-both          triage       who is at fault
11:14:12  surf-both          triage       the code  10s
11:14:12  surf-both          triage       the code finished
11:14:12  surf-both          fix code     the live tests fail
11:14:21  surf-both          fix code     fixed the live tests fail  10s
11:15:00  surf-both          verify       ok 2 tests passed  36s
11:15:00  surf-both          done         verified live  2m07s
```

The triage found the code at fault and sent the failure back to the code session. Its repair gave the decision a standard in words, and the next round passed both tests. `surf-decision` failed its first round the same way and passed after the same kind of repair. Its repaired code hands `decideIf` the beach, tomorrow's date, the two numbers and the standard. The reason comes from a template, picked by the boolean:

```ts
const context = {
  beach: { latitude: lat, longitude: lon },
  tomorrow: date,
  highestWaveHeightMeters: height,
  longestWavePeriodSeconds: period,
  rideabilityCriteria: {
    bigEnoughToRide: 'The highest wave height is at least about 0.5 meters; smaller waves are too small to ride.',
    longEnoughToCarry: 'The longest wave period is at least about 7 seconds; shorter periods are weak wind chop that cannot carry a surfer.',
  },
};
...
const good = await client.decideIf(
  context,
  'Tomorrow is a good day to surf: the highest wave height is big enough to ride and the longest wave period is long enough to carry a surfer, per the rideability criteria.',
  { certainty: 0.5 },
);
```

`surf-both`'s repair wrote its own standard: "the highest wave height is at least about 0.7 metres" and "the longest wave period is at least about 7 seconds". With both agents granted, each does its own part. `decideIf` answers the verdict, in the code at the top of this guide, and the boolean goes into the context of the text judgment that writes the reason:

```ts
const reason = await llmDetailed(
  { ...context, goodDaytoSurf: good },
  'In one or two sentences, explain why tomorrow is or is not a good day to surf, given the highest wave height and the longest wave period, and the verdict.',
);
```

## The same beach, asked four times

We asked all four about one beach, latitude 43.66 and longitude -1.44, for 2026-12-06. Every one answered `"good":true`, from waves up to 1.68 m with a period of 13.95 s, and gave these reasons (wrapped, with the `cernanto/llm` one cut after its first sentence):

```text
plain     Waves up to 1.68 m with a period of 13.95 s: big enough to ride and
          long enough to carry a surfer.
llm       Yes, tomorrow (2026-12-06) looks like a good day to surf. ...
decision  Tomorrow (2026-12-06) waves reach 1.68 m with a period up to 13.95 s:
          big enough to ride and long enough to carry a surfer.
both      Tomorrow (2026-12-06) is a good day to surf: the highest wave height
          of 1.68 m comfortably exceeds the ~0.7 m needed to be rideable, and the
          longest wave period of 13.95 s is well above the ~7 s needed to carry a
          surfer. Verdict: good day to surf.
```

The trace of the call to `surf-both` shows where its 14.1 seconds went. Cut from it: the trace's opening lines and the answer at its end, the call ids after each agent's name, and most of the reason:

```text
11:20:02  · openapi raw/getV1Marine  280ms

11:20:03  → Config
            Default of
11:20:03  ← Config  6ms
            Done

11:20:03  → Decision
            Decide if
            Prompt:   Tomorrow is a good day to surf: the waves are big enough to ride and come in long enough in period to carry a surfer.
            Settings:
              Certainty: 0.5
11:20:09  ← Decision  6.9s · $0.01 · claude-sonnet-5-5  cernanto/decision/llm
            true

11:20:09  → LLM
            Llm detailed
            Prompt: In one or two sentences, explain why tomorrow is or is not a good day to surf, given the highest wave height and the longest wave period, and the verdict.
11:20:16  ← LLM  6.9s · $0.01 · claude-sonnet-5-5  cernanto/llm
            Tomorrow (2026-12-06) is a good day to surf: the highest wave height ...
```

The forecast took 280 ms. The `Config` call, which took 6 ms, is the runtime asking which engine the plane binds for `cernanto/decision`, and the decision came back from `cernanto/decision/llm`. Both judgments ran on the same model, `claude-sonnet-5-5`, through two different agents, and each call took 6.9 seconds and cost $0.01. The `Certainty: 0.5` the code passed changes nothing on this engine. `surf-plain` asks no model, and in its live test its whole call took 309 ms.

## The model decided once

At the compile, the coding assistant decided which day reaches the decision, where each judgment sits, what it's given and what it's asked. The live tests ran those choices against the real forecast, the triage sent the failure back to the code session, and the package holds what passed. A later compile changes only what moved ([Changing a deployed agent](../WRITING-AGENTS.md#changing-a-deployed-agent)).

So `surf-plain`, which asks no model, takes the same path for the same forecast on every call, where the loop in the scene chose its path again every evening. Where a judgment chooses the branch, every call takes one of the paths the code wrote, and a fresh judgment can choose a different one of them on two calls. A recorded judgment is reused on a replay and never asked again. In the comparison example's words, "What the language records and reuses, it never re-asks; what it computes, it never asks at all." The tests prove only the cases they ran, and a judgment at run time is still the model's answer, typed and limited to the branches the code allows.

Granting an agent makes a judgment available, but it doesn't guarantee one. The Open-Meteo example's package asks `decideWhich` for its word for the sky, and its source names the agent for that: "one word for the sky (clear, cloudy, rain or snow), chosen with cernanto/decision". An earlier compile worked from that sentence reworded so that it no longer named the agent. Compiled from scratch, it wrote a table of the weather codes instead and asked no model, with `cernanto/decision` still on the `Uses:` line. The surf code above is what these four compiles wrote, and a compile of yours may write different code.

## Where it stops

Wherever a standard was written, the coding assistant chose it:

- 0.6 m and 8 s in the plain code and its contract
- "at least about 0.5 meters" and 7 seconds in the decision's context
- "at least about 0.7 metres" in the both variant's context, which its reason repeated as "~0.7 m"

`surf-llm` wrote no standard down, and its text judgment answered "big enough" by its own reading, where the decision had refused to. A passing test proves only what it checks. The plain variant's test held the verdict to 0.6 m and 8 s, and nothing asked whether those suit your students.

The source also set only lower bounds. In that same first round, the code whose decision refused Sydney answered yes for the beach in Hawaii, with waves of 3.3 m and a period of 11.2 s. Its model noted that the context set no thresholds and answered by "a general reading of those numbers". The reason written for that answer ended "though the context doesn't specify wind, tide, or skill-level factors". The Hawaii test, which is about the time zone, passed. For twelve beginners, the largest wave you'll accept is a rule, and a rule that matters goes in the source. The [expense desk](../../agents/examples/workflows/expense-desk.cern.md) says "an expense is approved when its total is two hundred euros or less". Its package, `agents/examples/workflows/.cern/expense-desk.cern`, holds that number as code beside the `llmNumber` reading in the table above:

```ts
const LIMIT_EUROS = 200;
...
if (total <= LIMIT_EUROS) {
```

A judgment can still answer wrongly inside its branch, and no measured rate says how often. The comparison example's measurement of its two desks, fifty cases run eight times, hasn't been run yet. The full list of limits is in [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits).

## Try it

Change the reach of an incident in [Severity](../../agents/examples/notebooks/severity.md) or match three readings to the original receipt in [Expense desk](../../agents/examples/notebooks/expense-desk.md). In each notebook, find the line of compiled code that applies the policy to the model’s answers.

You don't need a running plane to read compiled judgments. With the cli installed ([Quickstart](../../README.md#quickstart)), run this from `agents/` in a clone to print the helpdesk's code. In it, `decideFilter` keeps the handbook pages that answer a question, `decideRank` picks the one the answer comes from, `llmDetailed` writes the answer, and a `catch` answers that the handbook doesn't cover it:

```sh
cernanto compiled examples/workflows/.cern/helpdesk.cern
```

From the repository's root, `tar -xOf cernanto/.cern/decision.cern contract.d.ts` prints the decision contract, with each function's rules and an example.

To see the grants change the code, start `cernanto dev` with Claude Code, Codex, Antigravity or Grok Build signed in. In a new folder, save the source above four times, as `surf-plain.cern.md`, `surf-llm.cern.md`, `surf-decision.cern.md` and `surf-both.cern.md`. Give each its own title and the grants from its row of the table, and run `cernanto deploy` there. On a plane that has never held them, each compiles from scratch, as ours did, and the deploy prints the command that calls each. A plane that holds them from an earlier try hands their packages back with no compile, so to write them from their sources again, deploy with `--recompile`. `cernanto compiled surf-decision` then shows where its verdict comes from. Your results may differ from ours. Taking a grant off a source that's already compiled and deploying it again makes an amend of its code, which may keep more of the first code than a fresh compile would write.

Without Cernanto, take an agent you run and list each choice its model makes on every run: which tool, which values, which branch, when to stop. Then ask of each one whether it needs the case read, like what a customer's message asks for, or already has a rule you could compute, like a total against a limit or which day is tomorrow at a beach.

## Where to go next

- _What a model sees_, for what a judgment is given and why it answers from that alone.
- [OpenAPI and MCP as typed functions](OPENAPI-AND-MCP.md#the-loop-in-its-own-code), for the loop's side of a tool call.
- [Inside a compile](../inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage), for the triage behind the log above.
- [Contracts](../inside/CONTRACTS.md#the-contract-derived-from-the-code), for the doc comments a contract carries to the tests and to every caller.
- [Decision models: Jev and LLMs](../HOW-IT-WORKS.md#decision-models-jev-and-llms), for the settings that put decisions on a decision model.
- [The comparison](../../agents/examples/comparison/README.md), one refund policy as a loop and as compiled code.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
