# cernanto/controller/status

Type: module

Uses: cernanto/config, cernanto/trace, cernanto/controller/state, cernanto/controller/streams, cernanto/controller/execution, cernanto/controller/rollout, cernanto/naming

Answer the operator's views of the plane, reading it alone: `agents`,
`describe` and `history` show the agents' entries and the plane's versions, `ls`
every agent's workload (its status word, copies, resources, journal,
call totals and AI usage) and `hosts` the machines. Every answer's
shape is the wire the clients render byte for byte, and every fault
and remedy is one of the sentences at the end, verbatim, its
`<placeholders>` filled in.

## The sources

Read the agents record (the state module's record `agents`) through the state
module; the versions' copies, the hosts, the metrics and the
release's agents through
the execution module; the views and the holdings through
the streams module; and the running totals, the calls and the AI
usage, through cernanto/trace, the plane's reader of traces. Read each
source once per answer. A source that is
unavailable leaves every figure resting on it absent, with a notice in
that source's words.

For `agents`, `describe` and `history` with a specific agent,
use the state module's focused read with its whole id instead of
reading the full agents record. Resolve the id through the same
namespace rules. Preserve the existing refusals, public shapes,
empty results and conditions. A listing still uses its original read.

`ls` OF ONE NAMESPACE READS THAT NAMESPACE ALONE: asked with no `agent`
and not for every namespace, for a namespace other than `cernanto`,
`ls` works over the state module's read of one namespace, the agents
of that namespace with their versions, each entry carrying
`contractHash` in place of its `contract` text, and that one read
answers the plane's `namespaces` too, which the refusal of a namespace
the plane has not is judged by: nothing else of the agents record is
read. That is all such a namespace's lines reach: no id of it names an agent of another
namespace but the platform's, whose agents its lines do not count.
Asked for `cernanto`, for every namespace or with an `agent`, `ls`
reads the whole agents record as before.

## The views

`agents {agent?, namespace?, allNamespaces?}` answers `{agents,
versions, conditions}`: each agent's
entry exactly as shipped; each version as `{agentId, version, port,
digest (its package's), status, composition?, createdAt}`; and the
plane's conditions. With `agent`, the entry of that agent alone and
its versions, none of either for an agent with no entry. An agents
record never
written answers empty lists and no conditions.

`describe {agentId, namespace?}` answers `{agent, contract?}`: the entry
as `agents` gives it for that agent, and its `contract` text when it
records one. Refuse an unknown agent: `no agent "<agentId>"`.

`history {agent?, namespace?, allNamespaces?}` answers `{entries}`:
every version (the named
agent's alone when `agent` is given), newest first by `createdAt` then
by `version` descending, each `{at (its createdAt), agentId, version,
digest, packageVersion?, status}`, `packageVersion` the agent's entry's
`package.version` when that entry carries the package mark and the
version's digest is that entry's.

`ls {agent?, namespace?, allNamespaces?}` is the workload view,
`{agents, metrics, sampledAt,
usageSince, notices, callsComplete}`: one line per agent in the
agents record's order, every type included. Refuse a focus on an agent with no
entry: `no agent "<agent>"`. Each line is `{agentId, type (service when
absent), status, copies, ready ('<ready>/<total>'), restarts,
cpuMillicores?, memoryMi?, journalEntries?,
snapshotMi?, journalMi?, incomingTotal?,
outgoingTotal?, totalsSince?, inputTokens?, outputTokens?, costUsd?,
links?, implements?, contractHash?, functions?, traces?, ports?,
implementors?}`. `traces` is
what the agent's traces stand at, `on`, `debug` or `off`: the rollout
module's answer for the agent's entry and the release's agents, on every line but
an interface's, which carries none. `ports` is THE PORTS OF THE LINE'S
COPIES, where the calls the line's agent holds now are held: the
`port` of every version of the agents record that is the agent's own,
and for a module the `port` of every version whose `composition` names
it, each once, ascending, an empty list with none; an interface's line
carries none. `implementors`, on an interface's line alone, is the
agents whose entry names the interface under `implements`, a module or
an agent that runs alike, each by its two values, `{namespace,
agentId}`, in the agents record's order, an empty list with none.

A RUNNABLE AGENT (neither a module nor an interface) has its
versions' copies read through the execution module: the inventory and
the metrics once, then the copies of every version, by the name
the inventory lists or the execution module's name for the agent and port.
Give every one of those copies reads the same configuration object
from one reading of the execution settings for the answer, so the
execution module reads the hosts and the slots once per answer; when
the settings cannot be read, read the copies without it.
`copies` is the copies read, `ready` those ready over all, `restarts`
summed. Sum cpu and memory over the copies when every copy of
every version was read and every one carries a measurement; each
is absent otherwise. THE STATUS WORD is the
first that holds: `Unknown` when the inventory is unavailable or any
version's copies could not be read; `Closing` when the desired
copies summed over its versions in the inventory are zero and a copy
read is `running` (a closed copy that finishes what it holds before
it leaves); `Parked` when the desired
copies summed over its versions in the inventory are zero; `Ready`
when the ready copies reach the desired; `Degraded` when some are
ready; `Failed` when none is and an unready copy carries a
reason; `Starting` otherwise. A WORKER reads its active
version (its last one when none is active): `Waiting` with no
version; `Failed` when the version is marked finished and failed;
`Finished` when it is marked finished;
`Waiting` when it carries no `runHandle`; else by the end of its run,
asked of the streams module by the handle's three parts (its service,
its version and its call id): `Running` while it has not ended,
`Finished` when it ended well, `Failed` when it ended in failure,
`Unknown` when the handle does not split into three or the end cannot
be read. `journalEntries` is the storage view's figure for the agent's
service (zero when it holds no
journal). `snapshotMi` is the holdings' snapshot bytes of the agent over
1048576, present when the plane holds a snapshot of it, and `journalMi`
the holdings' journal bytes of the service over 1048576, zero when it
holds none, both exact quotients, both absent when the holdings could
not be read.

A MODULE'S LINE reads `In <n> agent<s>` (`s` unless `n` is one), the
count of the agents composing it (the agents any of whose versions'
`composition` names it, and the agents whose `links` name it), or `Not
used`. Its `links` are its module ids, its `implements` its `{id,
contractHash}` stamps, and its totals and usage the trace agent's
figures for its own id; its copies, resources and
journal stay absent. A call into a module is counted once on each
side, as a call between two agents is: a call in on the module's line,
and a call out on the line of the agent whose code made it, the agent that links it or
another module of that agent. A call the module's own code makes is a
call out on the module's line. Every line carries its own totals alone.
AN INTERFACE'S LINE reads `<n> implementor<s>` or `No
implementor`, with `, <m> stale` appended when `<m>` of them stamp a
`contractHash` other than its own (the interface's entry's
`contractHash` where the read carries one, else the sha256 hex of its
`contract`). Its `copies`, `ready` and `restarts` are summed over its
implementors' lines, each other figure summed when every implementor
carries it and `totalsSince` the earliest; with no implementor every
optional figure is absent.

THE TOTALS are asked of the trace agent once, in one call for every
agent whose line is worked out but the interfaces, parked agents included: the running totals of
each agent from its first call, kept as long as the agent. They supply each
line's `incomingTotal` (its calls in), `outgoingTotal` (its calls out),
`totalsSince` (the moment its totals count from, ISO, absent when it
has none), `inputTokens` and `outputTokens` (both absent while both
are zero) and `costUsd` (absent while it is zero). The
answer's `sampledAt` is the moment of the answer and `usageSince` the
earliest `totalsSince` of the lines, the moment itself when none has
one. `callsComplete` is true when the trace agent answered.
`metrics` is true when the metrics were read. THE NOTICES, in order:
the inventory's words or `the inventory is unavailable`; the metrics'
words or `the metrics are unavailable`; `<agentId>:<port>: <words>`
per version whose copies could not be read; `the storage view
is unavailable`; `the plane's holdings are unavailable`; `the trace
agent's totals are unavailable: <why>`.

FOCUSED on an agent, the answer carries the focused line first, and
that line carries `functions` whatever its type, one `{name}` per
function of the agent's entry. For a module the lines of the agents composing it
follow; for an interface the implementors' lines follow; any other
agent's line stands alone.

`hosts {}` answers `{hosts}`, the plane's hosts as the execution
module lists them, one per heartbeat, each `{name, ready,
cpuMillicores, memoryMi, release, pressure?}` as it lists it, ordered
by `name`. When the execution module answers no list, the view fails
in its words.

## A namespace's reader

`agents`, `describe`, `history` and `ls` take an agent by its two
values and answer every agent by the two, whoever asks: a person, or
one of the plane's own agents.

THE TWO FORMS OF AN ID. The agents record names every agent by its
WHOLE ID. A whole id is this module's own to make and to read, where
it looks an agent up among the plane's records, and no view takes one
or answers one.

AN `agent` THAT IS THE EMPTY TEXT IS NO AGENT, however a view is
asked: the view answers as it does with none.

A VIEW ACTS IN A NAMESPACE ONLY WHILE THE PLANE HAS IT. A view asked
with a `namespace` that is no namespace's name is refused first, before
any other refusal. THE PLANE'S
NAMESPACES are `default` and `cernanto`, which stand on every plane,
and the names the agents record lists under `namespaces`. A view asked
with a `namespace` that is none of them is refused before anything is
answered, a read as a write: `no namespace "<namespace>" on this
plane: cernanto namespace create <namespace>`. ASKED FOR EVERY
NAMESPACE AT ONCE WITH NO `agent`, A VIEW READS NO `namespace` AND HOLDS
IT TO NOTHING: whatever text stands there, a name the plane does not
list and a text that is no name among them, the view answers the items
of every namespace, `agents` and `history` as `ls`. EVERY NAMESPACE AT ONCE
NAMES NO ONE AGENT: `allNamespaces` true beside an `agent` that is not
empty is refused: `every namespace at once names no agent: ask for
"<agent>" with its namespace`.

THE NAMESPACE is `namespace`, and `default` when it is absent, and a
view speaks as a person of that namespace writes. An `agent` handed in,
`describe`'s `agentId` among them, is an id as that namespace writes it
and is made whole in it before anything is looked up, and a sentence
that names the agent asked for names it as it was handed in. With no
`agent`, the answer holds the items of that namespace alone, an item
being an entry, a version, a line or a history entry, and its
namespace its agent's. With an `agent`, it holds what the view answers
for that agent, whatever namespace each item is of. ASKED WITH
`allNamespaces` true and no `agent`, a view answers the items of every
namespace, and `namespace` is not read.

EVERY ITEM SO ANSWERED NAMES ITS AGENT BY TWO FIELDS, its `namespace`
and its id written for that namespace, and every other agent's id the
item carries is written for the item's own namespace too:

- an entry: `namespace` added; its `agentId`, each id of its `uses`
  and of its `links`, each key of its `usesContracts`, of its
  `composition` and of its `lives`, each `id` of its `implements` that
  does not begin `openapi:`, its `testOf` and its `target`. The entry
  keeps the `life` it stands under.
- a version: `namespace` added; its `agentId` and each key of its
  `composition`.
- a line of `ls`: `namespace` added; its `agentId`, each id of its
  `links` and each `id` of its `implements`; each of its `implementors`
  carries its own agent's `namespace` and that agent's id written for
  it.
- a history entry: `namespace` added; its `agentId`.

A view is worked out over the whole agents record, as the sections
above say, and what is answered is cut and written last, so a line's
figures are the same whoever reads it. `ls` works out the lines it
answers and, for an interface among them, its implementors' lines, of
whatever namespace, and reads the copies and the totals for those
lines alone; every count and list it takes over the agents record, a
module's composing agents, an interface's implementors and a line's
`ports` among them, stays over all it read, the whole record or the one
namespace. `agents` answers the plane's `conditions`
as they are. A NOTICE OF `ls` THAT NAMES AN AGENT, the one of a
version whose copies could not be read, FOLLOWS THAT AGENT'S LINE: it
is in the answer where the line is, and it names the agent as the
listing does, by its id written for its namespace when one namespace
is listed and by its whole id when every namespace is listed at once,
so two agents of one id are told apart; a notice that names no agent
is answered as it is.

## Tests

Every read fronts the live plane the tests run on, so the tests call
each read as it is and assert its shape against what this plane
holds: `ls` lists the controller as a ready line and this module among
the modules composed into one agent, every line that is no interface's
with its `traces`, one of the three words, and an interface's line with
none; `agents`, `describe` of the
controller and `history` answer entries and versions with the fields
named here; `hosts` answers at least one host, each with the fields
named here; an agent nothing knows answers the words named here.

Check every live answer on its own. A deploy between reads can change
the agents, their versions and the history. Never compare ids, counts,
digests, versions or statuses between separate live reads, even of
the same view. Check the fields of every history entry, newest first
with the version as tie breaker, and that a history for one agent
contains only that agent's versions. Exact equivalence of queries is
checked separately on a fixed record.

A NAMESPACE'S READER: `ls` and `agents` asked with the `namespace`
`cernanto` answer the controller's line and entry, each with the
`namespace` `cernanto` and the id `cernanto/controller`, and no item
of another namespace; asked with `allNamespaces`, every line and entry
carries its `namespace`; `agents` asked with the `agent`
`cernanto/controller` and the `namespace` `default` answers that one
entry, under the `namespace` `cernanto`; each view asked with a
`namespace` the plane does not have, a name of the right form made for
the test, is refused in the exact words, and `ls` asked for every
namespace at once beside the `agent` `cernanto/controller` is refused
in its words; each view asked for every namespace at once with no `agent`,
both beside a `namespace` the plane does not have and with none
beside it, succeeds and carries the namespace of each item, including
the controller's; each view asked with a `namespace` of two segments, a name
of the right form, a slash and another, is refused as no namespace's
name; and asked with an `agent`
nothing knows, no entry and no version; `history` asked with the
`namespace` `cernanto` answers entries that each carry it; each view
asked with no namespace and each asked with the `namespace` `default`
carries `default` on every item; and `ls` asked with the `namespace`
`default` and no `agent`, which reads that namespace alone, answers
exactly the lines that `ls` asked for every namespace answers under
the `namespace` `default`: the same ids in the same order, each with
the same `type` and the same `status`. Check an empty `agent` as well,
on its own, with the fields and scope of an unfiltered listing. And
`describe` of `cernanto/controller` answers its entry under the
`namespace` `cernanto`, asked with no namespace and with `default`
alike.

When the calls are complete, the controller's line and this module's
line each carry their own calls in and calls out, whole numbers, each
read as the trace agent gave it for that line.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
