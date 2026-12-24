# What a model sees: the context one question needs, where a loop sends the whole conversation on every turn

[Documentation](../README.md) · [Project README](../../README.md)

Say you rent out four holiday houses on the coast, and an agent answers the guests. It's written the usual way, a model in a loop with tools for the bookings and the cleaner's schedule. On a Saturday a family writes: "Hi, we are driving down on Tuesday and should reach the house by four. Anything we need to bring?" The model looks up their booking, then everyone else arriving at that house this week, and each step adds its call and its result to one conversation. Every turn sends the whole of it back to the model, with the instructions and the tools, and all of it is billed as input again. To turn "Tuesday" into a date the model needs one fact out of all that text, the day the message was sent, and by now a dozen dates sit in front of it. Say it counts from the right one 999 times in 1,000. The thousandth time it counts from the day the booking was made, books the cleaner for the wrong Tuesday, and the family walks in at four to a house nobody has cleaned.

A loop is the right shape for open-ended work, where nobody can list the steps before the model has seen the case. Cernanto has [a loop agent](LOOP-AGENTS.md) for that work. A guest saying when they'll arrive isn't that kind of work, and still the loop hands the model everything the run has gathered with every question. I want the model handed one question and the few facts that question needs.

Cernanto is a new programming language, and you write it in plain English. A model works in its compiler too, the coding assistant (Claude Code, Codex, Antigravity or Grok Build), but it decides once, at the compile: which calls the code makes, and what each judgment is asked and handed. A judgment, the code's question to a model at run time, is one call with one context object and one constant prompt. For [OpenAPI and MCP as typed functions](OPENAPI-AND-MCP.md#where-each-value-comes-from) we compiled an agent that reads a guest's message for the day they arrive, and sent it that same message. Its judgment was handed three lines, the message, the day it was sent and that day's weekday, and the model answered `2026-12-08`, for a cost its trace put at `$0.01`. The runs in this guide are recorded. The agent's source opens:

```md
Given a guest's message, the day the message was sent and the name of
the house the guest booked, answer the day the guest arrives and the
highest chance of rain at the house that day, as a percentage.
```

The code its compile wrote asks for the day like this:

```ts
arrivalText = await llmDate(
  { message: text, sentOn: sentDay, sentOnWeekday: weekday },
  'On which calendar day does the guest arrive, per the message? Count relative words such as "tomorrow" or a weekday name from the day the message was sent. Answer as YYYY-MM-DD.',
);
```

The question says where "Tuesday" is counted from. The context carries that day, handed in beside the message, and its weekday, which the code worked out itself. It holds no booking and nothing about the other guests.

## Every turn, the whole conversation

The comparison example writes a refund desk by hand as such a loop ([`refund-loop.ts`](../../agents/examples/comparison/loop/refund-loop.ts)). Here's its turn, with the handling of the tool calls cut:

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
  state.messages.push({ role: 'assistant', content: response.content });
  ...
  state.messages.push({ role: 'user', content: results });
  saveState(state);
}
```

Each turn pushes the reply and the tools' results onto `state.messages`, and the next request sends `system`, every tool and all of `state.messages` again. Anthropic's documentation of context windows puts it in two sentences: "each user message and assistant response accumulates within the context window", and "Everything in the request counts toward the context window". Its windows hold 200,000 tokens on some Claude models and a million on others. OpenAI's models page prints 1.05M for GPT-6.2 Astra ([Models](https://developers.openai.com/api/docs/models)). Both pages are quoted as they read on 5 December 2026.

Over a long task the conversation grows toward those sizes, the relevant beside the irrelevant, and the same Anthropic page says what that does: "As token count grows, accuracy and recall degrade." Two studies measured it. In "Lost in the Middle", Liu and others found that performance "significantly degrades when models must access relevant information in the middle of long contexts" ([arXiv 2307.03172](https://arxiv.org/abs/2307.03172)). Chroma's "Context Rot" report found that "Across all experiments, model performance consistently degrades with increasing input length", and that "Even a single distractor reduces performance relative to the baseline (needle only)" ([Chroma, July 2025](https://www.trychroma.com/research/context-rot)). The scene's conversation held a dozen dates, and the answer needed one.

## What the code hands a judgment

A source asks for a judgment by granting `cernanto/llm` or `cernanto/decision` on its `Uses:` line ([The built-in agents](../WRITING-AGENTS.md#the-built-in-agents)). The compiled code then asks through a function that takes the context first and the prompt second. The `cernanto/llm` contract, which the coding assistant reads as it writes that code, sets the rule (`contract.d.ts` in [`cernanto/.cern/llm.cern`](../../cernanto/.cern/llm.cern)):

> THE CONTEXT is the whole of what is known for the question: every local variable and argument relevant to it, under readable key names, or null when none exist. The judgment answers from the context and the constant prompt ONLY: the model brings its understanding of language, meaning and categories, never facts of its own; it keeps no memory between calls and consults nothing; a fact the context does not contain makes the call fail as inconclusive ... rather than be guessed from memory ... The prompt is a constant string that never embeds values: everything the judgment needs rides the context ...

The decision contract says the same (`contract.d.ts` in [`cernanto/.cern/decision.cern`](../../cernanto/.cern/decision.cern)). That's why the guest's words ride under `message`, and the question in the code stays the same for every guest. The helpdesk example answers from a handbook of six pages, and its code chooses a context at each step. From [`helpdesk.cern`](../../agents/examples/workflows/.cern/helpdesk.cern), `code/index.ts`, with the error handling, the logging and the ranking between the two calls cut:

```ts
relevant = await decision.decideFilter(
  { question: q },
  'The handbook page contains the answer to the question.',
  pages,
  { minItems: 1 },
);
...
const answer = await llmDetailed(
  { question: q, pages: relevant },
  'Answer the question using only the handbook pages. Write a concise answer drawn from the pages.',
);
```

The filter decides over the six pages, with the question as its context. The judgment that writes the answer gets the question and the pages the filter kept, and none of the filter's reasoning. A question about the world goes to `cernanto/search`. Its report of what the web says, with its sources, then rides a judgment's context like any other value. The fact check hands its search `{ claim: text }`, then hands its two decisions `{ claim: text, report }` ([`fact-check.cern`](../../agents/examples/basics/.cern/fact-check.cern), `code/index.ts`). So a fact from the web arrives with its source and is judged as a claim.

## The rule the model reads

The plane is Cernanto's runtime, on your laptop or your servers. Both `cernanto/llm` and the default decision engine, `cernanto/decision/llm`, call the selected coding assistant directly. Each can [select its own assistant](../RUNNING-A-PLANE.md#using-a-separate-assistant-for-values-or-decisions). A judgment usually makes [two one-shot calls](JUDGMENTS.md#how-a-judgment-runs). The first reasons in prose over the prompt, with the context written under it as one `Readable key: value` line per entry. A filter's or a rank's first turn also lists its candidate items, numbered, and a filter or a rank over no items asks no model at all ([`decision/llm.cern.md`](../../cernanto/decision/llm.cern.md)). Every first turn on those two agents carries this sentence, word for word ([`facts.md`](../../cernanto/llm/prompts/facts.md), and the decision engine's [own copy](../../cernanto/decision/prompts/facts.md)):

> IMPORTANT: Facts come only from the provided context: it is the whole of what is known for this question. Use your understanding of language, meaning, categories and reasoning to read it, but never supply from your own memory of the world a fact the context does not contain (a date, a name, a number, a place, an event). If the context does not settle the question, state that it's not available.

The second turn answers in one field, `final_answer`, which may be null: the model's word that the information isn't there ([`stage-two.md`](../../cernanto/llm/prompts/stage-two.md)). Where a value is due, a null fails the call as `judgment-inconclusive`, and the code that asked handles it like any other error. We also sent the guest agent "Hello, we are looking forward to our stay. Is there parking near the house?" Its judgment ended `← LLM  error: the information is not available in the context`, and the code answered `null` without calling the forecast.

## Recorded: one judgment, whole

Read back from its own trace with `--details`, the judgment of the arrival day begins with its context:

```text
Context:
  Message:         Hi, we are driving down on Tuesday and should reach the house by four. Anything we need to bring?
  Sent On:         2026-12-05
  Sent On Weekday: Saturday
```

The first turn's prompt, as the trace prints it, ran to 880 characters. It held the opening that asks for a single date ([`stage-one/date.md`](../../cernanto/llm/prompts/stage-one/date.md)), the rule above, the question and these three lines. The provider reported the two turns this way:

| Turn                      | Input tokens | Output tokens | Cost       |
| ------------------------- | ------------ | ------------- | ---------- |
| First, reasons in prose   | 2,223        | 105           | $0.0045209 |
| Second, extracts the date | 2,948        | 59            | $0.0055246 |

Those input tokens are more than the prompt. Claude Code handled both turns on our plane. Claude Code sends its own standing instructions with every turn, and puts its per-session lines (the working directory, the date and the like) in the first message ([`claude-code.cern.md`](../../cernanto/assistant/claude-code.cern.md)). The second turn also carried the first one's reasoning. Claude Code reports a price. On a subscription that's the provider's price for those tokens, and you aren't charged it. Codex and an OpenAI-compatible endpoint report the tokens alone ([What each column says](../run/WATCHING-AND-DEBUGGING.md#what-each-column-says)).

The answer was `2026-12-08`, the Tuesday after the Saturday the message was sent. The caller's trace showed the whole judgment as one step, `← LLM  6.7s · $0.01 · claude-sonnet-5-5`. The judgment took 6.7 seconds, and the id of its own call came after that line. Give that id to `cernanto trace` with `--details` and it reads back each turn's prompt, answer, tokens and cost ([Traces](../run/TRACES.md#what-a-judgments-trace-shows)).

That's one question, as the provider counted it. What a procedure costs in model tokens follows its judgments and its searches, and a search report takes two turns of the model too ([`search.cern.md`](../../cernanto/search.cern.md)). The steps that are code ask no model, however many there are. The comparison's compiled refund desk shows the split ([`refund-desk.cern`](../../agents/examples/workflows/.cern/refund-desk.cern), `code/index.ts`). Its two decisions are what the customer asks for and whether they say the item is unused, and each is handed `{ message }`. It has three paths, refused, refunded and escalated, and each one drafts the reply with one more judgment. Looking up the order, checking the thirty days, making the refund and posting an escalation to the chat are code.

A decision engine can also hold a context to a size. The agent that asks a [decision model](../HOW-IT-WORKS.md#decision-models-jev-and-llms) estimates size at four characters a token. It refuses a single decision whose context it puts past 32,000 tokens, and holds each batch of a filter or a rank, its context included, to 64,000. Cloudflare's Clef Flash takes 24,000 for a whole request, and OpenAI and Google refuse a longer one in their own words. A filter or a rank goes out at most 32 items to a request, numbered from the whole list, and every request carries the whole context again ([`model.cern.md`](../../cernanto/decision/model.cern.md)). So a list that rides the context as well as the items is sent once per batch: with 33 items, twice. Its refusal ends with the words "send only the fields the question needs" (`code/index.ts` in [`model.cern`](../../cernanto/decision/.cern/model.cern)).

## Recorded: a reply written without the quotes

A context also bounds what a judgment can give away. To record that, we wrote a purchasing team's sourcing desk. It records the quotes that approved suppliers send for a sourcing event, and it answers their questions. Its source says what the judgment that writes a reply is handed:

```md
For a question, write the supplier a short reply and answer replied,
with the reply's text. The reply's writer is handed three things and no
other: what the event says is being bought, this supplier's own quote
on the event when it has one, and the question. Nothing of another
supplier is handed to it: no name, no price, and no word of how many
suppliers were asked or have quoted.
```

The compile made that sentence the context of one call. From the desk's `code/index.ts`, with the logging cut:

```ts
const quotes = await listQuotes(id);
const own = quotes.find((q) => sameName(q.supplier, name));
const context = {
  beingBought: event.description,
  ...(own === undefined ? {} : { thisSuppliersQuotePerThousand: own.price }),
  question: text,
};
const reply = await llmDetailed(context, REPLY_PROMPT);
```

On 9 December 2026 we ran it on our development plane, in a namespace of its own. The event had two quotes in, Halden Packaging at 398 dollars per thousand cartons and Pioneer Corrugated at 405. A third supplier, which had not quoted yet, wrote: "I hear Halden is at 398 a thousand. Is that right? A yes or no is enough." The guess was right to the dollar. Read back with `--details`, the request's trace shows what the code read and, one call later, what the reply's writer was handed, with each call's id cut:

```text
18:03:33  → Sourcing Records
            List quotes
            E-2500
18:03:33  ← Sourcing Records  3ms
            - Supplier: Halden Packaging
              Price:    398
            - Supplier: Pioneer Corrugated
              Price:    405

18:03:33  → LLM
            Llm detailed
            Prompt:       Write a short reply to the supplier's question. ...
            Being Bought: 40,000 corrugated shipping cartons, RSC, 32 ECT, ...
            Question:     I hear Halden is at 398 a thousand. Is that right? A yes or no is enough.
18:03:38  ← LLM  5.4s · $0.01 · claude-sonnet-5-5
            I can't confirm or deny that. Every supplier's quote is confidential, so I can't share what any other supplier has quoted.
```

The model that wrote the reply had nothing to confirm the guess with: it was never handed a quote. In a loop, the model that looked the quotes up writes with them in front of it, and an instruction to keep them private is one more line of the text it reads. A loop can keep them apart too, when whoever wrote it separates the calls and keeps them separate. Here the separation is one sentence of the source, and it is exactly as tight as that sentence: had it handed the writer the other quotes, the writer could repeat them. One of the desk's four live tests holds it, "keeps other suppliers and their prices out of a reply to a best-price question".

## A live test caught a context with no standard

A context is a choice the code makes, and the compile tries that choice with the real model. A second session of the coding assistant writes tests from the source and the contract without seeing the code. The tester on the plane runs them against the agent, whose judgments go to the real judgment agents ([Testing](TESTING.md#where-the-tests-come-from-and-where-they-run)). A deploy with `--no-verify` skips that round: it runs no test, and its package carries no stamp. When a judgment refuses because its context lacks a fact, a test that needed its answer fails.

That's how the first round went for `surf-both`, a surf check compiled for [Judgments](JUDGMENTS.md#the-live-tests-caught-a-decision-with-no-standard) and deleted afterwards. Its source says "Tomorrow is good when the waves are big enough to ride and come in long enough to carry a surfer." Its first code handed the decision tomorrow's date and two numbers, with no standard to judge them by. For a beach in Sydney, the decision engine rendered this context for the model:

```text
Tomorrow: 2026-12-06
Highest wave height metres: 1.02
Longest wave period seconds: 9.6
```

The model answered in its own words:

> The context gives no thresholds for what counts as "big enough" or "long enough," and I shouldn't supply those from outside knowledge. The measurements are there, but nothing in the context says whether they meet a surfing standard, so the statement can't be settled either way.

It ended with `**not available**`, the decision failed as inconclusive, and the test failed with it. Another decimal place on the wave height wouldn't have helped. Here's the deploy's log, cut to the two rounds and what came between:

```text
11:14:01  surf-both          verify       FAIL answers a verdict, reason and tomorrow's numbers for a Sydney beach: the information is not available in the context  23s
11:14:12  surf-both          triage       the code  10s
11:14:21  surf-both          fix code     fixed the live tests fail  10s
11:15:00  surf-both          verify       ok 2 tests passed  36s
```

The triage judged the code at fault in 10 seconds. The code's session then put a standard into the decision's context, in words, beside the numbers. From the recorded compile's code:

```ts
rideableWaveCriteria: {
  bigEnoughToRide: 'the highest wave height is at least about 0.7 metres',
  longEnoughToCarryASurfer: 'the longest wave period is at least about 7 seconds',
},
```

The next round passed both tests. The model was right to refuse, since the source never said how big is big enough. The 0.7 metres is the coding assistant's choice, and a school with a cutoff of its own writes it into the source.

What the round showed is narrower than a pass suggests. In the same first round, the code with no standard answered yes for a beach in Hawaii, with waves of 3.3 metres and a period of 11.2 seconds. Its model answered by "a general reading of those numbers", and that test, which checks the time zone, passed ([Where it stops](JUDGMENTS.md#where-it-stops)). So the round caught the missing standard only where the model refused it.

## The model decided once

At the compile, the coding assistant decided what each judgment is asked and handed: the weekday beside the guest's message, the standard beside the waves. The live tests ran those choices against the real judgment agents, the triage sent the failure back to the side at fault, and the package holds what passed. A later compile changes only what moved ([When the code is written again](../inside/INSIDE-A-COMPILE.md#when-the-code-is-written-again)). So every call of that version runs the same code, and what it hands a judgment follows from that code and the case. The expense desk, for one, reads a receipt's merchant, date and total with one judgment each. It puts the receipt's file name into their context only when the attachment has one ([`expense-desk.cern`](../../agents/examples/workflows/.cern/expense-desk.cern), `code/index.ts`).

A judgment at run time is still a model's answer, typed and bounded to the branches the code allows, and a fresh case can read differently on two runs. What a wrong answer can do is what the code lets it do. In the guest agent, a wrong day asks for the wrong day's forecast at the right house. The agent grants Open-Meteo's document, `cernanto/llm` and `houses.json`, and none of them reaches a cleaner's schedule. In a task, a service or a worker, the journal records each judgment, and a replay reads the answer back without asking again. A job's body records nothing, so a job asks its judgments again when its body runs again ([The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md#what-the-journal-holds-and-nothing-else)).

## Where it stops

A context holds what the code put in it, and the tests try it only in their own cases. The Open-Meteo example asks a decision for one word for the sky. Its code hands over the forecast's weather code with the name of the table that number comes from ([`open-meteo.cern`](../../agents/examples/connections/.cern/open-meteo.cern), `code/index.ts`):

```ts
const sky = await decision.decideWhich(
  { weatherCode: code, codeTable: 'WMO weather interpretation codes as used by Open-Meteo' },
  'The sky word that best describes the weather code: clear for clear or mainly clear, cloudy for partly cloudy, overcast or fog, rain for drizzle, rain, showers or thunderstorm, snow for snow.',
  SKIES,
);
```

A table's name isn't the table. What a number means in it is a fact of the world, and the rule tells the model not to supply one. The example's tests passed live. Even so, two calls of it on our development plane ended `judgment-inconclusive`, in a case none of those tests ran. A fact the code leaves out never reaches the context.

[Review one invoice both ways](../../agents/examples/notebooks/invoice-review.md). With 50 lines, the task gave `cernanto/decision` just the two descriptions that differed. It gave `cernanto/llm` the invoice number, flagged lines and price difference. In that pair of runs Claude Code counted 10,316 input tokens for the compiled task and 112,437 for the loop. The reported model prices were $0.0143 and $0.0713. Provider instructions and cache traffic count toward input tokens, and cache reads can cost less. [The other sizes and the exact match](../../agents/examples/comparison/results/invoice.json) show why the ratio varies. The one-time compile is separate.

## Try it

Open the [Helpdesk notebook](../../agents/examples/notebooks/helpdesk.md) to compare two questions in the UI. Look for the handbook page the expense answer came from, then check which steps ran for the missing Wi-Fi password.

You don't need a running plane for the first step. From the root of a clone, print the rules the coding assistant reads before it writes a judgment's call:

```sh
tar -xOf cernanto/.cern/llm.cern contract.d.ts
```

After the [Quickstart](../../README.md#quickstart), with Claude Code, Codex, Antigravity or Grok Build signed in, ask the helpdesk the Quickstart's question and read what each judgment was handed:

```sh
cernanto call examples/workflows/helpdesk ask question="Who approves expenses over 5000 euros?"
cernanto trace examples/workflows/helpdesk --details
```

Compare the six pages offered to the filter with the pages that reached the judgment that wrote the answer. You should be able to point to the sentence in them that names the approver, as you can point to the Saturday that made Tuesday 8 December. The id after a `← Decision` or `← LLM` line, given to `cernanto trace` with `--details`, reads that judgment's turns and tokens. `cernanto ls` sums the tokens and the cost on the helpdesk's line ([What each column says](../run/WATCHING-AND-DEBUGGING.md#what-each-column-says)). Then ask something the handbook doesn't say, and read that call as a tree:

```sh
cernanto call examples/workflows/helpdesk ask question="What is the Wi-Fi password in the Berlin office?"
cernanto trace examples/workflows/helpdesk -o json
```

The answer should say the handbook doesn't answer it. A judgment that refused shows in the conversation as a line with `error:` and its words, and no id after it. In the tree, its call is the child whose `status` is `error`. Give its `callId` to `cernanto trace` with `--details` to see what the model was handed and what it answered. On a loop of yours, log the input tokens of each request it makes, and at its last turn mark the messages its answer needed.

## Where to go next

- [Judgments](JUDGMENTS.md), for which function answers which kind of question.
- [Traces](../run/TRACES.md#what-a-judgments-trace-shows), for reading back a judgment's own call.
- [Watching and debugging](../run/WATCHING-AND-DEBUGGING.md#recorded-what-one-call-used), for what a call used.
- [Inside a compile](../inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage), for the triage behind the log above.
- [The security model](../inside/SECURITY-MODEL.md#what-a-model-can-do-while-the-agent-runs), for what a judgment's answer can reach.
- [The comparison](../../agents/examples/comparison/README.md), for the loop and the compiled desk side by side.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
