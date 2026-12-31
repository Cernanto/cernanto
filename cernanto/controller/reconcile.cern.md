# cernanto/controller/reconcile

Type: module

Uses: cernanto/config, cernanto/controller/rollout, cernanto/controller/autoscaler, cernanto/controller/admission, cernanto/controller/snapshots, cernanto/controller/state, cernanto/controller/streams, cernanto/controller/execution, cernanto/naming, cernanto/trace

Make the running plane match the agents record. `convergeOnce {}` runs
one pass: read the record and what the execution module runs; start the
versions the agents need and retire the ones they no longer need;
activate a version once its process is ready; add, open and close
the copies of each version by the autoscaler's rules; place every
copy on a host; write the plane's
status; and answer `{converged, nextDue?, parked, lost?}`: whether
nothing is left to do, when the next rule becomes due, which services
are asleep, and whether the pass was lost to another
holder of the pass lease. The rollout, autoscaler, admission and
placement modules decide; this module reads and acts, through the
state and streams modules and the execution module,
the one module that acts on the plane for the controller.

ONE PASS AT A TIME ACROSS THE PLANE. A pass begins by taking the pass
lease through the execution module, the holder named by this pass's own call
id; a lease held by another answers `{converged: false, lost: true,
parked: []}` at once, before any read or write; the pass releases the
lease at its revision when it ends, however it ends. Every write of
the agents record is a mutation through the state module whose decision is
applied afresh to the text the write lands on, and a pass writes the
record when something changed. The notes below go to the events record
through the state module, after the closing mutation, in the order
they were made.

## The pass

AT THE START, read `rollout-budget`, `park-services` and
`rebalance-spread` through the configuration agent and the
agents record (the state module's record `agents`) through the state module, at
the same time. The budget is `rollout-budget` when it is a number, 8
otherwise; services park when `park-services` is true; the spread is
`rebalance-spread` when it is a number, 0.25 otherwise. A MODULE
STARTED BY ITSELF PARKS WHATEVER THAT SETTING SAYS: wherever the
autoscaler is told whether services park, for an entry whose `form` is
`standalone` it is told they do. Wherever the autoscaler is asked
what an agent is, it is handed the agent's entry with the settings'
copy limit and their `minimums`. Wherever it is asked whether an
agent keeps one copy, it is handed, last, whether the bring-up wrote
the agent's newest active version: true when that version stands on a
port below 20000, where the host jobs' bring-up writes its orders and
this module allocates none, and false for an agent with no active
version. Read the
execution module's settings and its listing of versions at the same time,
once per pass; the settings' opaque `configuration` rides back
on every ensure, status, change and removal of the pass. An agents record never
written is read as empty, and the pass runs over it and answers.

THE PAIRS FIRST. Each distinct `owner` of a test or tester entry
is the compile's runtime call id `<service>:c-<uuid>`. It contains
one colon and no version. Ask `cernanto/trace`'s `over` once per
owner with that exact id. Only a confirmed end of the call, including cancellation,
retires its pair. In one mutation, remove only test and tester entries
that still carry that owner and mark their
non-draining versions draining, noting `pair-removed` with the
owner as the subject and `the compile <owner> is over; its
verification pair left`. A running or unknown call, a failed read
or a malformed owner keeps the pair. An entry that carries `form` and no `owner` is
no pair, a module started by itself, and stays.

THE PLANNING. Ask the rollout module for the plan over the agents record, the
listing (absent when the execution module refused it or could not answer), the
settings, the budget and the moment. When the plan adopts or needs
anything, or a non-draining version belongs to no entry that runs it
(its agent has no entry; or its agent's entry is of the type
`interface` or `module`, which runs no process, as when an agent is
deployed again under such a type; or BOTH the entry and the version
carry a `life` and the two lives are different, a pair of which either
one carries no `life` being no such version), or the record
is deleting: allocate one fresh port per need from the ports record,
in one mutation that raises its cursor by the count (a cursor absent
or not a number starts at 20000; the ports are the numbers before the
new cursor), then mutate the agents record with the rollout module's record
after planning, applied to the text as it stands with those ports.
Note `version-adopted` for each adopted version (the agent id
and `adopted the listed version of <agentId> on port <port>`) and
`version-planned` for each version planned for a `composition`
need (`version <version> of <agentId> planned on port <port> for a
changed composition: <the changed module ids joined ", ">`) and for
each planned for a `traces` need (`version <version> of <agentId>
planned on port <port> for its traces set anew`).

THE ENSURES, side by side. Hand every non-draining version of a
runnable entry in a record that is not deleting to the execution module, with the
launch facts the rollout module composes, the `form` among them as the
entry carries it, `test`, `tester` or `standalone` (a launch that lost
its form would start the package as itself). A PENDING VERSION GETS ITS FIRST COPIES HERE, once its ensure
answered its name and its status reads an empty list, through the
execution module's `change`. ONLY A TASK STARTS WITH NO COPY: a version
of an agent the autoscaler calls `scaled` gets as many copies as its
agent's newest active version has open, at least its agent's minimum
by the autoscaler's word and at most the maximum, and where that
count is none it gets no copy at all, since nobody uses its agent, and
the first call of the agent starts its first copy by THE SCALING
below. An OpenAPI task follows the same rule as a plain task. The
router tells the controller about the first HTTP request.

For an ordinary task, each version has its own CPU allowance.
Give the pending version the full initial count above. Keep the
active version serving until the normal handoff. Remove the special
early close to make space on a full plane. Never close a copy of the
older version just to admit a newer version. Keep the existing pause
of normal scaling while a newer version wants copies. A zero copy
limit from an unavailable host list defers first placement and scaling
of ordinary tasks without closing a serving copy. Keep the fixed-port
handoff and every-host rules separate.

A VERIFICATION PAIR IS LANDED TO BE RUN AT ONCE: for an entry
whose `form` is `test` or `tester` that count is at least one,
whatever its type, so the compile that landed the pair finds its
copies up when it waits for the pair. EVERY OTHER VERSION GETS ONE: one of an agent that keeps one
copy by the autoscaler's word, a job among them, and one of an agent
the autoscaler calls `parks` or `fixed`, a service and a worker among
them. A version marked to run on
every host gets none, its copies being its hosts' own. AN AGENT THAT
ROLLS BY REPLACEMENT (a service, a worker, and an agent whose newest
active version's status reads `listening`) HAS ITS OLD COPIES CLOSED
FIRST: while another version of the same agent exists, each such
version that is not draining is told to drain, and the pending
version gets its one copy only once no copy on the list of any other
version of the agent still serves without knowing its gate (its
`state` `serving` and its `knows` false). So the old copy has stopped
listening on its fixed port, a worker's run has ended and a service's
waits are being answered before the new copy starts, and the agent
stays deployed under its life, an order of it standing, for as long
as it is being replaced. A change refused or unavailable puts its words in the
condition, and it is asked again at the next pass. When the
rollout module answers that the execution module names no release, leave the
version as it is and put `the execution module names no release for the
versions it would start` in the condition. An ensure answering a
name is the version's realization; a refused or unavailable one
leaves the version pending and puts its words in the condition. An
ensure of a pending version that answered a name is a change.

Read a version's status from the execution module once per pass, by the name
its ensure answered or the execution module's name for its agent and port.
Give all version status and copy checks the same configuration object
from this pass's settings so the execution module can read the hosts
and slots once for the pass. Reuse each status in every step below.
For the fresh status check after each removal, pass a new shallow copy
of the configuration when present. This reads the plane after the
removal with the same settings.

THE ACTIVATION. For every pending version of a runnable entry that
was ensured this pass, the rollout module says from its status whether
it is gated and whether a worker is finished. A VERSION THAT STARTS
WITH NO COPY IS GATED WITHOUT ONE: a pending version of a `scaled`
agent whose ensure answered its name, whose status reads an empty
list and whose count of first copies above is none is gated in that
pass, whatever the rollout module says of a status that holds no
copy. A gated version is
active for the rest of the pass, its older non-draining versions of
the same agent draining; every draining version is told to drain
through the execution module at each pass until the execution module answers it (a
refusal or an unavailability is noted and the telling is made
again at the next pass); note `version-active` (`version <version>
of <agentId> on port <port> is active`). A pending version older
than two minutes at the pass's start is noted `gate-waiting` at most
once per version for the life of the process: `version <version> of
<agentId> on port <port> has been pending for more than two minutes`,
followed by `: <reason>` and ` (<message>)` from the first of its
copies, read from the execution module, that carries a reason, the message
when it gives one.

THE LISTED VERSIONS NO ENTRY NAMES, which the rollout module picks
out: once the version it names is active and its status reports a
ready copy, ask the execution module to remove the listed one by its listed
name. A removal that answers removed is a change.

THE PROGRAM RECORDS. Every active version of a runnable entry without
`started` gets the flag: a service's, noting `program-started` (`the
program of <agentId> started in version <version> on port <port>`); a
worker's with its run handle from the streams module (the agent id,
the port and the entry's run, zero when absent) as `runHandle`,
noting `worker-started` (`the worker <agentId> started run <run> in
version <version> on port <port> as <handle>`).

THE SCALING. First, mark finished for life every active worker
version marked finished or whose status carries an `exitCode`, and
failed as well when that `exitCode` is not 0, and close every open
copy of its list, with why `version`, when its status reads it exists
with an open copy. Then read the status of every newest active version of an
agent the autoscaler calls `scaled` or `parks`, once per pass (a status refused or unavailable reads as
not listening), noting `listener-kept` (`the version <version> of
<agentId> listens on a fixed port and keeps one copy`) the first time
one reads `listening`. Then, for every agent that keeps one copy by
the autoscaler's word (given its entry, the
every-host agents, whether that status reads `listening` and whether
the bring-up wrote that version), add one
copy to its newest active version when it is not finished and its
status reads it exists with a list on which no copy is open; and,
when such an agent is a task or a job whose status does not read
`listening`, ITS ONE COPY LEAVES A HOST THAT DRAINS AS A SCALED
AGENT'S DOES: ask the autoscaler for the change over its list as for
a scaled agent whose minimum and maximum are one and whose ceiling is
two, no call counted as waiting, and make the change it answers, so a
copy is added elsewhere and the one on the leaving host is closed
once the new one serves (a service's and a listener's one copy moves
by the placement's own rule). An
agent that runs on every
host by the autoscaler's word keeps the copies its hosts give it,
one per host. Then THE PRESSED HOST: ask the autoscaler for the copy
that leaves a pressed host, given the hosts the execution module
lists, each by its name with its pressure, the newest active versions
of the agents the autoscaler calls `scaled` that keep no one copy and
run on no every host, each by its port with the list its status
answers, and the spread. Treat its answer as a proposed move.
Only mark that copy `away` and schedule a step for the proposed move
when another ready host has CPU space for this task. A host has space
when fewer open copies of this version are starting or serving there
than its reported whole processors (`cpuMillicores`
divided by 1000 and rounded down). Count the version's current list.
Otherwise skip that optional move and let ordinary CPU scaling proceed.
A pressure move must never wait on a second copy that cannot fit.
This check leaves real host drains and failure recovery alone.
Hosts that cannot be listed leave the step out. Then, for the newest active version of each
agent the autoscaler calls `scaled` or `parks` that keeps no one copy and runs
on no every host, read the demand of its agent through the streams
module by the agent's id, as the controller notes its needs, once per
agent: a call waits for the agent when the demand's `pending` is above
zero; a demand that cannot be read ends the step for that agent. Ask
the autoscaler for the change, over the list its status answers,
whether a call waits, what the agent is, its minimum, its maximum
and its ceiling, the idle time (the settings' idle minutes in
milliseconds), that it is the newest active version and, for a
`scaled` agent, THE LOAD'S TERMS: the target and the low mark of the
settings' `load`, the time to add and the time to close, each its
steps times the step, and `stillMs`, the moment less the status's
`changedAt`. When the
change adds, opens, closes or replaces anything, ask the execution module's
`change` with the list as that status answered it as `seen`. A
change that answers `changed: false` changed nothing: the list moved
meanwhile, and the pass is due again five seconds on to decide on
what it then reads. A version that `parks` and whose list holds its
one copy closed for `park` is asleep. A status refused,
unavailable or reading no realization leaves the version as it is.
A refused or unavailable change puts its words in the condition and
leaves the list as read.

THE SWEEP, once per pass: read the snapshot records through the streams
module and the snapshots the slot records name through the execution module, hand
both with the moment to the snapshots module and remove what it answers
through the streams module; a read that fails puts its words in the
condition as an unavailability and the sweep runs again at a later
pass, and a removal that fails leaves the rest for the next pass.

THE RETIREMENT. For every draining version, the rollout module says
whether it is ready to go, given its status, read when the version is
replaced; a version whose status counts a copy standing in a snapshot
(`snapshotted` above zero: a slot record naming a snapshot whose copy did not
leave cleanly) waits for that copy whatever the rollout says. Remove the
objects of a version ready to go through the execution module; when its status
read afresh after the removal reports it absent, purge what it
left through the streams module and remove its entry, noting `version-retired` (`version <version> of <agentId> on
port <port> retired`). A purge that fails keeps the entry for a later pass. A removal that
answers removed is a change.

THE LIVES TO END, after the retirement, remove what deleted agents
kept, their traces and their journals: for each entry of the record's
`ending` list, once the last version entry carrying its life has left
the record, ask the execution module to end it (the execution module's `endLife`
with the entry's agent id and life): an answer `done` drops the entry
from the list in the closing mutation, noting `life-ended` (`the life
<life> of <agentId> ended: its traces and its journal are removed`);
an answer that more remains leaves the entry, and the pass is due
again five seconds after it; a refusal or an unavailability leaves
the entry for a later pass and puts its words in the condition,
prefixed `end the life of <agentId>`. An ended life is a change.

THE PLACEMENT, once per pass, after the retirement, on an agents record never
written as on any other: ask the execution module to place; the orders
ensured, changed and retired above get their slot records in the same
pass; a refusal or an unavailability
puts its words in the condition, prefixed `place`, and so do the words
the answer's `refused` carries (a host job's snapshot or restore
refused), prefixed `host job`. A placement that left a slot
unplaced is due again in one lease, and so is one whose answer carries
`refused`.

THE CLOSING MUTATION, when the agents record existed and the pass activated,
started, finished, retired or ended anything, or the status
changed. Decide it on the text the write lands on: turn each gated
version active and its older non-draining versions draining, set
the started flags and handles, set the finished and failed marks, remove the
retired versions, drop the ended lives from `ending`, and rewrite
the status when it differs: `agentCount` the
agents, `activeAgents` the agents with an active version, and four
conditions: the three the admission module answers for the entries, then
`HostsLive`: `False` with the reason `ExecutionUnavailable` and the
unavailable words joined `; ` when any execution module read was unavailable;
else `False` with `ExecutionRefused` and the refused words joined `; `
(the missing release among them) when any was refused; else `True`
with `Hosts` and `<n> hosts run the processes`, `<n>` the hosts the
execution module lists as ready (`0` when they cannot be read). Every word an execution module answer put in
a condition is prefixed by what was asked and a colon: `listing`,
`status of <name>`, `ensure <agentId> on port <port>`, `remove
<name>`, `change <name>`.

## The answer

`converged` is true when the pass changed nothing (no pair removed, no
adoption, planning or orphan drained, no ensure of a pending
version, listed removal, change or retirement landed,
and no closing write), no execution module read was unavailable and every
version of the plane is active. `nextDue` is the earliest of the moments the rollout
module (the pending versions' two minutes)
answers, the moments the autoscaler answers for the last copy's rest
(for each version whose change was asked, over the list as the pass
left it, one second added: the host job tells that a copy has rested
once, and the heartbeat the pass reads may be a beat behind that
word), ONE STEP after the pass (the step of the settings' `load`)
while the autoscaler answers, for any version whose change was asked,
over the list as the pass left it, that it is looked at again a step
on, or while it answered a copy that leaves a pressed host (so the
plane has one pass a step while some agent is loaded or has a copy to
spare, and none at rest), the moment the placement answered as its `nextDue` (a record
on a gone host awaiting its move), one lease after the pass when the
placement left a slot unplaced or its answer carried `refused`, five
seconds after the pass when a change answered `changed: false`, or a
pending version of an agent that rolls by replacement still waits for
its agent's old copies to know their gate, or a
retirement landed, or a removal answered while its version's status read after
it still reads it standing (its copies are leaving their hosts, and
the retirement lands at a later pass) or a life's end answered that
more remains, and thirty seconds after the
pass when
an execution module read was unavailable; a moment already passed is thirty
seconds after the pass, a lease; absent when there is none. `parked`
lists, sorted, the service names
of the versions that are asleep. `lost` is true for a pass that
found the lease another's, and such an answer carries no `nextDue`
and an empty `parked`: the holder's pass answers for the plane.

## Tests

`convergeOnce` operates the live plane the tests run on; the tests
prove the module exports the pass, and the plane's own tier proves the
pass.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
