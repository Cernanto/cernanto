# Testing: an agent meets the real services it uses before it ships

[Documentation](../README.md) · [Project README](../../README.md)

How do you know an agent's tests test anything, when the session that wrote the agent also wrote them? Take support at a company that makes booking software for dental clinics, and an agent you've written that follows up on new tickets: a model with a prompt and tools. It tells the team that handles each ticket and reminds that team once after two days of silence, and the prompt says an answer counts even when it came before the agent looked. An eval of its sorting passed, and the coding session that wrote the agent also wrote its tests, against a mock of the ticket system that starts every test empty. Most tickets wait an hour for a person. One was answered from a colleague's phone a minute after it came in, before the agent read it, and the model looked only for answers that came later. Two days on, the agent reminds the technical team about a clinic whose calendar they fixed on Monday morning. Production was its first run against the real ticket system, and its first ticket that already had an answer.

An eval is the right tool for how often a model sorts a ticket right, and a mock keeps a suite fast and away from your customers. A mock seeded with an early answer would have caught this one, but the session that wrote the tests read the prompt the way it had written the agent, and seeded none. Neither the eval nor the suite on its mock runs the agent against the system it works in, and an agent isn't tested until it has run against the services it'll use.

Cernanto is a new programming language whose sources are plain English. When a deploy compiles an agent, one session of your coding assistant, Claude Code, Codex, Antigravity or Grok Build, writes the code. A second session writes the tests from the source and the contract, and never sees that code. The tester, a temporary agent on the plane where your agents run, then runs those tests against the agent before it ships. Every agent it uses stays live unless its source names a mock. Cernanto's [support follow-up](../../agents/examples/workflows/support-follow-up.cern.md) example does the job in the scene on a sandbox CRM and a sandbox chat, which are two services among the examples. Its source says a response counts "whether it was already there when the ticket was read or was recorded any time after, however soon", and its Tests section pins the case: "a response recorded on the ticket, even one recorded before the team was told, ends the wait as a response, with no reminder". The second session made that the first of its four tests. The test opens a ticket as a customer would and records an answer on it. Only then does it start the support follow-up, with a window of one minute (`tests/support-follow-up.test.ts` in `agents/examples/workflows/.cern/support-follow-up.cern`, with the lines that open the ticket cut):

```ts
await recordResponse(id, 'agent.early@example.net', 'Looking into it now.');
const result = await followUp(id, 1);
assert.equal(result.outcome, 'response', JSON.stringify(result));
```

The line that keeps the reminder away is in the compiled code. After it tells the team, the code checks the ticket as it read it. If that ticket already holds an answer, the code returns before it reads the configured window or starts a wait (`code/index.ts` in the same package):

```ts
if (ticket.responses.length > 0) return { ...base, outcome: 'response' };
```

The test checks that the outcome is `response` and that the team's channel shows a post. The package's `verified` stamp records the moment its four tests passed live: `2026-12-03T00:45:55.914Z`.

## Most sources say nothing about their tests

The support follow-up needs its Tests section because its tests open tickets as a customer and read the team's channel. They also give a window of a minute, where the agent's own default is two days. Most sources need none. "You usually write nothing about testing," says [Writing agents](../WRITING-AGENTS.md#tests). "The compiler derives the tests from the source's own prose, runs them live against the deployed agent, and will not ship code that fails them: what your source states is the test plan". Of the 45 sources under `agents/examples/`, 24 have no `## Tests` section. Nineteen of those carry tests derived from their prose alone, each in a package with a verified stamp. The counter, the sandbox CRM, Open-Meteo and DeepWiki are among them. The other five are four workers and an interface, which have no test phase of their own.

When a source has no Tests section, the second session is told to prove every behavior the source states. For a sentence with "only", "never", "exactly" or "alone", it's also told to prove the case that must not happen ([`session-tester.md`](../../cernanto/compile/sessions/doctrine/session-tester.md)). The [counter](../../agents/examples/basics/counter.cern.md) ends on "Never hand out the same number twice, even when calls arrive together", and its test for that sentence makes five calls at once. Here's the start of that test, `never hands out the same number twice for simultaneous calls`. Its last lines check that the five numbers are consecutive (`tests/examples-basics-counter.test.ts` in `agents/examples/basics/.cern/counter.cern`):

```ts
const results = await Promise.all(Array.from({ length: 5 }, () => next()));
assert.equal(
  new Set(results).size,
  results.length,
  `duplicate numbers: ${JSON.stringify(results)}`,
);
```

Recorded compiles in two other guides show what such tests do. In [Inside a compile](../inside/INSIDE-A-COMPILE.md#the-first-compile-26-seconds), `late-fee`'s source is one rule and says nothing of its tests: "The first 7 days late cost nothing; from the eighth day on, each started week costs 2 percent of the amount, and the fee is at most 10 percent of the amount." The second session wrote three cases. The first holds the last day of grace at zero, `close(await lateFee(1000, 7), 0, '7 days');`, so code that charged from the seventh day would have failed there. Then the cap in the source moved to 15 percent. The next compile handed the session its deployed tests back, and the session updated them in place. It kept the first two cases as they were and renamed the cap's case `keeps charging 2 percent per week beyond the old 10 percent limit`. It also added `never exceeds 15 percent of the amount`, which checks day 57, the first day the new cap holds back. Nobody wrote day 57 into the source, and the seventh day was checked again on an edit that never mentioned it.

The derived tests run live, so they also test what the code hands a model. In [Judgments](JUDGMENTS.md#the-live-tests-caught-a-decision-with-no-standard), a surf check, `surf-both`, says tomorrow is a good day to surf at a beach "when the waves are big enough to ride and come in long enough to carry a surfer". It says nothing of its tests. Its first code handed its decision tomorrow's two numbers and no standard to judge them by. In the first round of live tests, the decision read a highest wave of 1.02 metres and a longest period of 9.6 seconds at a beach in Sydney, and refused to guess:

> The context gives no thresholds for what counts as "big enough" or "long enough," and I shouldn't supply those from outside knowledge.

The test had asked the running agent for a verdict, a reason and tomorrow's numbers. It didn't need to predict that refusal to catch it. A triage then ran, a read-only session of the coding assistant that judges a failure against the source. It blamed the code, and the code's own session gave the decision a standard in words. Here's the deploy's log as Judgments prints it, with the second round cut down to its result:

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

## Where the tests come from, and where they run

The second session gets the source with its Tests section and the agent's contract with its doc comments. It also gets the contracts of the agents the tests may use. Its doctrine says "you do not have the agent's code and must not reconstruct it; the tests assert what the specification promises, never how the code works". The doc comments come from the code session, though, so a choice the code made can reach the tests through them. The support follow-up's contract, for example, says that for a response already on the ticket "nothing is waited for". The tests are standard `node:test` files and go through the same gates as the code. The session aims for a suite that runs in about a minute. Then each round deploys a fresh pair ([`live-cycle.cern.md`](../../cernanto/compile/live-cycle.cern.md)):

```text
<agent>-tester-<compile>-r<round>       the tester: runs the tests, every call real and traced
        |
<agent>-under-test-<compile>-r<round>   the agent in its test form, with fresh memory
        |
the agents it uses                      deployed and live, unless a Mocks: line names one
```

The tester's run gets ten minutes by default. It gets up to fifteen more while it waits for a person to give an account ([`verify.cern.md`](../../cernanto/compile/verify.cern.md)). When a test fails, the triage judges where the fault lay. If the code or the tests were at fault, a fix goes to that side, or to both, and the round runs again. If the platform was at fault, the round runs again once with no edit, and a second such verdict fails the compile ([When a test fails: the triage](../inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)). Two problems that no edit could fix go to you before any triage: a setting the tests read that nobody set, and a login its provider refused the first time ([Test data, and a second account](#test-data-and-a-second-account)). A deploy told to skip the live round says `compiled, tests not run`, and its package carries no stamp. A worker has no test phase. An interface's Tests section is applied when each agent that implements it is compiled, beside that agent's own section.

## What a Tests section changes

The labels in a Tests section and its sentences do different things. Labels alone keep the derived tests: a `Uses:` line or a `Mocks:` line with no sentence under it. The second session's prompt still says "Assert the behavior described above." ([`prompt-tester.md`](../../cernanto/compile/sessions/doctrine/prompt-tester.md)). The only difference is the extra agents the line grants, or a mock in place of the one it names. Writing agents' own example is a section of one line, `Mocks: acme/erp-post`, and "that alone keeps the derived tests, with the ERP replaced by a mock the test session writes from the ERP's contract".

A sentence changes the plan. The prompt then carries the section's prose as what the tests must check, and the doctrine says "Test exactly what the Tests section describes: no extra edge cases, no input validation, no error paths it does not mention." So once a source says how it's tested, "the tests prove what those sentences describe and nothing more, so name every case you want proved". The support follow-up's section names its cases in one sentence, and its four tests set those cases up:

- an answer recorded before the support follow-up starts
- an answer recorded just after it starts
- no answer at all
- a message with no category

The rule itself stays in the prose, where it binds the code as well as the tests. The section pins the case and says how a test sets it up. The examples' sections show four reasons to write one:

- **A case to pin**: the support follow-up's answer recorded before the team was told.
- **A side the tests must play**: the support follow-up's tests open tickets the way a customer would and read the team's channel.
- **A value only a person can give**: Stripe's tests refund a test-mode payment the operator names.
- **A dependency that must not act**: the notice's tests mock the public board it posts incidents to.

## The section's own `Uses:` line

The section's `Uses:` line is everything the tests may use beyond the agent itself. The support follow-up's tests need it to drive the CRM and read the chat:

```md
## Tests

Uses:

- examples/sandbox/crm
- examples/sandbox/chat
- cernanto/config

To prove the desk, open each ticket the way a customer would and follow
the desk on the team's channel: it shows the post; a response recorded
on the ticket, even one recorded before the team was told, ends the
wait as a response, with no reminder; a ticket nobody responds to
brings one reminder on the channel after the window, which the tests
give with the request, a minute; a message that says nothing about
billing, technical or account access goes to the triage channel.
```

The tests import the functions of the agent under test and of each agent they use, and call them like any caller. These are the test file's imports of the three agents:

```ts
import { followUp } from './agents/examples-workflows-support-follow-up.js';
import { createTicket, getTicket, recordResponse } from './agents/examples-sandbox-crm.js';
import { read } from './agents/examples-sandbox-chat.js';
```

The CRM and the chat are services of their own on the plane. A test opens its ticket in the CRM the support follow-up reads, and reads the posts the support follow-up made on the chat. The line also grants `cernanto/config`, which these tests never read, since the section has them give the window with each request.

If the tests reach the agent through another agent, that agent goes on the line too. The [welcome](../../agents/examples/basics/welcome.cern.md) greets a person through the greeter whose id it's given. Its section grants `examples/basics/usher` to greet "through a greeter that runs as an agent of its own". The usher's contract was in the second session's prompt, so the session's first test expects the usher's greeting in the form that contract shows: `/^Good day, Ada\. You are number \d+\.$/`.

Grant `cernanto/decision` on the line when your tests judge meaning, and `cernanto/llm` when they read text: "without it, a machine-only agent's tests assert structure and exact values". If the agent reaches a model and its Tests section has no prose, its tests get `cernanto/decision/llm` and `cernanto/llm` without asking ([`plan.cern.md`](../../cernanto/compile/plan.cern.md)).

## Test data, and a second account

Stripe's tests refund a test-mode payment at Stripe, and only the operator knows which one. The section in [Stripe's source](../../agents/examples/connections/stripe.cern.md) grants `cernanto/config` and says "The payment the tests refund is the test-mode payment the tests read from the configuration under `payment`". The operator sets it once per plane at the tester's place, the agent's id followed by `/tests`, as the example's [README](../../agents/examples/connections/stripe/README.md#verify-it) does:

```sh
cernanto config examples/connections/stripe/tests payment=pi_3Q...
```

If the tests read a setting nobody set, the deploy stops there, changes nothing and prints the line that sets it. The next deploy runs the tests as written. The tester reads its own place and nothing else. The agent's test form reads the agent's own settings, the ones the deployed agent will read ([`config.cern.md`](../../cernanto/config.cern.md)).

The accounts the tests sign in are the agent's own: "A compile's tester counts as the agent it tests, so an account the tests sign in is the agent's own when it ships" ([Whose account it is](ACCOUNTS-AND-SIGN-INS.md#whose-account-it-is)). Sometimes the proof needs the other side: "a mail received from another mailbox, a comment by another user". Then the tests use a second account of the same provider, named `tester`, through the same account argument. The support follow-up's README shows its [real form](../../agents/examples/workflows/support-follow-up/README.md#the-real-form) on Jira and Slack. There, its Tests section has a second Jira user open each ticket and a second Slack app read the team's channel, each "the account connected under the name `tester`".

You don't sign that account in ahead of time. The first call of the tests that names it raises an ask, which the deploy's own terminal shows, and the round waits. From another terminal, `cernanto auth login examples/connections/slack tester` answers the Slack app's ask. Run before anything has asked, it prints `nothing is waiting to log in`. If a round fails while the provider still hasn't accepted a login you gave, the login is forgotten and you're asked for it once more. The round then runs again with no triage. A login given twice and still refused goes to the triage.

## Mocks: when a dependency must not act

The [notice](../../agents/examples/basics/notice.cern.md) announces a high-severity incident on a public ntfy board, the topic `cernanto-examples-incidents`. With the board live, each round of its tests would post `Database down` there for anyone to read. So its Tests section names the board under `Mocks:` and says what the mock does:

```md
## Tests

Mocks:

- examples/connections/ntfy

Prove a high severity is announced once, with the incident's title, and a low one never.
Every test announces the incident `Database down`. The mock of the
board keeps no memory and judges each post by what it brings: it
refuses a post to another topic and a post that does not carry that
title.
```

The second session wrote the mock from the board's contract, as the section asks (`tests/mocks/examples-connections-ntfy.ts` in `agents/examples/basics/.cern/notice.cern`, with the `Published` type above it cut):

```ts
export async function publish(topic: string, title: string, message: string): Promise<Published> {
  if (topic !== 'cernanto-examples-incidents') {
    throw new Error(`the board refuses a post to the topic "${topic}"`);
  }
  if (!title.includes('Database down') && !message.includes('Database down')) {
    throw new Error('the board refuses a post that does not carry the title "Database down"');
  }
  return { id: 'mock-post-1', time: new Date() };
}
```

The tests call the notice's test form, a copy of the notice with this mock linked in place of the board. Every other dependency stays live, and the deployed agent has no mock. A program holds each mock to the contract it stands for, and a test that reaches the real board anyway fails. A mock can stand only for an agent the source's own `Uses:` line grants, so a testing choice never widens what the code may call ([`plan.cern.md`](../../cernanto/compile/plan.cern.md)).

The deploy's `write tests` step notes which agents are mocked and which are live (`mocks: <ids>; live: <ids>`). The deploy still says `verified live`. The stamp records the mocks beside the moment: the notice's has `"mocks": ["examples/connections/ntfy"]`. Writing agents' rule keeps the platform's agents live, with one exception: a mock of `cernanto/config` answering a test's own fixtures. Here's when to mock, from its table in [Writing agents](../WRITING-AGENTS.md#mocks-when-a-dependency-must-not-act-or-must-answer-on-cue):

| Situation                                                                                                          | Guidance                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| A dependency classifies text, extracts document fields, searches, or makes a judgment you want verified            | Keep it live. Its actual interpretation matters.                                                             |
| A dependency queries a database or returns a document or report your agent interprets                              | Prefer live with test data. A replacement could invent a format the real system never returns.               |
| A dependency sends messages, changes access, refunds money, or deletes data                                        | Use a real test account when one is available. Otherwise, mock the dependency whose actions must be avoided. |
| You need a particular refusal, empty result, or partial failure that the real dependency will not reliably produce | Use a mock to supply that outcome.                                                                           |
| A dependency is unavailable or too expensive to exercise                                                           | Consider a mock, provided its contract defines enough behaviour to write a meaningful replacement.           |

## What passed is kept

The compiler uses a model too: the sessions of your coding assistant. Each package records their model and effort in its `provenance`. The support follow-up's are `claude-sonnet-5-5` at `medium`, through Claude Code. The compiler makes its decisions once, at the compile. For the support follow-up, one session wrote the line that returns when the ticket already holds an answer. A second session, which never saw that line, wrote the test that records an answer first. The tester ran one against the other before the package shipped. The package keeps both, the code under `code/` and the tests under `tests/`, and every call runs the code that passed.

Where no judgment picks the branch, the same input takes the same path on the thousandth call as on the first. The agent in the opening let its model choose again on every ticket. Where a judgment does pick the branch, as with the support follow-up's category, the answer is still a model's. It's typed and kept to the branches the code wrote, but a fresh judgment can pick a different one of those branches. The support follow-up is a task, so a replay of its call reuses the recorded answer ([The model decided once](JUDGMENTS.md#the-model-decided-once)).

A later compile changes only what moved, and the tests follow their own rule. They're reused as they stand, and run live again, while these hold and the change asks for no new tests:

- the contract
- the Tests section
- the contracts of the mocked agents

Otherwise they're updated in place, as `late-fee`'s were. A reword that moved no meaning refreshes the package with no live run and keeps its stamp. A deploy where nothing moved lands the package as it stands ([When the code is written again](../inside/INSIDE-A-COMPILE.md#when-the-code-is-written-again)). `cernanto tests <agent>` prints an agent's tests, and the web UI's Compiled tab shows them beside the code ([An agent's tabs](../UI.md#an-agents-tabs)).

## Where the proof stops

A [loop agent](LOOP-AGENTS.md) keeps its `## Tests` section as source. The compiler currently generates and runs no tests for the loop, and its package carries no verification stamp. Check the investigation against known evidence in a notebook. In the compiled caller's tests, mock the loop with a well-typed but wrong recommendation, a missing fact and a failure. Verify which actions the caller actually takes in each case.

The tests prove the cases they run, and nothing holds them to every sentence. The counter's source starts at 1. Its two tests check that each number is a whole number of at least 1 and one more than the last, so they'd pass a counter that starts at 42. The notice's section asks to prove that a high severity "is announced once". Its mock refuses a wrong topic or a post without the title, but it keeps no memory, as the section asks. Neither of the two tests counts posts, so code that posted the same incident twice would pass and earn the same stamp. That's what to look for in your own suite: a sentence of the source that no assertion reads.

When a sentence can be read two ways and both sessions take the same wrong reading, the tests pass too. The trace of a real call shows it, and the cure is a sharper sentence with the case pinned under `## Tests` ([When the source itself was ambiguous](../HOW-IT-WORKS.md#when-the-source-itself-was-ambiguous-and-tests-that-must-not-act)). A mock tests the agent that uses it and says nothing of the one it stands for. The fix doctrine tells a repair to keep every case the Tests section names and to loosen nothing, but no program holds a fix to those words. So a triage can bend a true test to fit a cause outside the code that the trace doesn't show, such as a setting of the wrong kind or a permission missing at the provider ([Where the proof stops](../inside/INSIDE-A-COMPILE.md#where-the-proof-stops)). Read a package's tests against its source before you trust its stamp. [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits) says what verified means across the runtime.

## Keep a case you can run by hand

Does an approval sent too early count? [Run the two calls in a notebook](NOTEBOOKS.md#reproduce-a-bug), then reverse their order. The notebook gives a reviewer the inputs and a place to try another timing. Its **Should show** line tells the reader what to check. For a condition that must block a deploy, write the case under `## Tests` in the agent’s source and check the tests the compiler produced.

## Try it

In the web UI, inspect the [Counter tests](../../agents/examples/notebooks/counter.md) and [Notice mock](../../agents/examples/notebooks/notice.md). Would the first catch a counter starting at 42? Would the second catch two identical posts?

You don't need a plane to read an example's tests. With the cli installed ([Quickstart](../../README.md#quickstart)), run these from `agents/` in a clone:

```sh
cernanto tests examples/workflows/.cern/support-follow-up.cern
cernanto tests examples/basics/.cern/counter.cern
cernanto tests examples/basics/.cern/notice.cern
```

In the support follow-up's tests, find `Looking into it now.` and `We are on it.`, and work out which of the two cases would fail if a reminder followed the answer. Then read the counter's two tests against its three sentences, and the notice's mock against its Tests section.

To watch a second session at work, start `cernanto dev` with Claude Code, Codex, Antigravity or Grok Build signed in ([Coding assistants, model access and local services](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services)). In an empty folder outside the clone, save the counter's source as `queue.cern.md` and run `cernanto deploy queue`. Then look in `cernanto tests queue` for a check of the first number. Your coding assistant writes its own tests, so yours may differ from the counter's. Next, add a `## Tests` section before the license lines with one sentence, "The first call answers 1.", and deploy again. Read the tests again: that sentence is now the plan.

You can try the same idea without Cernanto. Take each mock in your agent's suite and name one answer the real service gives that the mock never does, such as a ticket answered before your agent read it. Then run that case once against a test account at the provider before the agent ships.

## Where to go next

- [Inside a compile](../inside/INSIDE-A-COMPILE.md), for the steps around the tests, the triage and its repairs, with a recorded compile.
- [Tests](../WRITING-AGENTS.md#tests) and [Mocks](../WRITING-AGENTS.md#mocks-when-a-dependency-must-not-act-or-must-answer-on-cue) in Writing agents, the author's rules in full.
- [Accounts and sign-ins](ACCOUNTS-AND-SIGN-INS.md#two-accounts-at-one-provider), for a second account at one provider and how an ask is answered.
- [Settings, files and where each thing goes](SETTINGS-AND-FILES.md#how-a-setting-reaches-the-code), for a test's settings beside the agent's own.
- [Judgments](JUDGMENTS.md), for the surf check's four compiles and what a judgment is asked.
- [The cli's commands](../run/CLI.md#cernanto-tests), for every option of `cernanto tests`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
