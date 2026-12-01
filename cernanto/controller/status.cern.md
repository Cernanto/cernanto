# cernanto/controller/status

Type: module

Uses: cernanto/config, cernanto/trace, cernanto/controller/state, cernanto/controller/streams, cernanto/controller/execution, cernanto/controller/rollout

Answer the operator's views of the plane, reading it alone: `agents`,
`describe` and `history` show the agents' entries and the plane's versions, `ls`
every agent's workload (its status word, copies, resources, journal,
call totals and AI usage), `hosts` the machines and `status` the plane's
health. Every answer's shape is the wire the clients render byte for
byte, and every fault and remedy is one of the sentences at the end,
verbatim, its `<placeholders>` filled in.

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

## The views

`agents {}` answers `{agents, versions, conditions}`: each agent's
entry exactly as shipped; each version as `{agentId, version, port,
digest (its package's), status, composition?, createdAt}`; and the
plane's conditions. An agents record never
written answers empty lists and no conditions.

`describe {agentId}` answers `{agent, contract?}`: the entry as `agents`
gives it, and its `contract` text when it records one. Refuse an
unknown agent: `no agent "<agentId>"`.

`history {agent?}` answers `{entries}`: every version (the named
agent's alone when `agent` is given), newest first by `createdAt` then
by `version` descending, each `{at (its createdAt), agentId, version,
digest, packageVersion?, status}`, `packageVersion` the agent's entry's
`package.version` when that entry carries the package mark and the
version's digest is that entry's.

`ls {agent?}` is the workload view, `{agents, metrics, sampledAt,
usageSince, notices, callsComplete}`: one line per agent in the
agents record's order, every type included. Refuse a focus on an agent with no
entry: `no agent "<agent>"`. Each line is `{agentId, type (service when
absent), status, copies, ready ('<ready>/<total>'), restarts,
cpuMillicores?, memoryMi?, journalEntries?,
snapshotMi?, journalMi?, incomingTotal?,
outgoingTotal?, totalsSince?, inputTokens?, outputTokens?, costUsd?,
links?, implements?, contractHash?, functions?, traces?}`. `traces` is
what the agent's traces stand at, `on`, `debug` or `off`: the rollout
module's answer for the agent's entry and the release's agents, on every line but
an interface's, which carries none.

A RUNNABLE AGENT (neither a module nor an interface) has its
versions' copies read through the execution module: the inventory and
the metrics once, then the copies of every version, by the name
the inventory lists or the execution module's name for the agent and port.
`copies` is the copies read, `ready` those ready over all, `restarts`
summed. Sum cpu and memory over the copies when every copy of
every version was read and every one carries a measurement; each
is absent otherwise. THE STATUS WORD is the
first that holds: `Unknown` when the inventory is unavailable or any
version's copies could not be read; `Parked` when the desired
copies summed over its versions in the inventory are zero; `Ready`
when the ready copies reach the desired; `Degraded` when some are
ready; `Failed` when none is and an unready copy carries a
reason; `Starting` otherwise. A WORKER reads its active
version (its last one when none is active): `Waiting` with no
version; `Finished` when the version is marked finished;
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
`contractHash` other than its own (`contractHash`, the sha256 hex of its
`contract`). Its `copies`, `ready` and `restarts` are summed over its
implementors' lines, each other figure summed when every implementor
carries it and `totalsSince` the earliest; with no implementor every
optional figure is absent.

THE TOTALS are asked of the trace agent once, in one call for every
agent but the interfaces, parked agents included: the running totals of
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

## Tests

Every read fronts the live plane the tests run on, so the tests call
each read as it is and assert its shape against what this plane
holds: `ls` lists the controller as a ready line and this module among
the modules composed into one agent, every line that is no interface's
with its `traces`, one of the three words, and an interface's line with
none; `agents`, `describe` of the
controller and `history` answer entries and versions with the fields
named here; `hosts` and `status` answer their shapes; an agent nothing
knows answers the words named here.

When the calls are complete, the controller's line and this module's
line each carry their own calls in and calls out, whole numbers, each
read as the trace agent gave it for that line.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
