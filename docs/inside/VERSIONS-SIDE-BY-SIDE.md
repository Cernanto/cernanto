<a id="versions-side-by-side-a-deploy-needs-no-quiet-hour"></a>

# Deploy a new version while calls are in progress

[Documentation](../README.md) · [Project README](../../README.md)

It's noon and you have a fix for the agent that quotes room prices on a hotel's booking site. Forty quotes are in progress. A few guests have a five-minute hold on a price while they decide.

If you stop the old process to start the new one, you may need to wait for a quiet hour or a maintenance window. Stopping it interrupts any requests you haven't allowed to finish. A queue can hand a request to the new process, but starting over means looking up the room price again. A guest who was holding a price could get a different quote.

Waiting for existing requests to finish works well when they take seconds. You don't know how long a guest will take to decide. Should that determine when you can deploy a fix?

The [contracts example](CONTRACTS.md) uses two tasks. The customer asks `quote` to hold a price and `quote` asks `rates` for the nightly rate. A deploy changes the response from `rates` while a quote is still open.

Use `cernanto calls quote` to compare the calls. The CALL column gives each call's stable ID. The version and copy are separate fields. Use the ID to follow the call across a process restart or a handoff.

Both agents are tasks, and this is a task's rule. Its new version takes the new calls from the moment it's ready. The old version finishes the calls it holds, however long they wait, and retires once it holds nothing. A job rolls the same way. A service or a worker is replaced instead, and its new version starts with fresh memory. A service's calls that only waited on the old version's memory start again in the new one. So a call its caller waits for isn't dropped, though it doesn't finish on the old version.

## The rule, in the controller's own source

The controller, `cernanto/controller`, is the platform agent that makes what runs on the plane match what was deployed. It's compiled from English sources like yours ([The platform in its own language](PLATFORM-IN-ITS-OWN-LANGUAGE.md)). It works in passes: each pass reads the agents record and what runs, and acts on the difference. Its module that plans versions states this guide's rule in two sentences ([`rollout.cern.md`](../../cernanto/controller/rollout.cern.md)):

```md
A TASK OR A JOB ROLLS WITH OVERLAP: the new version is appended
beside the one it has, and the older one's copies are closed once the
new one serves, each leaving when it holds nothing.
A SERVICE OR A WORKER ROLLS BY REPLACEMENT, its older versions marked
draining as above, so their copies are closed before the new
version's copy starts.
```

In the code the compile wrote for that module, the choice takes two lines. From the root of a clone, `cernanto compiled cernanto/controller/.cern/rollout.cern` prints the whole module. These two lines decide whether an agent's older versions start draining before its new one is added:

```ts
const overlap = type === 'task' || type === 'job';
if (!overlap) working = drain(working, (v) => v.agentId === agentId && ofLife(v, entryLife));
```

Each version in the agents record identifies its package by digest and has a status of `pending`, `active` or `draining`. It also has a numeric port allocated by [the controller](../../cernanto/controller/reconcile.cern.md). Compare the version in the call summary with the version in the listing. The call ID stays independent of both.

A copy is one process running one version, and its call server listens at a port of its own. The copy's record in the plane's store says where that is, whether the copy serves and whether it's _closed_. A closed copy is offered no new call. It runs on, takes a call that still reaches it and leaves by itself once it holds nothing ([`copy-record.ts`](../../runtime/lib/src/kernel/copy-record.ts)). A caller reads those records, takes the open copies in turn and posts the call straight to one ([The road between two copies](A-CALL-IS-A-FUNCTION-CALL.md#the-road-between-two-copies)).

<a id="how-a-version-comes-and-goes"></a>

## How a new version takes over

For a task or a job, in the order it happens:

1. **Planned.** The deploy ships the agent's entry, which names the new package by its digest. The controller's next pass appends a version, `pending`, on a fresh port.
2. **Serving once its copy is ready.** The host job on the host the placement chose starts the copy. As soon as the copy's record says it serves, callers can choose it. The copy's runtime tells the controller with a word of its own, `copyReady`, and the pass that word asks for makes the version `active` ([`controller.cern.md`](../../cernanto/controller.cern.md)). No health check over HTTP decides it.
3. **The old version's copies are closed.** The same pass marks the older version `draining`. Every copy on its list is closed, and each copy's record says so. From then on, callers pass those copies by. In the execution module's words, "Its copies are CLOSED, each to finish what it holds and leave by itself, and none is told to stop" ([`execution.cern.md`](../../cernanto/controller/execution.cern.md)). The host job tells each copy that it's closed and does nothing more to it: "NOTHING ELSE IS ASKED OF A CLOSED COPY: it leaves by its own acts, at a moment of its own, and writes on its record that it has left; no grace runs for it and no last resort ends it" ([`host.cern.md`](../../cernanto/host.cern.md)).
4. **Retired.** A closed copy leaves at the first moment it holds nothing. It stops taking calls, writes on its record that it has left, and exits. Its last word is `copyExited`, which asks for a pass. The controller keeps the copy's departure on record for a minute so a sender can safely choose a successor. It retires a drained version once its copies are gone.

Step 3 is one line in every caller's runtime, at the point where it chooses a copy ([`transport.ts`](../../runtime/lib/src/kernel/transport.ts)):

```ts
// A copy told to leave takes no new call: a call is posted to one
// that stays, or waits for one, never pinned to a copy that will
// only decline it. A closed copy is passed by the same way, though
// it would take the call: it is on its way out, and a call sent to
// it would only keep it. A call named to a host reaches the copy
// there.
if (host === undefined && (saysLeave(record) || saysClosed(record))) continue;
```

A service or a worker goes the other way round. The pass that plans its new version marks the older one `draining` first, so its copy is closed. The new version gets its copy only once the old copy knows that it's closed. "So the old copy has stopped listening on its fixed port, a worker's run has ended and a service's waits are being answered before the new copy starts" ([`reconcile.cern.md`](../../cernanto/controller/reconcile.cern.md)). A call made in that moment waits for the new version to start.

The closed copy keeps every call that has recorded work outstanding, such as an armed timer or a call to another agent in flight. In the runtime's words, "A call with durable work outstanding finishes here" ([`program.ts`](../../runtime/lib/src/kernel/program.ts)). A call that only waits on the version's memory can't finish there, since "whatever would wake it now arrives at the newer one". So the copy answers that its version is replaced, and the caller asks the new version, which takes it as a new call. A worker's run ends, and the new version starts its own.

When a change is compatible, the agents that call the changed one across the wire keep their packages and their processes, and none is recompiled or restarted. The exception is an interface: a compatible change to one recompiles its implementors and consumers too ([How a change is classed](CONTRACTS.md#how-a-change-is-classed)).

A module runs inside the agents that link it. So a deploy that changes a module gives each of those agents a new version of its own, by its own kind's rule, up to eight such changes a pass by default ([`rollout.cern.md`](../../cernanto/controller/rollout.cern.md), [`reconcile.cern.md`](../../cernanto/controller/reconcile.cern.md)). A call to a module's function from outside, made through the plane's API as `cernanto call` makes it, runs the module as deployed. Right after a deploy, the API keeps asking for up to a minute while the agent the module runs inside rolls onto the new package ([A module and its user](../WRITING-AGENTS.md#a-module-and-its-user)).

The `ofLife` in the controller's lines above holds each version to its agent's life. A life runs from the agent's first deploy to its delete, and a new version doesn't start a new one: both versions of `quote` below served one life. A call is held to the life it began in. If you delete an agent while a call to it waits, the call ends with an error that says so, and an agent deployed later under the same id doesn't take it.

## Recorded: a five-minute quote across a deploy

The [example sources](CONTRACTS.md#the-contract-derived-from-the-code) define a hotel price and a quote that can stay open for a specified time. Follow [the steps](CONTRACTS.md#try-it) in a disposable workspace to see the overlap.

1. Request a double for three nights with a five-minute hold. The old `quote` calls `rates`, reads €120 per night and starts its timer.
2. Add a currency field to the result of `rates`. The deploy classifies this as a breaking change and recompiles `quote`. Watch `cernanto ls -w` while the versions change. A `degraded` status means some copies are ready but fewer than requested. Memory reflects the combined copies when all have reported.
3. The original call finishes on the old version after its timer. It returns `{"total":360,"available":true}` using the rate read before the deploy.
4. Request a suite for two nights on the new version. The price is €300 per night and the total is €600. Inspect the call in Trace. The answer from `rates` now includes `currency`.

Both of `quote`'s answers carry the same two fields, `total` and `available`. The currency arrived one call deeper, in the answer from `rates`.

The price held because of the order in the code the compile wrote for `quote`. It reads the price before the hold, and after the hold it makes its answer from that price:

```ts
const rate = await getRate(room);
if (hold !== undefined && hold > 0) {
  await new Promise((resolve) => setTimeout(resolve, hold * 1000));
}
const result = { total: rate.pricePerNight * count, available: rate.free > 0 };
```

The source asks for that order in one sentence: "Read the room's price and how many are free first, then hold the quote for the seconds given, none when none are given, and answer after it." The coding assistant decided how to write that once, at `quote`'s first compile. The amend in this deploy wrote the same code back, line for line.

A second session wrote `quote`'s three tests from the source and the contract without seeing that code, and the tester on the plane ran them live. One of the tests holds a quote for two seconds. A failure would have gone back to the side at fault, the code or the tests, for another round ([Inside a compile](INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)). In this deploy the second session updated the tests of `rates`, whose contract had changed, and reused `quote`'s three as they stood.

What passed is kept in the package, and a later compile changes only what moved. So every run of a version takes the same path for the same input. Each copy runs the code its package carries, which was verified live here; a deploy with `--no-verify` ships the code without running the tests on the plane. No model has a say in which version answers a call. The controller's code and the runtime's line above decide that from the records, and neither agent asks a model anything when it runs. In an agent whose code asks for a judgment, like the triage example below, that answer still comes from a model. It's typed and kept to the branches the code allows, and a fresh one can vary.

## Where it stops

If a service call was waiting only on the old version's memory, it starts again from the beginning on the new version with fresh memory. The steps before the wait run again. Keep state that must survive a deployment in an agent that owns storage.

A call with recorded work outstanding stays on the old version instead, and the event that would wake it may no longer arrive there. The example collection's approval service is that case. Its compiled code arms a timer for a request's time limit ([`approval.cern`](../../agents/examples/basics/.cern/approval.cern), `code/index.ts`), so a request pending at a deploy stays on the old version. An `approve` sent after the deploy reaches the new version, which holds no request of that name and ignores it. The old request answers `expired` when its time runs out.

A caller can read a copy's record just before the controller marks it closed. If the call reaches that copy while it's still running, the copy accepts it and finishes it before exiting. A call goes to another copy only when its own has left for good, and a copy that left never took it ([`transport.ts`](../../runtime/lib/src/kernel/transport.ts)).

If a process dies during a call on the old version, the same copy restarts on its server or another one. It stays closed to new calls and keeps its number and log. What happens next depends on the agent type. A task replays the call from its journal on the version that accepted it. A job returns an error message and does not run again. See [The journal and snapshots](JOURNAL-AND-SNAPSHOTS.md#where-it-stops).

A call made without waiting for its answer has one risk of its own, told in [Deploying over running work](../RUNTIME-AND-GUARANTEES.md#deploying-over-running-work). A service replaced while such a call waits in its memory hands it to the new version once that serves, where it starts again from its first line.

## Try it

With `cernanto dev` running and a coding assistant configured ([Coding assistants, model access and local services](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services)), the example collection's triage example puts two versions side by side on your own plane. From `agents/` in a clone, deploy it and start a call that waits ten minutes:

```sh
cernanto deploy examples/basics/triage
cernanto call examples/basics/triage triage message="I was charged twice for order A-1042" minutes:=10 &
```

While that call waits, open `examples/basics/triage.cern.md` and change the end of its last sentence from `answer the category and the order id.` to `answer the category, the order id and the minutes it waited.`. Then deploy it and ask again with no wait:

```sh
cernanto deploy examples/basics/triage
cernanto call examples/basics/triage triage message="I was charged twice for order A-1042" minutes:=0
cernanto calls examples/basics/triage
```

Look for the new version's response, such as `{"category":"billing","orderId":"A-1042","minutes":0}`, while the earlier call is still running.

Ten minutes after it was asked, the first call answered `{"category":"billing","orderId":"A-1042"}`, in the form it was compiled with ([its section](../../agents/examples/notebooks/triage.md#two-live-versions)). Copy a value from the CALL column whole and pass it to `cernanto trace` to read that call as a conversation. In another terminal, `cernanto ls -w` prints the table again whenever it changes. In the web UI, an agent's panel lists its versions under History, each with its status.

The counter shows a service's side, and it needs no model at all. On a fresh plane, run `cernanto deploy examples/basics/counter` first, then `cernanto call examples/basics/counter next` a few times. Then run `cernanto restart examples/basics/counter`, which asks for a new version of the same code. That version's first call answers 1, from fresh memory.

To repeat the hotel's run, [Contracts](CONTRACTS.md#try-it) has the two sources and the long call. Keep `cernanto ls -w` open while you deploy the currency sentence.

You can run the same test without Cernanto, on any agent you run today: deploy a change while one of its calls waits a few minutes, and see which version answers that call, if either does.

## Where to go next

- [Contracts](CONTRACTS.md), for why that deploy recompiled `quote`, and where the plane refuses a call prepared against another contract.
- _Choosing an agent type_, for what each kind keeps between calls and across a deploy. [How the agent lives](../WRITING-AGENTS.md#how-the-agent-lives) has the short version.
- [The journal and snapshots](JOURNAL-AND-SNAPSHOTS.md), for the replay behind a takeover.
- [A call is a function call](A-CALL-IS-A-FUNCTION-CALL.md), for the road a call takes to the copy it chose, and what each side records.
- [Upgrading](../RUNNING-A-PLANE.md#upgrading), where a release of the plane itself moves one server at a time with `cernanto cluster upgrade <release>`, and the platform's own agents then roll onto it.
- [Comparisons](../COMPARISONS.md#the-next-stop-temporal-inngest-restate-or-aws-step-functions), for changing a workflow with runs in progress on a durable workflow engine.
- [CLI reference](../run/CLI.md), for every option of `cernanto deploy`, `cernanto calls`, `cernanto ls`, `cernanto trace` and `cernanto restart`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
