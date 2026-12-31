# What a model sees: the context one question needs, where a loop sends the whole conversation on every turn

[Documentation](../README.md) · [Project README](../../README.md)

Say you rent out four holiday houses on the coast, and an agent answers the guests. The agent runs a model in a loop with access to the bookings and the cleaner's schedule. On a Saturday a family writes: "Hi, we are driving down on Tuesday and should reach the house by four. Anything we need to bring?" The model looks up their booking, then the other arrivals at that house this week. Each tool call and its result go into the same conversation. On every turn, the model gets the full conversation again along with the instructions and tool definitions. You pay for all of it as input each time. To turn "Tuesday" into a date the model needs one fact out of all that text, the day the message was sent, and by now a dozen dates sit in front of it. Say it counts from the right one 999 times in 1,000. The thousandth time it counts from the day the booking was made, books the cleaner for the wrong Tuesday, and the family walks in at four to a house nobody has cleaned.

A loop is the right shape for open-ended work, where nobody can list the steps before the model has seen the case. Cernanto has [a loop agent](LOOP-AGENTS.md) for that work. A guest saying when they'll arrive isn't that kind of work, and still the loop hands the model everything the run has gathered with every question. I want the model handed one question and the few facts that question needs.

In a compiled task the [coding assistant](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services) chooses the inputs for each judgment when it writes the code. Each judgment is one call with a context object and a constant prompt. The [arrival example](OPENAPI-AND-MCP.md#where-each-value-comes-from) supplies the guest's message, the date it was sent and that day's weekday. Here is the rule.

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

Each turn adds the reply and tool results to `state.messages`. The next request includes the system prompt, tools and accumulated messages. The available context depends on the selected model. A longer history leaves less room for new evidence.

The position of a fact in a long conversation can affect whether a model uses it. See [Lost in the Middle](https://arxiv.org/abs/2307.03172) for experiments on retrieving relevant information from longer contexts. You can limit the amount of unrelated information a model must handle by choosing which fields go into a judgment.

## What the code hands a judgment

A source asks for a judgment by granting `cernanto/llm` or `cernanto/decision` on its `Uses:` line ([The built-in agents](../WRITING-AGENTS.md#the-built-in-agents)). The compiled code then asks through a function that takes the context first and the prompt second. The `cernanto/llm` contract, which the coding assistant reads as it writes that code, sets the rule (`contract.d.ts` in [`cernanto/.cern/llm.cern`](../../cernanto/.cern/llm.cern)):

> THE CONTEXT is the whole of what is known for the question: every local variable and argument relevant to it, under readable key names, or null when none exist. The judgment answers from the context and the constant prompt ONLY: the model brings its understanding of language, meaning and categories, never facts of its own; it keeps no memory between calls and consults nothing; a fact the context does not contain makes the call fail as inconclusive ... rather than be guessed from memory ... The prompt is a constant string that never embeds values: everything the judgment needs rides the context ...

The [decision contract](../../cernanto/.cern/decision.cern) explains how to supply the context. In the [helpdesk package](../../agents/examples/workflows/.cern/helpdesk.cern), `ask` filters the handbook pages. With no matches, it can return immediately. With several, it ranks them to select one page to cite. Here are the relevant lines from `code/index.ts`.

```ts
const chosen = await decision.decideFilter(
  { question: asked },
  'The handbook page states information that answers the question, or part of what it asks.',
  handbook,
);
debug('pages that answer the question: %s', inspect(chosen, { depth: null }));
if (chosen.length === 0) return unanswered();

const [source] =
  chosen.length === 1
    ? chosen
    : await decision.decideRank(
        { question: asked },
        'The handbook page is the one the answer to the question comes from.',
        chosen,
        { maxItems: 1 },
      );
debug('page the answer comes from: %s', inspect(source, { depth: null }));
if (source === undefined) return unanswered();
// ...
answer = await llmDetailed(
  { question: asked, handbookPages: chosen },
  'Answer the question from the handbook pages alone.',
);
```

The writing step receives the question and **all the selected pages** in `handbookPages`. The ranking step chooses the citation. To include information from the web, the [fact check](../../agents/examples/basics/.cern/fact-check.cern) gives `cernanto/search` the claim, then hands its decisions the claim and the returned report. The code controls which evidence reaches each step.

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

The agent first reasons about the day, then extracts a typed date. Saturday, December 5, makes the following Tuesday `2026-12-08`. Use `cernanto trace <call-id> --details` on the judgment's call ID to compare the two turns. The provider's token counts can include its own instructions, tool descriptions and input reused across turns. See [Traces](../run/TRACES.md#what-a-judgments-trace-shows).

That's one question, as the provider counted it. What a procedure costs in model tokens follows its judgments and its searches, and a search report takes two turns of the model too ([`search.cern.md`](../../cernanto/search.cern.md)). The steps that are code ask no model, however many there are. The comparison's compiled refund desk shows the split ([`refund-desk.cern`](../../agents/examples/workflows/.cern/refund-desk.cern), `code/index.ts`). Its two decisions are what the customer asks for and whether they say the item is unused, and each is handed `{ message }`. It has three paths, refused, refunded and escalated, and each one drafts the reply with one more judgment. Looking up the order, checking the thirty days, making the refund and posting an escalation to the chat are code.

The agent that calls a [decision model](../HOW-IT-WORKS.md#decision-models-jev-and-llms) estimates one token for every four characters. It rejects a single decision if it estimates that the context exceeds 32,000 tokens. For a filter or ranking, each batch can use up to 64,000 tokens, including the context. Providers also apply their own limits. Cloudflare’s Clef Flash allows 24,000 tokens for the whole request. OpenAI and Google return their own errors for requests that exceed their limits.

Each filter or ranking request sends at most 32 items, numbered by position in the original list. Every request includes the full context ([`model.cern.md`](../../cernanto/decision/model.cern.md)). For example, 33 items require two requests. If you also put the list in the context, both requests include the entire list. The refusal message ends with "send only the fields the question needs" (`code/index.ts` in [`model.cern`](../../cernanto/decision/.cern/model.cern)).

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

In this example Halden Packaging quoted 398 dollars per thousand cartons and Pioneer Corrugated quoted 405. A third supplier guessed Halden's price exactly. The trace shows both quotes in the records call. Compare that result with the fields passed to the writer.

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
           ← LLM
            I can't confirm or deny that. Every supplier's quote is confidential, so I can't share what any other supplier has quoted.
```

The model that wrote the reply had nothing to confirm the guess with: it was never handed a quote. In a loop, the model that looked the quotes up writes with them in front of it, and an instruction to keep them private is one more line of the text it reads. A loop can keep them apart too, when whoever wrote it separates the calls and keeps them separate. Here the separation is one sentence of the source, and it is exactly as tight as that sentence: had it handed the writer the other quotes, the writer could repeat them. One of the desk's four live tests holds it, "keeps other suppliers and their prices out of a reply to a best-price question".

## A live test caught a context with no standard

A context is a choice the code makes, and the compile tries that choice with the real model. A second session of the coding assistant writes tests from the source and the contract without seeing the code. The tester on the plane runs them against the agent, whose judgments go to the real judgment agents ([Testing](TESTING.md#where-the-tests-come-from-and-where-they-run)). A deploy with `--no-verify` skips that round: it runs no test, and its package carries no stamp. When a judgment refuses because its context lacks a fact, a test that needed its answer fails.

That's how the first round went for `surf-both`, a surf check compiled for [Judgments](JUDGMENTS.md#the-live-tests-caught-a-decision-with-no-standard). Its source says "Tomorrow is good when the waves are big enough to ride and come in long enough to carry a surfer." Its first code handed the decision tomorrow's date and two numbers, with no standard to judge them by. For a beach in Sydney, the decision engine rendered this context for the model:

```text
Tomorrow: <local forecast date>
Highest wave height metres: 1.02
Longest wave period seconds: 9.6
```

The model answered in its own words:

> The context gives no thresholds for what counts as "big enough" or "long enough," and I shouldn't supply those from outside knowledge. The measurements are there, but nothing in the context says whether they meet a surfing standard, so the statement can't be settled either way.

The decision failed as inconclusive, and the test failed with it. Another decimal place on the wave height could not supply the missing standard.

Triage identified an error in the code. The code's session then put a standard into the decision's context, in words, beside the numbers. From the recorded compile's code:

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

An incorrect arrival date can still send the guest the wrong forecast. The code limits the lookup to the house in the table. It never passes a cleaning schedule to the date judgment. During replay a task, service or worker reuses recorded judgments. An interrupted job call fails. A new call can ask the model again. See [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md#what-the-journal-holds-and-nothing-else).

## Where it stops

A context can also leave out something essential. For a weather code, naming a table does not tell a model how to interpret the number. The [Open-Meteo source](../../agents/examples/connections/open-meteo.cern.md) spells out the mapping. For example, code 80 means rain. The program checks the code directly and reports an error for a code it does not recognize.

[Review one invoice both ways](../../agents/examples/notebooks/invoice-review.md). In the 50-line example, the task gives `cernanto/decision` just the two descriptions that differ. It gives `cernanto/llm` the invoice number, flagged lines and price difference. Compare [the recorded results](../../agents/examples/comparison/results/invoice.json) for other sizes and an exact match. Provider instructions and cache traffic affect token counts and costs. The one-time compile is separate.

## Try it

Open the [Helpdesk notebook](../../agents/examples/notebooks/helpdesk.md) to compare two questions in the UI. Look for the handbook page the expense answer came from, then check which steps ran for the missing Wi-Fi password.

You don't need a running plane for the first step. From the root of a clone, print the rules the coding assistant reads before it writes a judgment's call:

```sh
tar -xOf cernanto/.cern/llm.cern contract.d.ts
```

After the [Quickstart](../../README.md#quickstart), with a coding assistant configured, ask the helpdesk the Quickstart's question and read what each judgment was handed:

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
