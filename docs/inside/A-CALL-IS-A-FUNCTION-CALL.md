# A call is a function call: the runtime does the plumbing between agents

[Documentation](../README.md) · [Project README](../../README.md)

In our recording, one line of `quote`, `const rate = await getRate(room);`, reached `rates` in another process and came back in 5 milliseconds, written down on both sides before each message left. Here's the plumbing that line stands in for, at an online shop's support desk. A program of yours has a model sort each new ticket, records the category and the team in the ticket system, and tells that team on its channel. Between the program and the ticket system sits code you keep: an HTTP client with a timeout, retries with backoff, an idempotency key on the write, made from the ticket's id, and a queue that holds each ticket until a process says it's done with it. One day the process dies on a ticket whose subject reads "Login page is blank since this morning", after it had marked the ticket technical and told `#engineering`, and before it told the queue it was done. The queue hands the ticket to a fresh process, which starts over and asks the model again, and this time the model reads "login" and answers account access. The second write carries the same key, so the ticket stays technical. The post carries no key, and `#support` now has a ticket that belongs to Engineering.

None of that plumbing is wrong. The queue doesn't lose the ticket, and the key keeps a retried write from landing twice. But the queue's retry starts the work over, so every step before the crash runs again, including the question to the model and the post, and only the step you gave a key holds. Which team hears about a ticket shouldn't depend on where a process happened to die.

In Cernanto, a new programming language whose sources are plain English, the support follow-up example does that program's job. Its source says "record the category and the team on the ticket", and the compiled code says it in one line:

```ts
await classifyTicket(ticket.id, category, team.name);
```

That line calls another agent, the CRM, which runs in a process of its own on the plane, Cernanto's runtime on your laptop or your servers. Nothing around the line mentions a network or a retry. The runtime records the call before it leaves and the answer before the code gets it, and after a crash it reads them back. The example's walkthrough starts a call of the follow-up and kills its process twenty seconds later. At that moment the follow-up's `waitForTicketResponse` call to the CRM is waiting for a person to respond on ticket `T-7005`. The call answered after 71 seconds, as an uninterrupted run does, and in the walkthrough's words its trace shows "the classification asked once (one AI call), the post to `#engineering` made before the kill and not repeated, and the reminder on schedule" ([Interrupt a waiting call](../../agents/examples/workflows/support-follow-up/README.md#5-interrupt-a-waiting-call)). Its answer, as recorded there:

```json
{ "category": "technical", "team": "Engineering", "channel": "#engineering", "outcome": "reminder" }
```

## The line, and the declaration it was written against

The follow-up names the CRM on its `Uses:` line, `examples/sandbox/crm`, and says the step in a sentence of its source:

```md
... Otherwise record the category and the team on the ticket, tell
the team assigned to that category on its channel, and wait for a
person to respond on the ticket; ...
```

The coding assistant wrote the import on line 6 of the package's `code/index.ts` and the call on line 112, with the post right after it ([`support-follow-up.cern`](../../agents/examples/workflows/.cern/support-follow-up.cern)). By the package's own record it was `claude-sonnet-5-5` at `medium`, through Claude Code:

```ts
import { getTicket, classifyTicket, waitForTicketResponse } from './agents/examples-sandbox-crm.js';
...
  const team = teams.teams[category];
  await classifyTicket(ticket.id, category, team.name);
  await say(
    team.channel,
    `Ticket ${ticket.id} (${category}) is assigned to ${team.name}. Subject: ${ticket.subject}\n${ticket.body}`,
  );
```

`teams` comes from the teams file the source grants, and `say` is the follow-up's own function that posts through the chat interface. The follow-up ignores the `Ticket` that `classifyTicket` returns. All it needs from that `await` is to know the CRM has the category before the team is told. The session that wrote the line never saw the CRM's code, since "a compile holds no dependency's directory: every dependency, a module included, is its contract" ([`workspace.cern.md`](../../cernanto/compile/workspace.cern.md)). What it saw was the declaration on line 198 of the CRM package's `contract.d.ts` ([`crm.cern`](../../agents/examples/sandbox/.cern/crm.cern)), shown here without its example:

```ts
/**
 * Sets a ticket's category and team. Fails when no ticket has that id.
 *
 * @param id - The ticket's id.
 * @param category - The ticket's category.
 * @param team - The team the ticket goes to.
 * @returns The ticket as it is after the change.
 * ...
 */
export declare function classifyTicket(id: string, category: string, team: string): Promise<Ticket>;
```

The type-check held the call to that declaration. The doctrine the session reads also says what goes around such a call: "write plain awaits and never retries, timers or persistence of your own" ([`language.md`](../../cernanto/compile/sessions/doctrine/language.md)).

So a model decided once, at the compile, what the follow-up calls at that step and with which values. A second session wrote the tests from the source and the contract without seeing the code, and the tester on the plane ran them against the sandbox CRM itself. If a test had failed, it would have gone back to whichever side was at fault, the code or the tests, for another round ([When a test fails: the triage](INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)). This package's record shows one attempt, `"attempts": 1`, and `"triageCount": 0`, the count of triages of a code that failed the type-check. The package keeps what passed. Every run that reaches line 112 takes the same call down the road below, and no model chooses it. In the comparison example's loop, by contrast, the model decides on every run which tool to call and with what ([`refund-loop.ts`](../../agents/examples/comparison/loop/refund-loop.ts)). The follow-up does ask a model one question when it runs: which kind of ticket this is. The typed answer picks one of the branches the code wrote. Two fresh runs can read the login ticket differently. A replay reuses the answer it recorded, which is why the walkthrough's kill asked the model only once.

## The module the plane writes under that name

`./agents/examples-sandbox-crm.js` isn't a file in the package. The plane writes it under that exact name, from the CRM's contract, when it lays a version's folder out from the package (the materialize, [`glue.ts`](../../runtime/process/src/materialize/glue.ts)). We copied it from the follow-up's version folder on our development plane on 2026-12-05, `work/agent/dist/agents/examples-sandbox-crm.js`. Here are its head and two of its fifteen functions:

```js
// Generated by the platform from the default/examples/sandbox/crm contract. Do not edit.
// default/examples/sandbox/crm answers over the wire: every call below is a durable
// journaled request to the agent's own call.
import { call as wireCall, stub as wireStub } from '@cernanto/runtime-lib/calls';
...
export async function getTicket(id) {
  return await wireCall(wireStub("default/examples/sandbox/crm", "getTicket"), id);
}

export async function classifyTicket(id, category, team) {
  return await wireCall(wireStub("default/examples/sandbox/crm", "classifyTicket"), { id, category, team });
}
```

`wireCall` is the runtime's `call`, whose doc comment reads "Calls a dependency agent through its typed stub as a durable request" ([`core.ts`](../../runtime/lib/src/language/core.ts)). A function with one plain parameter sends it as itself, as `getTicket` does with `id`. Several parameters travel as one record keyed by their names, so the value of `team.name` reaches the CRM under `team`. A rest parameter travels under its name. The walkthrough's trace shows that record as `Classify ticket` with `Id: T-7003`, `Category: account access` and `Team: Support` ([Run it](../../agents/examples/workflows/support-follow-up/README.md#1-run-it)). `default/examples/sandbox/crm` is the CRM's whole id: the namespace it was deployed in, then its id. `waitForTicketResponse`, the call the walkthrough's kill landed on, is written the same way and sends `{ ticketId, timeoutSeconds }`.

## The road between two copies

Every process that calls or is called opens one HTTP server, its call server, on the lowest free port in the plane's range, 20000 to 20999. It listens on the loopback on a laptop and on the host's private address on a server ([`call-server.ts`](../../runtime/lib/src/kernel/call-server.ts)). Each copy of an agent is a process running one of its versions, and it keeps a record in the plane's store with the address its call server listens at, whether it serves and whether it's closed ([`copy-record.ts`](../../runtime/lib/src/kernel/copy-record.ts)). Each copy also keeps a journal, a write-ahead log. A call writes two records on each side, each into that side's journal before the message it stands for leaves. In the drawing, `R` is the request's id: the call's id plus sixteen hex digits that the follow-up draws once and keeps.

```text
support follow-up                                    CRM
journal: request sent R
POST /call R  ------------------------------->       journal: request ack R
              <-------------------------------       ack
                                                     classifyTicket runs
                                                     journal: response sent R
journal: response ack R  <--------------------       POST /reply R
ack           ------------------------------->
the code gets the Ticket
```

Step by step ([`transport.ts`](../../runtime/lib/src/kernel/transport.ts)):

1. **The first look.** The follow-up reads the copies' records and takes the CRM's open copies in turn, on every server alike. That look fixes the call's life, which is the CRM's span from the deploy that admitted it to its delete. Every later choice is among that life's copies, and if the CRM is deleted in the meantime, the call ends for good with a message saying so. If no copy is live, the controller is told the need, and the call waits for one.
2. **The request.** `request sent` goes into the follow-up's journal with `R`, the chosen copy and the arguments. Then the request is posted to that copy's call server, on whichever host it runs. Every post names the copy it's for, and any process that isn't that copy refuses it. So a stale address reaches nothing, and the follow-up reads the records again.
3. **The CRM records the request.** Its copy writes `request ack` into its own journal, then answers the post with the ack. `classifyTicket` runs, and `response sent` records the result, either the ticket as it now stands or a failure, before the answer is posted.
4. **The answer.** The CRM posts the answer to the follow-up's call server. The follow-up writes `response ack` before it acks that post and before `await` hands the code the `Ticket`.

There's no queue between the two copies. Each side posts again, every ten seconds, whatever the other hasn't acked ([`log.ts`](../../runtime/lib/src/kernel/log.ts)). The follow-up keeps posting `R` until it has recorded the answer; the CRM's ack of a post doesn't stop it. The CRM keeps posting its answer until the follow-up has acked it, and the ack of a post of `R` carries the answer too when there is one. A post of a request the CRM's journal already holds runs nothing. Once the journal is cut at a mark, as a snapshot cuts it, it remembers less of the requests answered before the mark. An answer its caller hasn't acked is kept until the caller acks it or is owed nothing, because its copy has left for good or its agent's life has ended. After the caller acknowledges an answer, the receiver keeps its ID for a minute. A published request's sender confirms that it was taken, and the receiver keeps its ID for a day after that.

So wherever a crash falls, the replay finds where the call stands. The replay runs the code again from its start; on a server that took a snapshot, it starts from the snapshot and reads the journal past its mark.

| Where the crash falls                                       | What that side's journal holds of the call | What happens next                                                                      |
| ----------------------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------- |
| in the follow-up, before `request sent`                     | nothing                                    | its replay makes the call afresh                                                       |
| in the follow-up, between `request sent` and `response ack` | `R`, the copy and the arguments            | its replay posts `R` again, and the CRM runs nothing for a request it already holds    |
| in the follow-up, after `response ack`                      | the CRM's answer, or a failure for good    | its replay reads it and posts nothing                                                  |
| in the CRM, between `request ack` and `response sent`       | the request taken                          | its replay runs `classifyTicket` again from that record and posts the answer under `R` |
| in the CRM, after `response sent`                           | the answer                                 | the answer is posted again, or the follow-up's next post of `R` fetches it             |

On today's road, a kill like the walkthrough's, with `waitForTicketResponse` in flight, falls in the second row, and every call before it in the third, which is how the replay reads the classification and the post's call back from the journal. The walkthrough's own recording was made before the road took its present form. A recorded answer that only says to try again is handled differently. If the CRM's version is replaced while it holds a call, its answer says so. That closes `R` without ending the call, and the call is asked again under a new request made from the closed one's record ([`durable-backend.ts`](../../runtime/lib/src/kernel/durable-backend.ts)). The same happens when the copy `R` was sent to has left for good. A copy leaves only when it holds nothing, so it never took `R`, and the new request, written in the follow-up's journal with the copy it now goes to before it's sent, is the call's one run. Tasks, services and workers keep these records for every step of a body. A job runs its body once. Its calls are live. A transient transport error retries the same request, and an explicit replacement can start a fresh request. A follower gets one acceptance per request and can switch to the new copy. Its copy's log still takes each request and records the answer, so a job whose process dies in the middle of a call ends that call with a failure in words.

## What the code is handed

The code is handed the CRM's answer or a failure the journal keeps, and nothing else. A refused or reset connection, a timeout, a copy in the moment it leaves: each of these only says to try again. The runtime tries again where the call stands, at its own pace and out of the code's sight. One rule, `repeatsAttempt` in [`connection.ts`](../../runtime/lib/src/kernel/connection.ts), decides which failures only say to try again, and no line of the follow-up decides it. In the comparison example's loop, that rule is the loop's own code. A `withRetries` wraps its requests to the model's API and tries again when `status === undefined || status === 429 || status >= 500`, up to four attempts ([`refund-loop.ts`](../../agents/examples/comparison/loop/refund-loop.ts)).

A failure for good is recorded at the call's place, whoever gave it. It can be the CRM's own message when no ticket has that id, a copy's refusal of the request, or the runtime's end of a call whose agent was deleted while it waited for a copy. The `catch` around the call receives an `Error` made from that record, with its message and its kind (`errorFromRecord`, [`journal.ts`](../../runtime/lib/src/kernel/journal.ts)), on the first run and on every replay.

So a `catch` does on a replay what it did the first time. The follow-up's own `catch` sits a few lines above line 112, around its one judgment. That judgment is a call too, through the decision interface its source grants:

```ts
  try {
    const decision = await cernantoDecision();
    const picked = await decision.decideWhich(
      ...
    );
    ...
    if (picked !== NONE) category = picked;
  } catch (error) {
    debug('classification inconclusive: %s', inspect(error, { depth: null }));
  }
```

A decision the case doesn't settle "fails the call rather than guessing" ([The built-in agents](../WRITING-AGENTS.md#the-built-in-agents)). Then `category` stays `null` and the ticket goes to the triage channel. The same happens when the model answers that the message doesn't say which, so the outcome alone doesn't tell the two cases apart. The journal does: in one case it holds a failure at the call's place, in the other an answer. After a crash, the replay hands the recorded failure to the same `catch`, and no model is asked again.

## Recorded: one call between two agents

For the guide on [contracts](CONTRACTS.md) we wrote two agents, `quote` and `rates`. We ran them in their own namespace, `docs-demo`, on our development plane, and deleted them afterwards. `quote` calls `rates` in one line, `const rate = await getRate(room);`. Here's one call of `quote` as its trace tells it, with the call ids cut:

```text
Quote · Quote stay  ok  6ms  docs-demo/quote:20195:...
09:56:00  ← API
            Quote stay
            Kind:   suite
            Nights: 2
09:56:00  → Rates
            Get rate
            suite
09:56:00  ← Rates  5ms  docs-demo/rates:20192:...
            Price Per Night: 300
            Currency:        euros
            Free:            1
09:56:00  → API  6ms
            Total:     600
            Available: true
```

Read it from `quote`'s side. `→ Rates` is `getRate(room)` leaving, with its one argument, `suite`, sent as itself. `← Rates  5ms` is the answer, and 5 ms is how long that call took. Its handle, `docs-demo/rates:20192:...`, names the agent with its namespace, then the version of `rates` that answered, `20192`, then the call ([`story.ts`](../../runtime/lib/src/traces/story.ts)). `→ API  6ms` is `quote`'s own answer; its whole call took 6 ms. Each process writes the facts of the calls its own code ran, so `rates` keeps its side of the same call under its own life. On your own plane, `cernanto calls <agent>` lists an agent's recent calls with each one's id, and `cernanto trace <call-id>` prints a call this way. The same two agents also recorded a call that began on one version of `quote` and answered there five minutes later, while a new version shipped ([The old quote finishes its call](CONTRACTS.md#recorded-the-old-quote-finishes-its-call)).

## Where it stops

An attempt that only says to try again has no cap. A call to an agent that's deployed but has no copy able to take it waits for a copy for as long as the agent stays deployed under that life. `cernanto cancel` ends such a call by its id. A call belongs to the copy it was sent to: while that copy runs or is being started again, the caller asks it again and gives the call to no other. So a call sent to a copy that keeps failing to start waits for it for as long as the agent stays deployed, and `cernanto ls` says why the copy doesn't start ([Deploying over running work](../RUNTIME-AND-GUARANTEES.md#deploying-over-running-work)).

A write to an outside service, made inside the agent being called, can still happen twice if a crash falls between the write and its record. That's where the opening's idempotency key still belongs: on the write to the outside world, in the agent whose job is that write ([Reaching the outside world](../WRITING-AGENTS.md#reaching-the-outside-world), [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits)).

## Try it

From `agents/` in a clone, with the cli installed and nothing running, put the two ends of the line side by side:

```sh
cernanto compiled examples/workflows/.cern/support-follow-up.cern | grep classifyTicket
cernanto contract examples/sandbox/.cern/crm.cern
```

The first prints the import and the call, read from the package file with no plane asked. The second prints the CRM's card, where `Classify ticket` says what the function takes and answers. With `cernanto dev` running ([Quickstart](../../README.md#quickstart)), the usher example shows the two roads a call can take, and it needs no model:

```sh
cernanto deploy examples/basics/usher
cernanto call examples/basics/usher greet name=Ada
cernanto trace examples/basics/usher
```

Its compiled code awaits two functions that look alike, `const [formal, number] = await Promise.all([greetFormally(who), next()]);` ([`usher.cern`](../../agents/examples/basics/.cern/usher.cern), `code/index.ts`). The counter behind `next` is a service with a process of its own. The module the plane writes under its name makes the runtime's call, as the CRM's does. The formal greeter behind `greetFormally` is a module. The plane links its code into the usher's process, and the module under its name runs it there, tracing each call of its async functions as the module's own. In the basics tour's words, the trace "shows both roads at once: formal answers in process, the counter over the wire" ([its section](../../agents/examples/basics/README.md#greeting-formal-usher-welcome-an-interface-and-its-implementors)). On macOS or Linux, the first lines of the two modules say the same:

```sh
head -3 ~/.cernanto/dev/versions/*basics-usher-s*/work/agent/dist/agents/examples-basics-*.js
```

The counter's module "answers over the wire", and the formal greeter's "is a module: its code links in-process and runs as this agent". An interface's import works the same way. The module the plane writes for the follow-up's `interfaces/chat` is a bind. It reaches the implementor the plane names as the interface's default, or else the sandbox chat the follow-up's code gives. If that implementor is a module linked into the follow-up, the call runs in the follow-up's own process; otherwise it goes over the wire. A module's function can also be called from outside, inside an agent that links it. The name it's called under is `<module id>.<function>@` followed by the first twelve hex characters of its package's digest ([`glue.ts`](../../runtime/process/src/materialize/glue.ts)).

## Where to go next

- _The journal and snapshots_, for everything a copy's journal holds, its marks and how a replay reads them. [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits) has the short version.
- _Versions side by side_, for which version a call reaches while a deploy rolls. [Deploying over running work](../RUNTIME-AND-GUARANTEES.md#deploying-over-running-work) has each kind's rule.
- _Traces_, for what each agent stores of its calls. [Traces: on, debug or off](../WRITING-AGENTS.md#traces-on-debug-or-off) covers the setting, and [Watching the plane](../RUNTIME-AND-GUARANTEES.md#watching-the-plane) covers the commands that read the calls.
- [Contracts](CONTRACTS.md), for what a deploy does when the declaration a caller was compiled against changes.
- [Inside a compile](INSIDE-A-COMPILE.md), for the two sessions and the live tests behind line 112.
- [A module and its user](../WRITING-AGENTS.md#a-module-and-its-user) and [An interface and its family](../WRITING-AGENTS.md#an-interface-and-its-family), for the other two kinds of dependency.
- [Reaching the outside world](../WRITING-AGENTS.md#reaching-the-outside-world), for why a service outside the plane is reached through an agent of its own.
- [The cli's commands](../run/CLI.md), for every option of `cernanto call`, `cernanto calls`, `cernanto trace` and `cernanto cancel`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
