# The journal and snapshots: kill an agent's process mid-call, and the call still answers

[Documentation](../README.md) · [Project README](../../README.md)

Eight seconds into a call for Ada, we killed the desk agent's process with `kill -9`. A new process answered with `{"number":5,"name":"Ada"}`. Ada got the number the first process had already reserved. The counter was called only once. A check-in agent for a walk-in clinic needs exactly that. A patient types her name at the kiosk, the agent takes the next number from the clinic's queue counter, waits half a minute while a desk gets ready, and prints her ticket. Write that agent the usual way, as a model with tools in a loop or a function in an agent framework, and the run lives in its process: the number it took is a variable in that process's memory. If the process crashes during that half minute, the run goes with it. The kiosk tries again, the agent starts from the top, and it takes a second number. The screen calls 5 and nobody comes, while Ada sits holding 6. Put a text message or a card payment where the number is, and the retry sends the text twice or takes the payment twice.

The usual answer is durability you write yourself. You save the run's state after every step, load it when the run starts again, and put a key on every write that mustn't happen twice. Or you wire a framework's checkpoints to a database and learn which steps it runs again on a resume. Or you move the work into a durable workflow engine and keep its code deterministic by the engine's rules ([Comparing Cernanto](../COMPARISONS.md#the-next-stop-temporal-inngest-restate-or-aws-step-functions)). That works. The comparison example's hand-written loop saves its conversation to a state file after every turn, "so a rerun after a crash resumes", and keys its refund by the order id ([`refund-loop.ts`](../../agents/examples/comparison/loop/refund-loop.ts)). But that's code you write and keep in every agent. And in the comparison's own table, a crash mid-case still means "the state file is reloaded, the model asked again" ([the comparison notes](../../agents/examples/comparison/README.md)), so the model's second answer can differ from its first.

I don't think an agent's author should have to write durability. Durability in Cernanto, a new programming language whose sources are plain English, is the kind you never see: no sentence of the source asks for the recovery, and no line of the generated code does. For this guide we killed a desk like the clinic's with `kill -9` eight seconds after its call began. The call still answered with the number it had taken, and the counter it took the number from was asked once. Behind that is a journal. The runtime records every call an agent makes to other agents, every operation through the APIs its source names, and the agent's own timers and random draws. After a crash, a replay answers those steps from the journal, and on Linux servers a snapshot of the process keeps that replay short.

## Recorded: a desk killed eight seconds after its call began

The example uses the counter and a small task in a disposable namespace. Save this source as `ticket-desk.cern.md` to follow along.

```md
# Ticket desk

Uses: examples/basics/counter

Given a guest's name, take the next queue number, then wait thirty
seconds while the desk gets ready, and answer the number with the
name.
```

Its `Uses:` line grants `examples/basics/counter`, a service that keeps one count for everyone who calls it ([its source](../../agents/examples/basics/counter.cern.md)). The deploy wrote the desk's package, `.cern/ticket-desk.cern`. In that package's `code/index.ts`, the sentence became these lines of `issueTicket`, shown here without the debug line between the call and the wait:

```ts
const number = await next();
await new Promise<void>((resolve) => {
  setTimeout(resolve, 30_000);
});
```

A model decided those lines once, at the compile: one call to the counter, then the wait. The coding assistant wrote them in one attempt. A second session wrote the test from the source and the contract without seeing them. The tester on the plane ran that test against a temporary deployment of the desk, which called the counter: `✔ takes a queue number, waits thirty seconds, and answers the number with the name`, then `ok 1 test passed  30s`. If it had failed, the failure would have gone back to the side at fault for another round ([When a test fails: the triage](INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)). The package keeps what passed, so every call of this version takes that path. A loop, by contrast, asks its model for the next step on every run.

The counter returned 4 just before the test. The desk took number 5 for Ada. Eight seconds into the call the process was interrupted. A replacement returned `{"number":5,"name":"Ada"}`, and the next direct call returned 6. The recovered function ran `await next()` again, but the counter received no second request.

The call trace contains one request to the counter followed by the timer and the reply. The following diagram reconstructs the journal from the operation sequence.

```text
the code                             the desk's journal
(Ada's call arrives)                 request ack    issueTicket, Ada
await next()                         request sent   next, to the counter
                                     response ack   5
setTimeout(resolve, 30_000)          observed       timer armed with the original deadline
             -- process interrupted eight seconds into the call --
(a new process runs issueTicket again from its records)
await next()                         nothing new: handed 5 from its response ack
setTimeout(resolve, 30_000)          nothing new: its due moment has passed
                                     observed       timer fired
(the answer leaves)                  response sent  {"number":5,"name":"Ada"}
```

The new process found an accepted request without an answer. The desk is a task, so it ran the function from its first line. The `response ack` for `next` returned 5. The timer's record contained the original deadline. When the process resumed, that deadline had passed, so the timer completed without another wait. The function constructed the answer from the recorded number and Ada's name.

## What the journal holds, and nothing else

The compiler gives every coding session the same [guidance on replay](../../cernanto/compile/sessions/doctrine/language.md). A linked function runs again inside its host. It can compute without waiting for a journal flush. A task, service or worker records the outcomes of agent calls, named interface checks, granted OpenAPI and MCP operations and the plane's storage operations. The journal also holds the agent's own timers, clock reads and random draws. A refusal is an outcome too.

A module calls [`operation(mode, input, run)`](../../runtime/lib/src/language/operation.ts) from its generated `os.js`. The runtime snapshots the complete input before waiting for storage. Each attempt receives its own copy of that snapshot as the first callback argument. The second argument identifies the attempt and carries the stable ID of a recorded write. Use the supplied copy throughout the callback. The WAL uses the same `observed` records for every provider.

| Policy        | On first execution                                         | On recovery with no recorded result              |
| ------------- | ---------------------------------------------------------- | ------------------------------------------------ |
| `read`        | Run the read and record the answer                         | Repeat the read                                  |
| `write`       | Commit an intent before the effect, then record the answer | Report an unknown outcome for an existing intent |
| `recoverable` | Commit an intent and give the provider the ID              | Ask the provider to resolve the same ID          |
| `local`       | Require a live caller                                      | Refuse before touching a local path              |

Once a result is durable, the caller reuses it. The callback returns plain JSON or void, including in a live job. The provider encodes bytes and dates before returning and restores the public types after the operation. A live job receives an undefined write ID. A recorded callback cannot start another operation, including a local file transfer. Ordinary configuration calls still work inside the callback. A module function that performs ordinary computation needs no wrapper.

Consider a setting that already has the requested value. The configuration agent reads the document and returns immediately. When it has to change the setting instead, it makes a conditional write. If that write lands and the process dies before answering, replay must return the **original read**. Reading the changed document would skip a write the journal remembers. Recording the outcome of each storage operation keeps both paths consistent.

During recovery the original write may already have committed. If the store or its receipt cannot be read, recovery retries the lookup using the same ID. Only a confirmed result settles the write. A refusal before the initial dispatch can be recorded immediately.

Before dispatching a document write, the runtime commits a write intent with an operation id at the request's position. A new request gets its own id even when it uses the same business key. The SQLite provider inserts the id in `document_writes` in the same transaction as the mutation. The DynamoDB provider uses a transactional write of the document and a receipt in a separate key space. A later owner finding the receipt returns the original success. It leaves a subsequent writer's version alone. These private receipts are retained separately from the journal and are not removed at a log cut.

A successful document write usually returns the exact value that the caller supplied. The provider records just the success flag and restores the public result from the checked inputs. The journal checks the argument digest on replay. A lost comparison records the actual value it observed. For large reads, the first row in a segment stores compressed data and its SHA-256 digest. Repeated reads of the same data store only that digest. Each checkpoint starts a fresh set of digests before any later write can depend on it. Recovery verifies the data before delivering it. A missing or corrupt value stops recovery.

Recovery reads the rows in sequence. SQLite uses a cursor. DynamoDB reads one page at a time and fetches each spilled value from S3 in order. The runtime keeps large operation results compressed in memory and expands a result when a call consumes it. The memory needed for the retained history still grows with the number of entries and distinct compressed results.

Each document listing is an observation. The controller shares one view of the hosts, copy records and control records across the version checks in a reconciliation pass. Each version still reads its own order. The check after a removal and the next pass read a fresh view. This keeps the number of full listings independent of the number of versions being checked.

A large document is uploaded to a unique S3 key before the DynamoDB transaction. The committed item and receipt identify the winning upload. The receipt also identifies any replaced object for delayed cleanup. A refusal on the initial receipt read can be recorded before any transaction is sent. If a transaction may have landed and confirmation fails, the owner leaves the intent open. Recovery waits for access to the same receipt before deciding the outcome. A lost reply can then be distinguished from a lost comparison. An upload that never reached the transaction can be orphaned. A standalone object write has no joint transaction with the journal. If the write was dispatched and its result is absent on recovery, the runtime reports an unknown outcome rather than risking a second overwrite or removal. Completed object reads replay their original bytes. Machine-local file transfers used by the host run in its live job.

Other providers can accept a write before its result is recorded. A service call started over on another version can also repeat a write. Give external writes a stable business key and keep them behind a recorded call ([Reaching the outside world](../WRITING-AGENTS.md#reaching-the-outside-world)). The built-in prompt providers run one live request per recorded `oneShot`, including their fetch retries and child-process timers. Failed attempts inside the provider cannot change the replay order. A final provider refusal is recorded with its original error. An interrupted request without a confirmed reply or receipt reports an unknown outcome. The materializer binds agent inputs to their source positions, including functions passed directly to a promise. Libraries and storage drivers keep machine time.

A job runs live inside its call. Its copy still records the request and final answer. If the process dies mid-call, the answer ends with the words "a job's call is not run again" ([`log.ts`](../../runtime/lib/src/kernel/log.ts)). A failure thrown by application code ends the call for every agent type. A transport retry resends a recorded message, and a transient operation can retry inside its own boundary.

A judgment is a call too, to the agent that asks the model. Its typed answer is recorded like the counter's 5, and a replay hands it back without asking again. The support notebook interrupts `examples/workflows/support-follow-up` after it posts to Engineering, while it waits for a reply. Check the trace for one classification and the transcript for one alert and one reminder ([Interrupt a waiting call](../../agents/examples/notebooks/support-follow-up.md#2-interrupt-the-desk)). That's the other side of the comparison's row quoted above. In the loop, a crash leaves "the model asked again". The compiled desk's side reads "the call resumes from its journal, judgments never re-asked". A fresh judgment can still read a ticket wrong and send it to the wrong team. What a replay can't do is ask again and send the same ticket to a second team ([Judgments](../write/JUDGMENTS.md#the-model-decided-once)).

## Seven kinds of record

Each copy of an agent, a process running one of its versions, keeps one journal. It's a write-ahead log with seven kinds of record ([`log.ts`](../../runtime/lib/src/kernel/log.ts)). An ack records that a side took a message. A mark is a point where the journal can be cut.

| Record               | Written by       | What it holds                                                                                     |
| -------------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| `request sent`       | the caller       | the request, before it leaves                                                                     |
| `request ack`        | the agent called | the request it took, and the shape its runtime records a body in; the body runs under it          |
| `response sent`      | the agent called | the answer, before it leaves                                                                      |
| `response ack`       | the caller       | the answer, before the code gets it                                                               |
| `observed`           | the copy itself  | a clock batch, draw, timer, write intent, operation outcome, requested acceptance or cancellation |
| `checkpoint started` | the copy         | a mark, with every request and answer still open                                                  |
| `checkpoint done`    | the copy         | the mark completed, with the snapshot's name when there is one                                    |

A call between two agents uses the first four, two on each side, each written before the message it stands for leaves. [A call is a function call](A-CALL-IS-A-FUNCTION-CALL.md#the-road-between-two-copies) follows one between two copies, record by record. In short, the caller posts its request again every ten seconds until it has recorded the answer. The other side taking the request doesn't stop those posts. The agent called posts its answer again until the caller has acked it, and the caller's own next post fetches it too. A post of a request that the journal already holds runs nothing. After a mark, the journal remembers less of what was answered. An answer its caller hasn't acked is kept until the caller acks it or is owed nothing, because its copy has left for good or its agent's life has ended. For an acknowledged answer the receiver keeps its ID for another minute. For a publish, the sender confirms acceptance only after its own `response ack` is durable. A live sender confirms when it stops sending. The receiver keeps the ID for one day from the later of confirmation and completion, then drops it at a checkpoint. Until the confirmation arrives, the receiver says the taking to the sender again and keeps the ID protected. A crash before the next checkpoint can lose a confirmation, in which case the receiver conservatively keeps the ID. A parent's return stops its continuations while the resend loop keeps delivering its recorded requests.

A replay consumes the recorded answers without posting those requests again. If a service's version was replaced, or the copy a request was sent to has left for good, the transport closes the old request and asks another copy using the original arguments ([`durable-backend.ts`](../../runtime/lib/src/kernel/durable-backend.ts)).

Every input uses the same operation counter within its call. For an outgoing call, replay checks the agent, function, wire arguments, explicit key, host, interface binding, wait mode and request for acceptance. If the runtime cannot choose a destination, the refusal carries the call details that would otherwise have appeared in the outgoing request. A code location checks what an operation is. It cannot redirect a read to a different sequence. The journal orders asynchronous completions across all calls that share service memory. A service answer records how many operations its function issued. Cold replay and a restored snapshot both check this count and the identity of each input before allowing new work ([`journal.ts`](../../runtime/lib/src/kernel/journal.ts)).

Each read of `Date.now()`, zero-argument `new Date()`, `Date()` or `performance.now()` gets its recorded value. Up to 256 consecutive reads at one site in one synchronous stretch can share a row. A different site, another operation or a yield ends the batch. When the log ends between rows, every durable row still represents a prefix of what the code observed.

A timer keeps its original deadline. A zero-delay timeout, an immediate and each tick of an interval go through the same scheduler as other timers. Cancellation stops pending timers and signals the call's outstanding deadlines. An explicitly unreferenced one-shot timeout can finish best-effort process cleanup after an ordinary return. Use that only for cleanup that may be lost on process exit, never for changing replayable state or starting durable work.

The journal head preserves the highest recording format committed with a row, even across checkpoints. SQLite and DynamoDB check it when granting ownership and when the owner changes. A runtime cannot take ownership of a journal written in a newer format. The operation identity includes the recovery policy so replay cannot silently change a write into a read.

The sender records the request for acceptance before posting. The first acknowledgement or reply proves acceptance, even when a resend finishes before the caller has resumed. The journal delivers the callback before the result. A refusal before the receiver takes a call supplies no acceptance.

A copy records cancellation before acknowledging it. A service replays the stop in journal order to restore its memory. The open request carries the stop through a checkpoint, so a successor finishes a cancelled call without running or forwarding it. If the final answer was recorded first, it stands.

Each `request ack` identifies the recording format used when the call was accepted. Before replaying a body, the runtime [checks for an exact match](../../runtime/lib/src/kernel/execution.ts). An incompatible task call fails before the body runs. A service that cannot reconstruct its memory [retires its process](../../runtime/lib/src/kernel/program.ts). Existing versions normally run on their original release. Keep those binaries available and check external effects before resubmitting work. [Store compatibility](THE-STORE.md#how-the-machine-picks-the-store) is a separate check.

Journals and snapshots can contain call data in the clear. The contract's `Secret<T>` mark hides arguments and results in traces. Protect the store and its backups separately.

A journal append checks ownership, the last position and the floor left by the last cut. A process that has lost ownership cannot append. On a laptop, the journals for one agent's deployment life share a SQLite file under `journals/`. On servers, [a DynamoDB transaction](../../runtime/lib/src/kernel/store/dynamodb/logs.ts) appends a record and updates its journal head. The four basic records for an agent call require two such transactions on each side. Measure latency and storage costs with your own payloads, operation mix and workload.

## Snapshots keep the replay short

The counter's count is one variable in its package's `code/index.ts`, `let issued = 0;` ([`counter.cern`](../../agents/examples/basics/.cern/counter.cern)). A service's memory comes back by replaying its journal, every `next` its copy took, in the order of the records. That journal grows for as long as the version runs, and on Linux servers the runtime keeps it short. A copy counts the records past its last mark, and their bytes, which `cernanto ls` shows under JOURNAL. At 100 records the copy asks for a snapshot once it's at rest, with no call in flight and no recorded work pending, and at 500 it asks whatever it's doing ([`facts.ts`](../../runtime/lib/src/kernel/facts.ts), [`snapshot.ts`](../../runtime/lib/src/kernel/snapshot.ts)). It asks the host job, the platform agent that does the plane's work on each host. The host job's source says what follows ([`host.cern.md`](../../cernanto/host.cern.md#snapshot)):

1. The host job sends the process the prepare signal (`kill -USR2`). The runtime in it stops taking calls, holds the copy's next writes to its journal behind a gate, and lets the writes already on their way to the store land. At that settled moment it writes the mark, `checkpoint started` ([`pause.ts`](../../runtime/lib/src/kernel/pause.ts)).
2. `criu dump` saves the process tree. The host job lets the process go on the moment `criu dump` ends, before anything is packed, and the held writes land in their order. A `criu dump` still running after five minutes is ended and the snapshot refused.
3. The host job packs the saved tree into one archive and signs it with the plane's snapshot key (HMAC-SHA256, [The snapshot key](../RUNNING-A-PLANE.md#the-snapshot-key)). It puts the archive among the plane's objects and writes its name on the copy's record, with the mark's position.
4. The copy writes `checkpoint done`, naming the archive, and cuts its journal below the mark. Before replacing the record, the host saves a cleanup request for the previous archive. Its regular sweep waits at least a minute, checks the slot again and removes the old archive only when it is no longer referenced.

The snapshot holds the process at the mark, and the journal holds everything after it. A restore is the snapshot plus the short journal past the mark, one durable state, and every step keeps that state readable. Until the record names the new archive, it names the old one, and the journal stays uncut behind it. So a crash during the upload leaves the previous snapshot and everything since its mark, or the whole journal if there was no snapshot yet. The journal is cut only after the record names the new archive. A copy that never heard the host job's answer finds the name on its record and makes the cut at its next resume. Suppose a mark were taken on the counter just before the desk's ack of 5 reached it. That mark would carry the answer, still owed, past the cut.

When a copy's process is gone, whether from a crash or because the server it ran on died, the host job on the host where the copy is placed restores it from the snapshot its record names. It checks the archive's size and signature, and that this host runs the same system the snapshot was taken on, and then runs `criu restore`. The process takes in what its journal gained past the mark and arms its waits again from their due moments before it takes a call. A copy whose record names a snapshot is never started afresh, because the journal below its mark is gone. Snapshots need CRIU 3.18 or newer. The servers we test on run Debian 13, whose own repository ships CRIU 4.1.1 ([Before you start](../RUNNING-A-PLANE.md#before-you-start)).

## Where no snapshot is taken

A local plane, a server without usable CRIU and a copy that runs on every host do not take process snapshots. At the journal bound an idle task can checkpoint and cut the log. A job can do so at the bound even during a call because its body runs live. Services and workers without snapshots keep the whole journal for the version and replay it after a crash. Use `cernanto ls` to compare SNAPSHOT and JOURNAL sizes. See [the checkpoint rules](../../runtime/lib/src/kernel/snapshot.ts) and [Watching the plane](../RUNTIME-AND-GUARANTEES.md#watching-the-plane).

## Where it stops

A provider can accept a write just before its caller crashes. The generated OpenAPI and MCP modules record the intent before dispatch in a journaled call. If recovery sees the intent without its outcome, it reports the uncertainty. Check the provider’s receipt before issuing a new call. The same caution applies to a connection lost after dispatch. Give the provider a stable business key wherever it supports one.

GET, HEAD and OPTIONS requests and MCP tools marked read-only in the granted listing can retry on transient failure. Keep the input fixed across attempts. An operation replayed with different input fails the journal comparison. Empty successes such as HTTP 204 replay as `undefined`. A live job has no journal for the individual operation.

What happens during a deploy depends on the agent type. A task’s old version finishes the calls it already has. A service call waiting on the old version’s memory starts from the first line on the new version, with fresh memory. That repeats the earlier steps. A service call with a recorded timer pending or a call in flight finishes on the old version. See [Deploying over running work](../RUNTIME-AND-GUARANTEES.md#deploying-over-running-work) and _Two limits_ in that section.

Only the copy that owns a journal reads it. If the process dies, the same copy starts again on that server or another. It finishes the work in its journal according to the rules for its agent type. A copy leaves for good only when it has no work left.

If a service is replaced while handling a published request, it keeps the request until a copy of the new version is ready. It then forwards the request to that copy. Each retry uses the same request ID.

The snapshot limit counts records. There’s no minimum time between snapshots. See [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits).

## Try it

In a disposable namespace with the [examples deployed](../RUNTIME-AND-GUARANTEES.md#local-setup), crash the demo counter between two calls. It needs no model.

```sh
cernanto call examples/basics/counter next
cernanto crash examples/basics/counter
cernanto call examples/basics/counter next
```

Use a disposable namespace for crash exercises. Confirm that the original call has settled and inspect the effects before trying another interruption.

The second number follows the first, as in the counter notebook, because the count came back from the journal ([counter, a service](../../agents/examples/notebooks/counter.md)).

To repeat this guide's run, start `cernanto dev` with a coding assistant configured ([Coding assistants, model access and local services](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services)). Save the desk's source above as `ticket-desk.cern.md` in an empty folder outside the clone, then run these from that folder:

```sh
cernanto deploy ticket-desk
cernanto call examples/basics/counter next
cernanto call ticket-desk issueTicket name=Ada
```

Eight seconds into the call, run `cernanto crash ticket-desk` in another terminal. When the first terminal answers, run `cernanto call examples/basics/counter next` again. Ada's ticket should be the only number between the two you took yourself.

To repeat the exercise with a recorded judgment, start a support call on the same sign-in.

```sh
cernanto call examples/workflows/support-follow-up followUp ticketId=T-7005 responseWindowMinutes:=1
```

Once the desk posts to the sandbox, about twenty seconds into the call, run `cernanto crash examples/workflows/support-follow-up` in the other terminal. Wait for the original call to answer, then read `cernanto trace examples/workflows/support-follow-up`. The [recorded run](../../agents/examples/notebooks/support-follow-up.md#2-interrupt-the-desk) answered after 71 seconds. Run `cernanto ls` and read the JOURNAL column.

Without Cernanto, kill an agent you run with `kill -9` partway through a run, start it again the way your system does, and count what the second run does over again.

## Where to go next

- [A call is a function call](A-CALL-IS-A-FUNCTION-CALL.md), for how a call's four records travel between two copies and what each side does when a post goes unanswered.
- _Choosing an agent type_, for what each kind is guaranteed, including a service's memory and a job's live body. [How the agent lives](../WRITING-AGENTS.md#how-the-agent-lives) has the short version for authors.
- [Judgments](../write/JUDGMENTS.md), for the typed question a model answers at run time.
- [Inside a compile](INSIDE-A-COMPILE.md), for the second session that wrote the desk's test and the triage a failure would have gone to.
- _The store_, for what is kept where, on a laptop and on servers.
- [Running a plane](../RUNNING-A-PLANE.md), for CRIU and the snapshot key on your servers, and [What to expect](../RUNNING-A-PLANE.md#what-to-expect) when a server dies.
- [Reaching the outside world](../WRITING-AGENTS.md#reaching-the-outside-world), for the rule an author writes by.
- [The cli's commands](../run/CLI.md), for every option of `cernanto call`, `cernanto trace` and `cernanto ls`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
