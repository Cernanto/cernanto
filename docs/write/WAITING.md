# Waiting for people, events and time: a wait is a sentence, and a crash of the agent that waits doesn't lose it

[Documentation](../README.md) · [Project README](../../README.md)

What happens to a three-day wait when the process holding it crashes on the first night? You run the computers of a genetics lab, and a new postdoc needs an account on the sequencing server. You want an agent that asks the head of the lab, waits for her yes or no, and, if three days pass with no answer, says that nobody decided, so the request can be raised again. The first version keeps the open requests in a map and each deadline in a `setTimeout`, and it works until the process crashes one night. The map and the timers go with it, the request is never answered, and the postdoc finds out a week later by asking. So you write it again the durable way, which, in the words of the [project README](../../README.md#work-that-survives-a-restart), "can mean a queue, a worker, a delayed job, a state row and a retry policy". If she says yes in the minute the delayed job expires the request, your code has to work out from the row which came first. That works, and a row is easy to query when someone asks where their request stands. But it's five parts and the code between them for one sentence of policy, and a restart in the middle of any step is yours to handle.

That wait is a sentence of the source in Cernanto, a new programming language written in plain English. The code the compile writes from it waits in a plain `setTimeout`, or in a call of another agent's wait function. In a task, a service or a worker, the runtime records that wait in the agent's journal, the log a fresh process replays. So when the process dies in the middle of the wait, the next one takes it up where it stood. For [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md) we killed an agent's process with `kill -9` eight seconds after its call began, while the call sat in a thirty-second `setTimeout`. Just before the call, we asked the counter that the agent takes queue numbers from for a number, and it answered 4. The call still answered with the 5 it had taken, and the counter's next answer was 6, so the kill didn't cost a second number.

## The sentence and the code it became

The [Approval service](../../agents/examples/basics/approval.cern.md) keeps a queue of requests for each name. Here is the part of its source that decides which request gets the answer.

> A decision for a name no request is waiting under is ignored, and a decision settles the earliest waiting request of its name

Run the [Approval notebook](../../agents/examples/notebooks/approval.md) to see how the order of two commands changes the outcome.

- Request first, then approve while it waits. The oldest waiting request of that name gets the decision.
- Approve first, when nothing is waiting under that name. The service ignores the decision. A later request needs a decision of its own.

The lab would give its request the account’s name and a limit of 4,320 minutes for three days. The service keeps the queues in memory. Here is the decision from `code/index.ts` in [its package](../../agents/examples/basics/.cern/approval.cern), with the debug line omitted.

```ts
const waiting = new Map<string, Waiter[]>();

function decide(name: string, decision: Decision): void {
  const queue = waiting.get(name);
  const waiter = queue?.shift();
  if (queue !== undefined && queue.length === 0) waiting.delete(name);
  if (waiter !== undefined) waiter.settle(decision);
}
```

Both `approve` and `reject` call `decide`. The `shift()` takes the first waiter. With no waiter there is nothing to settle and the function saves no decision for later.

Each request has its own deadline. Here are two excerpts from `requestApproval`.

```ts
const deadlineMs = Math.max(0, Math.floor(minutes * 60_000));
const deadline = AbortSignal.timeout(deadlineMs);
```

```ts
const waiter: Waiter = {
  settle: (outcome) => {
    deadline.removeEventListener('abort', onSignal);
    resolve(outcome);
  },
};
```

A decision removes the listener before answering the call. If the signal comes first, `onSignal` removes that exact waiter from the queue. A timeout answers `expired`. A cancellation ends the call with an error. Either way, a later decision can still reach the next request under the same name.

The runtime records the deadline in the service’s journal. After a crash, a new process of the same version replays the calls in journal order and restores the queues. A request that was waiting has only the time left until its original deadline. A decision that beat the deadline still wins on replay. [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md#what-the-journal-holds-and-nothing-else) explains which operations are recorded.

The package carries seven tests, including the early decision, the order of two requests under one name and the expiry of one while another keeps waiting. The [tester](TESTING.md#where-the-tests-come-from-and-where-they-run) ran them against the service on the plane.

So the wait was decided at the compile, and while a request waits, none of its code runs and nothing asks a model. When the time limit passes first, the code answers `'expired'`, so silence can't become approval on a model's next turn. In the comparison example's hand-written loop, the model chooses tools turn by turn, and after a crash "the state file is reloaded, the model asked again" ([the comparison](../../agents/examples/comparison/README.md)). The approval doesn't ask a model anything when it runs. Some code does ask for a judgment: the support follow-up asks which kind of request a ticket is. There the answer is a model's, typed and kept to the branches the code wrote. A fresh judgment can differ from one run to the next, and a replay hands back the recorded one ([The model decided once](JUDGMENTS.md#the-model-decided-once)).

## Recorded: three waits

We recorded each of these on our development plane, a laptop, in a namespace of its own, `docs-demo`, for the guide it links to.

**Time.** For [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md#recorded-a-desk-killed-eight-seconds-after-its-call-began) we wrote a ticket desk whose source says "take the next queue number, then wait thirty seconds while the desk gets ready". The compile wrote these lines of its code. That guide quotes them, with the debug line between the call and the wait cut:

```ts
const number = await next();
await new Promise<void>((resolve) => {
  setTimeout(resolve, 30_000);
});
```

First we asked the counter example for a number and called the desk for Ada. Eight seconds after the call began we killed the desk's process, and once the desk had answered we asked the counter again:

```text
counter before: 4
call started 10:50:02
killing pid 88533 at 10:50:10
call answered 10:50:42
counter after: 6
```

The desk answered `{"number":5,"name":"Ada"}` from a new process. The new process ran the call again from its first line, and the journal answered `await next()` with the 5 it had recorded, so nothing reached the counter twice. The timer met its armed record, due about 10:50:33. The new process came back after that moment, so the timer fired at once. The trace logged `· slept 30.0s`, the wait the code asked for.

**An event.** The basics' hook example waits for a webhook delivery by calling the webhook agent, `cernanto/webhook`. That's one line of `code/index.ts` in its package, `agents/examples/basics/.cern/hook.cern`:

```ts
const delivery = await waitForEvent(undefined, 60 * 60 * 1000);
```

For [The webhook relay](WEBHOOK-RELAY.md#recorded-one-delivery-through-the-real-relay), `cernanto call -n docs-demo examples/basics/hook nextDelivery` opened that wait, and curl, playing the provider, posted a `payment.succeeded` event to the hook's URL. Here's the trace, cut to the wait and the acknowledgement, without the delivery's fields or the acknowledgement's event id:

```text
10:32:08  → Webhook
            Wait for event
            Timeout Ms: 3600000
10:32:13  ← Webhook  4.5s

10:32:13  → Webhook
            Ack event
            Status:       200
            Content Type: text/plain
            Body:         payment.succeeded
10:32:13  ← Webhook  9ms
            Done
```

`← Webhook  4.5s` is how long the wait took: an hour asked, 4.5 seconds used. The acknowledgement's status and body became the provider's answer, and curl got `HTTP/1.1 200 OK` with the body `payment.succeeded`. There are two time limits here. The hour is how long the hook's wait stays open. The thirty seconds start when a provider posts: the relay holds the provider's request that long. A delivery that comes while no wait is open is kept for the next wait that opens within those thirty seconds. The webhook agent keeps it in its memory, for thirty seconds at most. A crash of its process, or a burst that fills its queue, can lose it sooner, and the waiting caller's journal can't bring it back ([`webhook.cern.md`](../../cernanto/webhook.cern.md)). After that, the only way a delivery comes back is the provider's own retry.

**A person.** Stripe's example asks the operator, the person who runs the plane, for its key on the first call that needs it. For [Accounts and sign-ins](ACCOUNTS-AND-SIGN-INS.md#recorded-the-ask-whole), its first `paymentStatus` call parked on that ask, and `cernanto auth list -n docs-demo` printed:

```text
AGENT                        NAME        PROVIDER    STATE
examples/connections/stripe  stripe.com  stripe.com  waiting for credentials since 2026-12-05T08:34:23.899Z
```

`cernanto auth login examples/connections/stripe -n docs-demo` printed the five steps the compile had written into the package's code. Two of them:

```text
2. Open the API keys page (Developers, then API keys).
3. Click Create restricted key.
```

No terminal was attached, so it stopped at the one field it couldn't fill, `Restricted key`, and we gave no key. The ask is itself a call held by the auth agent's waits, `cernanto/auth/waits`, until the operator answers. The journal keeps it like any call, so the parked call survives a restart. The operator answers in whatever terminal is attached to the run, with `cernanto auth login` from any other terminal, or in the agent's Settings tab in the web UI. Every call waiting for that account then wakes ([The call parks until the operator answers](ACCOUNTS-AND-SIGN-INS.md#the-call-parks-until-the-operator-answers)).

## Which kind holds a wait

Each of the three waits was held somewhere different:

| The wait | Held by                           | Woken by                               | What keeps it across a restart                                                                              |
| -------- | --------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| time     | the desk's own `setTimeout`       | its due moment, on the machine's clock | the desk's journal: the timer armed with its due moment, then fired or cleared                              |
| an event | the webhook agent, a job          | a provider's post, through the relay   | the hook's journal holds its call; the delivery waits in the webhook agent's memory, thirty seconds at most |
| a person | the auth agent's waits, a service | the operator's answer                  | the ask is a call the waits hold, kept by the journal like any call                                         |

The desk is a task and held its wait inside its own call. A wait like that, on a moment or on a provider's push, says nothing about an agent's kind ([How the agent lives](../WRITING-AGENTS.md#how-the-agent-lives)). The hook and Stripe made a plain call instead, and the agent they called held the wait. For a wait like that, the author's rule ([Events, waiting, and time](../WRITING-AGENTS.md#events-waiting-and-time)) is that the agent exports a wait function ("waits until a reply arrives on that thread, or the time given passes, and answers it"). A task waits by calling it, since "each of its calls runs alone, so nothing one call does can wake another." A wait that one call holds and another call wakes belongs in a service, which serves its calls side by side in one process. The call that waits and the call that wakes it share one memory, and a call that waits holds nobody up. The approval's `requestApproval` is a wait function like that, and `approve` or `reject` wakes it.

The support follow-up, a task, waits for a person's response on a ticket in one line of its compiled code (`code/index.ts` in `agents/examples/workflows/.cern/support-follow-up.cern`):

```ts
const response = await waitForTicketResponse(ticket.id, minutes * 60);
```

The sandbox CRM, a service, says that function in one clause of its source: "wait for the next response on a given ticket for up to a given time, answering the response or null when the time passes" ([`crm.cern.md`](../../agents/examples/sandbox/crm.cern.md)). The doctrine asks for the caller's side in that shape: "send the mail, wait for the reply, send the follow-up" is "one linear function with awaits, never a sequence decomposed into functions passing state between them" ([`language.md`](../../cernanto/compile/sessions/doctrine/language.md)). In the scene, the durable version kept a row between its steps. This code keeps local variables, and after a crash the replay gives them back from the journal.

An interface declares its waits the same way, as ordinary functions. The chat interface declares a wait for the next message in a conversation that matches every filter it's given: the sender, a piece of the text, the thread, and whether the message addresses the account ([`chat.cern.md`](../../agents/interfaces/chat.cern.md)). The invoice approval waits that way for an approver's answer on chat. Its source says "a message that neither approves nor rejects is no answer, and the wait goes on" ([`invoice-approval.cern.md`](../../agents/examples/workflows/invoice-approval.cern.md)).

What survives a crash depends on the kind. A task, a service and a worker journal their bodies' operations, their waits among them. A linked module runs inside the agent that links it and is recorded there, and an interface has no body. A job's body records nothing, though its copy's journal still takes each request and records its answer. A job's steps run live. If its process dies in the middle of a call, the call ends with a fixed error message and nothing runs it again. The webhook agent is a job, so a crash of its process ends the hook's open wait with that error, which the hook's code then meets ([What the journal holds](../inside/JOURNAL-AND-SNAPSHOTS.md#what-the-journal-holds-and-nothing-else)). So a wait that must outlive a crash belongs in a task, a service or a worker.

## What a deploy does to a wait

A crash brings a wait back under the same version. A deploy brings in another version, and what happens to a waiting call then depends on the kind ([Versions side by side](../inside/VERSIONS-SIDE-BY-SIDE.md)). A task's old version finishes every call it holds, its waits among them, however long they take. In the basics tour, a triage call that waited ten minutes [answered from the old version](../../agents/examples/basics/README.md#triage-a-judgment-and-a-wait-route-a-support-request) after a deploy, in the form it was compiled with. A service is replaced, and its new version starts with fresh memory. A call with recorded work outstanding, such as an armed timer or a call to another agent in flight, finishes on the old version while that process lives. A call that waits on the old version's memory alone gets the answer that its version was replaced. The caller then asks the new version, which starts the call again from its first line, with fresh memory and the whole wait ahead of it ([`program.ts`](../../runtime/lib/src/kernel/program.ts)).

The approval falls in the first group. `requestApproval` arms a timer, so a request pending at a deploy stays on the old version. An `approve` sent after the deploy reaches the new version, which holds no request of that name and ignores it, and the old request answers `expired` when its time runs out ([Where it stops](../inside/VERSIONS-SIDE-BY-SIDE.md#where-it-stops)). Before you deploy a service that holds waits, check the ACTIVE IN column of `cernanto ls`, which shows the calls its copies hold right now. What must outlive a deploy lives in an agent that owns storage. A deadline that a restarted call must keep goes in the input of the call that starts the wait, as a moment ([Events, waiting, and time](../WRITING-AGENTS.md#events-waiting-and-time)). One case is different. If the old version's process dies while that version is leaving, the newest version takes the call over as far as the agent's kind allows: a task's call is replayed from its journal.

## The clock

The clock is UTC, and the locale C.UTF-8, on every plane, the laptop's included: the launcher sets `TZ`, `LANG` and `LC_ALL` for every copy ([`launch.ts`](../../runtime/process/src/agent/launch.ts)). A procedure that needs a company's local time names the zone in its source ("in Tokyo time"), and the code formats with it. A timer waits on the machine's own clock for the moment its record holds. Node's own timer takes at most 2,147,483,647 milliseconds, about 24.8 days, and fires at once past it. So the runtime arms a longer wait in steps and checks the moment at each, and in the words of its comment, "a wait of a month fires in a month" ([`lifetime.ts`](../../runtime/lib/src/kernel/lifetime.ts)). A worker keeps its own time in its own words ("every weekday at 18:00"). The basics' [clock worker](../../agents/examples/basics/README.md#clock-a-worker-a-program-on-its-own-schedule) waits with a plain `setTimeout` too, five seconds at a time.

## What a waiting call costs

While a call waits, none of its code runs. A call that waits for another agent's answer is still posted again every ten seconds until the answer is recorded ([The road between two copies](../inside/A-CALL-IS-A-FUNCTION-CALL.md#the-road-between-two-copies)). A copy that's busy checks its own processor time every ten seconds. Once a check finds none used, the copy stops checking. A copy also measures its load, the share of each minute in which it was busy, and reports it once a minute while a call of it is at work and until the figure has come to rest at zero. A call that only waits is no load. After that the copy writes nothing more until something changes: a call starts or ends, a record lands in its journal, or a wait is armed or fires ([`idle.ts`](../../runtime/lib/src/kernel/idle.ts), [`load.ts`](../../runtime/lib/src/kernel/load.ts), [`idle-signal.ts`](../../runtime/lib/src/kernel/idle-signal.ts)).

What it writes is its idle report, for the host job, the platform agent that does the plane's work on each host. The first copy writes `work/agent/idle.json` under the version's folder, and the copy numbered n writes `idle-c<n>.json`. The report says the copy is idle when three things hold:

- every call it holds is parked on a journaled wait: a timer with its due moment in the journal, or another agent's answer
- no OpenAPI or MCP operation is open
- nothing is due within five seconds, the park's hold

A call that waits on its service's memory with no timer counts as running.

The report also says whether the copy _holds nothing_: nobody waits for an answer of it, for a taking it hasn't confirmed or for anything it sent ([`holds.ts`](../../runtime/lib/src/kernel/holds.ts)). The host job reads that file and counts for how long the copy has held nothing. When the plane takes a copy away, it never stops it. It marks the copy's record _closed_, and the host job tells the copy. Callers pass a closed copy by. The copy runs on and finishes every call it holds, however long the wait, and leaves by itself at the first moment it holds nothing ([`leave.ts`](../../runtime/lib/src/kernel/leave.ts)). A task's last copy is closed once it has held nothing for the idle time, and the next call starts a copy again. A service that may park leaves the same way and sleeps: its record stays, and the next call wakes the same copy from its journal. So a call parked on a timer runs none of its code, but its copy's process stays up, holding its memory, until the call ends. A worker's run is the exception: closing its copy interrupts the run and leaves it to its replay ([`admission.ts`](../../runtime/lib/src/kernel/admission.ts)). Nothing in this guide takes a copy out of memory in the middle of a timed wait.

## Where it stops

The idle report also carries `nextDue`, the earliest moment one of the copy's journaled waits comes due, and no part of the plane reads it. It doesn't need to: a copy with a wait armed holds a call, so it's neither closed and gone nor asleep when the timer comes due. A service takes at most 1,024 calls at once ([`program.ts`](../../runtime/lib/src/kernel/program.ts)). A service holding that many waits takes no new call until one of them ends, and that includes the call that would wake them. A task's copy has no such limit: it takes every call it's sent and starts it at once, and the plane adds copies by the load they measure ([`units.ts`](../../runtime/lib/src/kernel/units.ts), [Running on several servers](../run/SEVERAL-SERVERS.md#more-copies-of-the-desk-one-copy-of-the-crm)). [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits) has the limits every agent shares.

## Try it

With `cernanto dev` running ([Quickstart](../../README.md#quickstart)), work from the `agents/` folder of a clone. The approval service deploys from its package with no compile and no model sign-in. Each command uses the same namespace, `default`. In one terminal, deploy the service and ask for the postdoc's account with a two-minute limit.

```sh
cernanto deploy -n default examples/basics/approval
cernanto call -n default examples/basics/approval requestApproval name="sequencing-account" timeLimitMinutes:=2
```

While that call waits, use a second terminal to crash the service. When the new process is ready, approve the request.

```sh
cernanto crash -n default examples/basics/approval
cernanto call -n default examples/basics/approval approve name="sequencing-account"
```

The first terminal should end with `approved`. A new process recovered the waiting request from the journal. Then ask again, crash the process the same way and decide nothing. The call should answer `expired` once the two minutes have passed, counting the time the copy was down. The [Approval notebook](../../agents/examples/notebooks/approval.md) runs the same exercise in one window.

From the `agents/` folder of a checkout, `cernanto compiled examples/basics/.cern/approval.cern` and `cernanto tests examples/basics/.cern/approval.cern` work without a plane. Find `queue?.shift()` in the code and the test that approves before a request exists.

To try the same thing without Cernanto, kill the process behind a reminder you run today, start it again, and see whether the reminder still comes on time.

## Where to go next

- [Events, waiting, and time](../WRITING-AGENTS.md#events-waiting-and-time), the author's rules for a wait.
- [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md), the records a timer and a call leave, and the full ticket desk run.
- [Versions side by side](../inside/VERSIONS-SIDE-BY-SIDE.md), what a deploy does to the calls each version holds.
- [The webhook relay](WEBHOOK-RELAY.md) and [Accounts and sign-ins](ACCOUNTS-AND-SIGN-INS.md), the event and the person above.
- [Testing](TESTING.md), the second session's tests and the triage when one fails.
- _Choosing an agent type_, what each kind is guaranteed.
- The support follow-up's [walkthrough](../../agents/examples/workflows/support-follow-up/README.md#5-interrupt-a-waiting-call), where a waiting call is killed twenty seconds into its one-minute window and its classification is asked once.
- [The cli's commands](../run/CLI.md#cernanto-call), every option of `cernanto call`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
