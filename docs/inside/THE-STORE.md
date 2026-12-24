# The store: no database to pick before your agent's first line

[Documentation](../README.md) · [Project README](../../README.md)

The basics' counter keeps one count for everyone who calls it, brings it back after a restart, and names no database in its source or its code. Written the usual way, the same agent starts with a database. Suppose you're writing the agent that hands out numbers in the walk-in queue at a city's passport office: one count for the whole office, never the same number twice, even after the machine restarts at noon. Before it hands out number 1, you pick a database, Postgres say, and set up what it takes: a table and its migration, a row lock so two arrivals in the same second get two numbers, a connection string kept secret, a pool in the agent's code, one database on your laptop and another in production, and a bill that starts before the first arrival. A database you picked does real things well, since any tool can query it and it keeps data for years, but the agent's code now holds a client for that one database.

Cernanto is a new programming language: you write an agent in plain English as `<id>.cern.md`, a compile turns it into TypeScript and tests it live, and a plane runs it on your laptop or on your servers. The plane owns the store, and the machine picks it: files and SQLite on a laptop, DynamoDB and S3 on servers. What the plane keeps of an agent takes no line of its source. An agent's code shouldn't know which database it runs on, and the basics tour's counter shows what that leaves of the passport office's queue:

```md
# Counter

Type: service

Hand out queue numbers from one count this agent keeps for everyone
who calls it. Each call gets the next number: 1, then 2,
then 3, and so on. Never hand out the same number twice, even when
calls arrive together.
```

```ts
/** The one count this service keeps for every caller. */
let issued = 0;

export async function next(): Promise<number> {
  issued += 1;
  const number = issued;
  return number;
}
```

That's all the code knows of storage: a variable. The source is [`counter.cern.md`](../../agents/examples/basics/counter.cern.md) without its license lines, and the code is `code/index.ts` in its package, [`counter.cern`](../../agents/examples/basics/.cern/counter.cern), without its import, two debug lines and a doc comment. The manifest lists `uses` and `npm` both as `{}`: the counter grants nothing, so there's no client to configure and no table to migrate. The count outlives a crash because the plane records every call the counter takes in its journal, and a new process gets the count back from it: in the basics walkthrough a call answers 3, the process is killed with `kill -9`, and the next call answers 4 ([counter, a service](../../agents/examples/basics/README.md#counter-a-service-is-the-install-working)). [The journal and snapshots](JOURNAL-AND-SNAPSHOTS.md) tells how. This guide is about where that journal lands, with everything else a plane keeps.

## Decided once, at the compile

The coding assistant wrote that code once, at the compile, and the package records the model it ran on, `claude-sonnet-5-5` at `medium` effort. Its workspace held declaration files for what the source grants, and this source grants nothing, so the model had no database to choose. A duplicate ticket is the failure that matters at the office, so the tests go after it. A second session that never saw the code wrote them from the source and the contract: one calls `next` three times in a row, the other five times at once and requires five different numbers that follow one another. The tester on the plane ran them, and they passed on 2026-11-11. A case that failed would have gone back to the side at fault for repair and another round ([When a test fails: the triage](INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)). Every call since runs the code that passed, the same `issued += 1` for the first arrival and the thousandth. The counter asks a model nothing when it runs; an agent that asks one a typed question at run time still gets a model's answer, kept to the branches its code allows ([Judgments](../write/JUDGMENTS.md#the-model-decided-once)).

So moving the plane moves no line of it. Code is written against the contracts of what its agent uses, and the counter uses nothing, so none of it knows a database: the same package deploys to a laptop or to servers, and each plane keeps its bytes in its own store.

## How the machine picks the store

**The place.** Every process of a plane is handed its place. On a laptop it's a `file:` url to the plane's folder, `~/.cernanto/dev`. On a server it's the url the installer writes into `/etc/cernanto/machine.json`, `dynamodb://<region>/<table>?bucket=<bucket>`, the same on every server of the plane, and a server without that file runs the files store on its own disk ([The machine file](../RUNNING-A-PLANE.md#the-machine-file)). On AWS the operator makes the table, the bucket and the servers' role once per plane, before the first server is installed ([Before you start](../RUNNING-A-PLANE.md#before-you-start)).

**The fit.** One rule in [`fit.ts`](../../runtime/lib/src/kernel/fit.ts) reads the place:

```ts
export function storeKindOfPlace(place: string | undefined): StoreKind {
  return place?.startsWith('dynamodb:') === true ? 'dynamodb' : 'files';
}
```

The seam file, [`seam.ts`](../../runtime/lib/src/kernel/seam.ts), names for each kind the implementor of the three interfaces the place decides: the plane's records, `cernanto/documents`; its objects, `cernanto/objects`; and the trace agent's reader, `cernanto/trace/reader`. The recorded listing below shows all six. Where a bind names no implementor, the plane binds any other interface by a setting, `<interface id>/default`, else by the implementor the calling code gives as its fallback, and these three by the place alone, because the configuration agent, `cernanto/config`, keeps its own settings in the store and a bind of the store never reaches it ([`core.ts`](../../runtime/lib/src/language/core.ts)). An installed release holds only the implementors that fit its machine, and one installed for the other place fails its first bind of the store in words that say to install it on this machine again.

**A store another release made.** A release checks a store when it opens it, before it reads or writes anything, and refuses one made by a release that keeps the store in another shape, in words that say how to start afresh. Back up the complete plane first. On a development machine, `cernanto dev reset` erases the existing data but the plane's settings and logins, and starts fresh (`--purge` erases those too). On servers, stop all hosts and configure a fresh store before starting them with the new release.

**The writes.** The runtime writes three things itself: each copy's journal, the plane's records (a string under a key, written compare-and-set) and the traces. The platform's agents reach the records and the objects through `cernanto/documents` and `cernanto/objects`. The packages agent grants both on its `Uses:` line, and its compiled code, `code/index.ts` in [`packages.cern`](../../cernanto/.cern/packages.cern), asks for them as `cernantoDocuments()` and `cernantoObjects()`: the parentheses are empty, and the plane fills in the implementor.

**Write receipts.** SQLite stores receipts in `document_writes` alongside `documents`. DynamoDB stores each receipt under its operation ID in the plane's table. Each one protects a write whose acknowledgement may have been lost. Keep receipts while any journal or saved process can recover the corresponding operation. Back up and restore journals, receipts and data together.

## What is kept where

|          | On one machine, in the plane's folder                                            | On AWS                                                                           |
| -------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Records  | rows of one table, `documents(key, value, revision, expires)`, in `plane.sqlite` | items of the plane's DynamoDB table, one partition per family                    |
| Journals | `journals/<agent>.<life>.sqlite`, one file per agent's life                      | items of the same table, one partition per copy's journal                        |
| Traces   | `traces/<agent>.<life>.sqlite`                                                   | items of the same table, all but the totals carrying the TTL attribute `expires` |
| Objects  | plain files under `objects/`                                                     | the plane's S3 bucket, under `objects/`                                          |

`<agent>` is the agent's whole id spelled for a file's name, `default%2fexamples%2fbasics%2fcounter` for the counter, and a long id is cut short and ended with a hash of the whole id (`boundedName` in [`naming.ts`](../../runtime/lib/src/language/naming.ts)). `<life>` is the span from the agent's deploy to its delete: a new version keeps it, an id deployed again after a delete is a new life, and nothing of one life is read under another. A journal file is the agent's own, each of its copies keeping a log in it, the rows of one table, `wal(log, seq, type, text)`, so an agent's appends wait for its own copies alone.

## Who owns each record

Each record holds one thing and has one owner. In the words of [`cernanto/documents.cern.md`](../../cernanto/documents.cern.md), "Every record has one owner, the agent that writes it, which keeps its records under a family named after itself (`auth/`, `config/`, `controller/`, `packages/`, `compile/progress/`) beside the plane's own families." A collection is a key prefix: one listing of `config/setting/staging/` answers every setting of the namespace `staging`, and on DynamoDB a family is one partition, so a listing is a range read inside it and never a scan ([`table.ts`](../../runtime/lib/src/kernel/store/dynamodb/table.ts)). The records you'll meet first:

- `controller/agents`, `controller/ports`, `controller/plane` and `controller/events`, the four records of the controller's state module, `cernanto/controller/state` ([`state.cern`](../../cernanto/controller/.cern/state.cern)): the agents record, which is kept in parts: `controller/agents` holds what belongs to the whole plane and one line for each deployed agent, and the line names the agent's own records, each written once and never changed, its part at `controller/agents/<agent's whole id>/<token>`, with its entry (its package by its digest) and its versions, and its contract's text at `controller/contracts/<agent's whole id>/<token>`, so that one agent is read without the others and a change of the plane is still the one write of `controller/agents`; the ports, a cursor that starts at 20000 and only rises; the plane's own record, its release among it; and the events, the last thousand.
- `config/setting/<namespace>/<key>`, one setting, kept by `cernanto/config`. A platform agent's key begins with its namespace already, so the trace retention, the setting `cernanto/trace/retention-minutes`, is the record `config/setting/cernanto/trace/retention-minutes` ([`config.cern`](../../cernanto/.cern/config.cern)).
- `auth/account/<agent's whole id>#<name>`, one account, kept by the auth agent, `cernanto/auth`, its values sealed with AES-256-GCM under a key the agent keeps in its own record, `auth/key` ([`auth.cern`](../../cernanto/.cern/auth.cern); [Accounts and sign-ins](../write/ACCOUNTS-AND-SIGN-INS.md)).
- `packages/<digest>`, a package's manifest, and `packages/index`, kept by the packages agent, `cernanto/packages`. The bytes are objects, slices of the package's tar at `packages/<digest>/c<number>/<n>`. The agent's `packageCommit` checks that every slice stands, writes the manifest last and then stamps the digest in `packages/index`, and in its source's words, "A package with no manifest does not exist, whatever slices linger."

Beside them stand the plane's own families, written by the runtime and by the agents that run the plane:

- `copies/<version>/<n>`, one per copy, its slot, which several write ([`copy-record.ts`](../../runtime/lib/src/kernel/copy-record.ts)): the controller writes which host runs it and whether it's closed, the host job its snapshot and its stop word, `cernanto-agent`'s launcher the process it started, and the copy's own runtime whether it serves and where its call server listens, when that changes and never on a clock ([`copy-entry.ts`](../../runtime/lib/src/kernel/copy-entry.ts)). A caller reads these records to find an open copy that serves.
- `hosts/<host>`, one heartbeat per host, written by the host job ([On AWS](#on-aws) gives its pace).
- `snapshots/<name>`, the host job's record of a copy's snapshot, the archive itself an object under `snapshots/`; a laptop takes no snapshot.
- `agents/<agent>`, `lives/<agent>` and `plane/format`, the runtime's own: whether an agent is served or was, the life it stands under, and the mark a release checks when it opens the store.

None of them expires. On DynamoDB the TTL acts on the attribute `expires`, which the traces' items carry and a record's item doesn't ([`records.ts`](../../runtime/lib/src/kernel/store/dynamodb/records.ts)), and on a laptop `expires` marks a removed record alone ([`database.ts`](../../runtime/lib/src/kernel/store/files/database.ts)). A setting stands until someone removes it, and a host's heartbeat until the controller removes it, once its lease ran out more than a day before ([`execution.cern.md`](../../cernanto/controller/execution.cern.md)).

## On AWS

A plane on AWS keeps all of it in one DynamoDB table and one private S3 bucket, and the cloud store's file, [`dynamodb/index.ts`](../../runtime/lib/src/kernel/store/dynamodb/index.ts), puts the point in one line: "Nothing above the seam knows which store it speaks." The table has a partition key `pk` and a sort key `sk`, both strings, the TTL on `expires` and on-demand billing, and no other schema. A text above 64 KiB rides the bucket, whose lifecycle takes the objects under `traces/` after eight days, the traces being kept seven days at most. The servers reach both through their instance role, and DynamoDB and S3 keep every write in three zones of the region by their own nature.

The design behind the table prices a million writes of a kilobyte at $0.625, a figure worked out on paper and not measured. A journal append costs more than one such write: it's one transaction over two items, the record and its journal's head ([`logs.ts`](../../runtime/lib/src/kernel/store/dynamodb/logs.ts)). So this guide gives no price for a call, and no time for a write, until a lab round measures them.

At rest, the host job's beat is all that reads or writes the store on a clock. Each host writes its heartbeat, `hosts/<host>`, a third of a lease after its last write, with a lease of 30 seconds, and the heartbeat says until when it holds, a moment every reader compares with its own clock. An idle copy writes nothing: it writes its entry only when one of its facts changes. A call that waits for a live copy is different: its caller reads the copies' records again after each pause, a tenth of a second at first, doubling up to two seconds ([`transport.ts`](../../runtime/lib/src/kernel/transport.ts)). And while some agent is loaded, or has a copy to spare, the controller looks at the copies' loads once a minute; a plane at rest gets no such look.

## Recorded: our laptop's plane

On 2026-12-05 we listed the plane's folder on our development laptop, `~/.cernanto/dev`:

```text
closures
compiles
dev.json
host-name
journals
logs
objects
objects.tmp
plane.sqlite
plane.sqlite-shm
plane.sqlite-wal
secrets
traces
versions
vibe
```

The store is `plane.sqlite`, with the `-wal` and `-shm` files SQLite keeps beside a database in write-ahead mode, and the folders `journals`, `traces` and `objects`, with `objects.tmp`, where the files implementor's code writes an object before it moves it into place ([`files.cern`](../../cernanto/objects/.cern/files.cern)). The rest is the plane's working space: `versions` holds the folders the copies run from, `logs` the host job's log and `secrets` the plane's secrets. `journals` held 174 files, each named by an agent's whole id and its life. Four of them:

```text
cernanto%2fassistant%2fclaude-code.bea8f5a5f2f6432c.sqlite
cernanto%2fassistant%2fcodex.3947f0de132b43de.sqlite
cernanto%2fauth%2fwaits.158941e589ab4c20.sqlite
cernanto%2fauth%2fwaits.158941e589ab4c20.sqlite-shm
```

On the same plane, `cernanto ls -n cernanto` listed the store's three interfaces and their six implementors among the platform's agents, shown here up to the CALLS IN column ([Watching the plane](../RUNTIME-AND-GUARANTEES.md#watching-the-plane) has the header):

```text
cernanto/documents              interface  contract  -    -      -         -        494K
cernanto/documents/dynamodb     module     linked    -    -      -         -        0
cernanto/documents/sqlite       module     linked    -    -      -         -        494K
cernanto/objects                interface  contract  -    -      -         -        3642
cernanto/objects/files          module     linked    -    -      -         -        3642
cernanto/objects/s3             module     linked    -    -      -         -        0
cernanto/trace/reader           interface  contract  -    -      -         -        32.3K
cernanto/trace/reader/dynamodb  module     linked    -    -      -         -        0
cernanto/trace/reader/sqlite    module     linked    -    -      -         -        32.3K
```

Every call of the three interfaces went to the laptop's implementors, 494K of them to `cernanto/documents/sqlite`, and the DynamoDB and S3 ones stand at 0. Both families are there because our plane runs the repository's own tree, which lands every package, and where several are linked the fit binds the one that fits. An installed release holds only the three that fit its machine.

## Where it stops

Nothing moves a plane's records from one shape to the other. A laptop's plane and a plane of servers are two planes: what travels between them is the packages, deployed again, and everything the first plane kept stays in the store that took it. The settings and logins your agents need are records of the plane they were set on, so you set them again on the servers. The passport office's queue would start at 1 there, at its first call on the new plane, and on the same plane whenever a new version of it starts, as a deploy of a changed source starts one: a new version starts with fresh memory, so "never the same number twice" holds within one version.

A count that must outlive a version needs a store you choose, and the platform's two interfaces aren't that store. `cernanto/documents` reads and writes the plane's records by key, settings and accounts among them, and `cernanto/objects` the plane's objects by name, and an agent that grants either reaches every one of them. Data that must outlive a version, or that you want to query and keep for years, lives in a store of your own, reached through an agent whose job is that reach, like the orders database in the author's guide, whose source grants `npm:pg` ([Reaching the outside world](../WRITING-AGENTS.md#reaching-the-outside-world)). There you pick a database again, for one agent, and the agents that call it name that agent.

## Try it

From the `agents/` folder of a clone, with `cernanto dev` running ([Quickstart](../../README.md#quickstart)), take a number, find the file the call was recorded in, and ask the plane which implementors answered:

```sh
cernanto deploy examples/basics/counter
cernanto call examples/basics/counter next
ls ~/.cernanto/dev/journals | grep 'basics%2fcounter'
cernanto ls -n cernanto
```

Working in `default`, the `ls` line finds `default%2fexamples%2fbasics%2fcounter.<life>.sqlite` (in PowerShell the folder is `$HOME\.cernanto\dev\journals`). Among the platform's agents, `cernanto ls -n cernanto` lists `cernanto/documents/sqlite`, `cernanto/objects/files` and `cernanto/trace/reader/sqlite`, the three a laptop's release installs, with the calls each took. To watch the count come back from that file, kill the counter's process between two calls, as [The journal and snapshots](JOURNAL-AND-SNAPSHOTS.md#try-it) shows in its Try it.

Without Cernanto, open an agent you run today and find every line that names its database: the client it imports, the connection string, the migrations, the queries. Those are the lines a move to another store rewrites.

## Where to go next

- [The shape](../RUNNING-A-PLANE.md#the-shape), [Before you start](../RUNNING-A-PLANE.md#before-you-start) and [The machine file](../RUNNING-A-PLANE.md#the-machine-file): the table, the bucket, the role and the place a server reads.
- [The journal and snapshots](JOURNAL-AND-SNAPSHOTS.md): what a copy's journal holds and how a replay reads it.
- [Running on several servers without changing the agent](../run/SEVERAL-SERVERS.md): the heartbeat and the placement over the store the servers share.
- [Accounts and sign-ins](../write/ACCOUNTS-AND-SIGN-INS.md): the accounts the auth agent keeps sealed.
- [How the agent lives](../WRITING-AGENTS.md#how-the-agent-lives): which kind keeps memory, and for how long.
- [The platform in its own language](PLATFORM-IN-ITS-OWN-LANGUAGE.md): the store's implementors are agents compiled from English, like yours.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
