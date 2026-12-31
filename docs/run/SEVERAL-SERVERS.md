# Running on several servers without changing the agent

[Documentation](../README.md) · [Project README](../../README.md)

Once the plane marks a failed server as gone, its tasks can move immediately. Its services can move one lease period later, which is thirty seconds by default. Copies recover on the other servers from their journals. Consider a support desk that has outgrown one machine. Its agent runs as one process on one machine. It's told Engineering about a ticket and owes them a reminder if nobody answers. You want a second server to take new tickets, but if the first machine dies now, who remembers that Engineering already got the first message?

A queue can absorb a burst, and you can measure how fast your workers clear it. You size the workers and wire them to the queue on both machines. To survive a machine's death, you add a shared state store and write the failover code that tells the next worker where to resume. If the wait lived in the dead worker's memory, its run is lost. Giving another worker the ticket can send Engineering the first notice twice. If it asks the model to classify the ticket again, it can tell a second team.

I'd want a second server for that ticket even on a quiet morning. Cernanto is a new programming language you write in plain English, and its runtime, the _plane_, runs the same compiled TypeScript package on your laptop or on several Linux servers sharing a DynamoDB table and an S3 bucket on AWS. As a task, the desk can take tickets in parallel on those servers. If one server dies, another can pick up the wait with the first notice already recorded. Adding that server takes no edit to the desk's source or its code. [One machine or many](../RUNTIME-AND-GUARANTEES.md#production-notes-one-machine-or-many)

The [support follow-up](../../agents/examples/notebooks/support-follow-up.md) must send one reminder if nobody responds within the window. In `code/index.ts` inside the [package](../../agents/examples/workflows/.cern/support-follow-up.cern), `followUp` checks the result like this.

```ts
if (await responded(id, minutes * 60)) return { ...result, outcome: 'response' };
```

The [`responded` helper](../write/WAITING.md#which-kind-holds-a-wait) checks the ticket and divides the wait into intervals. A response recorded before or during the wait prevents the reminder. Recovery must preserve both the original notification and the pending wait.

## A server joins by writing its heartbeat

A deployed revision of the desk is a _version_. Each process running that version is a _copy_. On each Linux server the `cernanto-host` unit runs the host job, which starts the copies assigned to that machine. In `/etc/cernanto/machine.json` the new server needs its own private address and the same store URL as the first, `dynamodb://<region>/<table>?bucket=<bucket>`. [The machine file](../RUNNING-A-PLANE.md#the-machine-file)

The new host joins by writing its heartbeat to `hosts/<host>` in that store. The heartbeat lists the copies it runs. Its deadline is one lease after the write, `liveUntil: now + curLease` in the host job's `code/index.ts`. Each reader compares that deadline with its own clock. The host job checks its copies and writes again a third of a lease after its last write. [Host job package](../../cernanto/.cern/host.cern)

## Why the next copy can go to a busier host

The plane's controller assigns each new copy to a host. Among the live hosts that can take it, one holding none of this version comes first. The lowest pressure wins between hosts tied on that rule. Each copy measures its own resident memory. Pressure is the sum reported by the host's live copies divided by the machine's total memory. There's no per-copy memory reservation to set. [A copy's memory measurement](../../runtime/lib/src/kernel/workload.ts)

Each controller package holds its compiled code in `code/index.ts`. In `cernanto/controller/.cern/placement.cern`, `spread` counts copies of this version on each host. If spread and pressure tie, the remaining lines compare the number of copies held or starting, then the host names. [Placement package](../../cernanto/controller/.cern/placement.cern)

```ts
const za = (spread.get(a.host) ?? 0) === 0 ? 0 : 1;
const zb = (spread.get(b.host) ?? 0) === 0 ? 0 : 1;
if (za !== zb) return za - zb;
if (a.pressure !== b.pressure) return a.pressure - b.pressure;
```

The package's first test supplies a list of three copies for a made-up service version with one copy already on `h1`. It calls placement directly to check where those copies go. The pressures are fixed test inputs.

| Host | Pressure supplied | Placement the test expects |
| ---- | ----------------: | -------------------------- |
| `h1` |             `0.1` | Keep copy 0 here.          |
| `h2` |             `0.5` | Place copy 1 here.         |
| `h3` |             `0.9` | Place copy 2 here.         |

The least busy host keeps just one copy. By the time placement chooses a host for the last copy, it counts the one it just assigned to `h2`. It can spread the version in one pass before either new process has started.

## More copies of the desk, one copy of the CRM

A call can start the desk's first task copy. Only task agents scale. Each copy measures its process CPU time over each minute as a fraction of one core. A minute with no active call counts as zero. Waiting for an API, a model or another agent consumes little CPU. A task starved of CPU on a busy host can also report a low reading.

The controller adds the lowest readings of the past three minutes across the open copies, divides by the target (70 percent by default) and rounds up. When every copy uses a full core, the count can grow from one to two, then three, then five over successive windows. Queue length and failed deliveries never trigger an increase. The controller places new copies here or on other eligible hosts. A task version's limit is the sum of the available processors on eligible live hosts. Each host allows one open copy per available processor for each version. Starting copies count. Copies of other versions and copies already closed do not use that allowance. A two-CPU host can run two open copies of the new version while calls finish on the old one. Choosing the count and the hosts takes no model call. [Autoscaler source](../../cernanto/controller/autoscaler.cern.md) · [Execution package](../../cernanto/controller/.cern/execution.cern)

As the load falls, the controller is slower still. Once the copies' highest loads of the last fifteen minutes ask for fewer copies than are open, it _closes_ the extra ones, the copies that hold the fewest calls first. A closed copy is offered no new call. It keeps running and finishes what it holds, and it leaves by itself at the first moment nobody waits for anything it has. Nothing stops it before that, so a copy at work on a call, or waiting in one, is never taken away. If the load returns while a closed copy is still there, the controller opens it again and it takes calls in that moment, with no start. To close the last copy, the controller also needs a complete low CPU window, no pending request and no work held for the idle time, fifteen minutes by default. A new call wakes one copy. The CPU rate in `cernanto ls` uses the same process counters, normally sampled every ten seconds. A short burst in that display need not cause a scaling change. The numbers are settings of the plane, on `cernanto/controller/execution`: `load-target`, `add-steps`, `close-steps`, `load-step-seconds` and `idle-minutes`, with `task-min-copies` for the open copies a task keeps whatever its load, none by default.

The controller considers a copy _in trouble_ if any of these conditions apply.

- Its memory is still nine tenths full after two consecutive full garbage collections.
- It reported an active call and then sent no update for three minutes.
- It died twice in a row while holding work, even if it started serving again between failures.

The controller immediately closes that copy to new calls and opens or adds another copy in its place. The closed copy keeps its existing calls. Even if a call blocks the copy, the controller doesn’t interrupt it.

The controller compares the highest and lowest pressure across hosts. If the gap exceeds `rebalance-spread` (a quarter by default), the controller moves one task copy at a time. It considers only agents whose load it knows.

First it adds a copy on another host. Once that copy starts serving, the controller closes the copy with the fewest calls on the busy host. [What a copy holds](../../runtime/lib/src/kernel/holds.ts) · [How a copy measures its load](../../runtime/lib/src/kernel/load.ts)

The sandbox CRM, the service that keeps the tickets, runs one copy. A response entered on a ticket has to be visible to the call waiting for it. Both calls reach the same memory. The CRM stays resident unless the operator lets services park. A job of yours runs one copy as well, always up: its live body, a tool, a session or a connection, lives in one process, and every call has to find it there. An agent of yours that implements an OpenAPI document follows its type too: a task with a document gets more copies under load, as the desk does, and a service with one keeps its one copy. When the task has no serving copy, the router asks the controller to wake it on the first HTTP request. [How the agent lives](../WRITING-AGENTS.md#how-the-agent-lives)

### Capacity for an investigation

A [loop agent](../write/LOOP-AGENTS.md) scales like a task. A copy starts a session of the coding assistant for each call it takes, with no limit of its own, so twenty calls at once are twenty sessions. Each active coding tool can run a child process, which the copy's own load doesn't measure, so size hosts for those processes as well as the copy. Every session shares one provider's rate limit.

For recovery on another host, make the selected coding tool and its credentials available there and keep the durable store accessible. Test host loss under your own load. A successful process restart on a laptop does not measure whole-server failover time.

## If the server dies during the wait

The first call that can't reach a copy can uncover a dead server. When no copy takes the call, the caller asks the controller to look. The controller asks the host jobs named in the agent's copy records to start any missing copies. If a host job can't be reached, the controller marks its host gone. Even without a call, the dead host's last heartbeat lapses within a lease and the next pass finds it. There's no HTTP health check for a host or an agent. In a network split, the answer to such a check depends on which machine asks. Readers of the store have the same heartbeat and its deadline to go by. [How the controller follows up a missed call](../../cernanto/controller/.cern/execution.cern)

The controller records the moment it first marks the host gone as `hostGoneAt`. Here's one possible placement on three servers sharing a store, with room on B and C.

```text
A holds the desk and the CRM
          |
          | A's host job can't be reached, or its heartbeat lapses
          v
A marked gone (hostGoneAt)
          |-- desk task can move now                 --> B
          +-- CRM service can move one lease later   --> C
```

The placement source makes "a service's or a listener's slot" wait a lease. The placement package's `code/index.ts` decides which copies wait on this line. [Placement source](../../cernanto/controller/placement.cern.md#a-move) · [Placement package](../../cernanto/controller/.cern/placement.cern)

```ts
const waits = version.type === 'task' || version.type === 'job' ? false : true;
```

That line reads the kind alone. For the CRM the code requires `moment - record.hostGoneAt >= lease`. At the default `lease-ms` setting, the service becomes eligible to move thirty seconds after the mark. It still needs a host that can take the copy, and the copy has to start there. The desk can have somewhere to run while the service it called is still waiting to move.

When the CRM's host dies, the waiting caller keeps sending its request until a copy answers for it. On its new host the desk has its journal, the log of its calls and their answers in the shared store. It reads back the recorded judgment, `technical`, which still maps to Engineering, and the answer to the first post. [The desk's teams](../../agents/examples/workflows/support-follow-up/teams.json)

Without a snapshot, the CRM recovers that service version's memory by replaying its journal. To restore a snapshot the new host must match its system image (`machineImage`), kernel, CRIU version and processor architecture, and have the snapshot's release installed. The host job checks the snapshot's signature with the plane's key. The copy resumes from the snapshot and replays the journal past its mark. [Host job package](../../cernanto/.cern/host.cern) · [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md)

## How callers reach the new copy

When the desk calls `getTicket`, its runtime reads the CRM's copy records in the store. Each names the version, whether the copy serves, and its private address and port. The desk takes the open copies in turn, on every server alike, and sends the journaled call straight to one. Each copy opens its call server on a free port from 20000 to 20999. [A call is a function call](../inside/A-CALL-IS-A-FUNCTION-CALL.md#the-road-between-two-copies)

Every server answers the plane's port, 7434 by default: the router runs on each of them, lets a request in and passes it to the copy of the agent its address names, on whichever server that copy runs. So an agent that serves an API answers at its own address on every server, with no port of its own and nothing forwarded between the servers. [The router's source](../../cernanto/router.cern.md) · [Serving an API](../write/SERVING-AN-API.md#one-address-on-every-server) · [Running a plane on your own servers](../RUNNING-A-PLANE.md)

## The recorded test moves the task while a service waits

The [placement tests](../../cernanto/controller/.cern/placement.cern) supply the controller with a host marked gone and a second, live host. A task and job can move immediately. A service marked a moment ago waits. Once a full lease has passed the service can move. A healthy listener stays on its host even under high memory pressure.

This test checks placement decisions using simulated host state. For an example of process recovery on a single machine see [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md).

## What survives losing a server

On a plane of one server, the desk is down until the machine comes back or you replace it. The usual deployment puts several servers in one availability zone. Placement has no zone information. DynamoDB and S3 keep the plane's writes across three availability zones of the region. If the servers' zone is lost, the journals and snapshots survive. The plane is down until compatible servers come up elsewhere against the same store. [What to expect](../RUNNING-A-PLANE.md#what-to-expect)

During service replacement, a published call waiting on the old version's memory can be forwarded to the new version under the same ID. A confirmed cancellation prevents forwarding. Deleting the deployment ends the retention guarantee. A job records the incoming request and answer, runs its body live and fails the call if interrupted. Before resubmitting a write with an uncertain outcome, check the provider's receipt. See [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits).

A host job can die while the machine stays up. Once its heartbeat has lapsed for a lease, its copies are started on other hosts as themselves, each under its own number and with its own log. A process that still runs on the first machine is fenced: its record names another host by then, and its next write to its log is refused. The controller itself runs on every host. Its `control/pass` record gives one controller the pass while its lease holds. A pass that outlasts its lease can overlap the next. [Execution package](../../cernanto/controller/.cern/execution.cern)

Measure failover with your traffic, front end, store and snapshot sizes. Check that a waiting call resumes, that a submitted write has only the intended effect and that the remaining hosts have sufficient capacity. The placement test alone establishes no recovery time or throughput guarantee.

## Try it

From the root of a clone, the cli can print the placement code and its tests with no plane running. Find `goneMove` in the first and compare the `hostGoneAt` values for services `501` and `502` in the second.

```sh
cernanto compiled cernanto/controller/.cern/placement.cern
cernanto tests cernanto/controller/.cern/placement.cern
```

On a running plane, including a laptop, list the hosts.

```sh
cernanto cluster hosts
```

Look for the new host's `NAME` and `yes` under `READY`. A listed host showing `no` is draining, or was found gone by a call while its heartbeat still holds. Once a host's heartbeat expires, its line disappears. `CPU` and `MEMORY` give the machine's totals, `RELEASE` what it's running, and `PRESSURE` the percentage of memory its copies account for. A coding tool or local MCP server started by a copy is outside that count. No listing shows which host holds each copy: you get pressure per host here, and `cernanto ls` has no host column. To debug a placement, ask the controller's execution module with a version's name, which is the name of its folder: `cernanto call cernanto/controller/execution copies name=default-examples-basics-counter-s20015 --in cernanto/controller` answers each copy of that version with its host.

If two servers each show only themselves, compare the store in their machine files. A server without that file uses its own disk ([The machine file](../RUNNING-A-PLANE.md#the-machine-file)).

With several live hosts, check capacity before taking one down. Use `cernanto cluster drain <host>` to drain it for maintenance. For a rolling upgrade install the release on all hosts before `cernanto cluster upgrade <release>`. The controller refuses both operations when only one host is live. See [Upgrading](../RUNNING-A-PLANE.md#upgrading) for the single-host restart procedure.

You can try the ticket on the workers you already run. Let one worker send the first notice about a test ticket. While it waits, take that test server offline, leaving the caller and a second worker up. Count the classifications and notices for that ticket, then check which team gets the reminder and whether the original caller gets an answer.

## Where to go next

- Follow the request between servers and the records that let it resume. [A call is a function call](../inside/A-CALL-IS-A-FUNCTION-CALL.md) · [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md)
- _Choosing an agent type_ covers each kind's guarantees. _The store_ covers where the journals and snapshots live, and _Serving an API_ follows a request from the plane's port to the agent that answers it.
- For installing a second host and draining the first, see [Running a plane on your own servers](../RUNNING-A-PLANE.md) and [The cli's commands](CLI.md#cernanto-cluster).

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
