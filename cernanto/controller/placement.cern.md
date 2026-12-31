# cernanto/controller/placement

Type: module

Decide where every copy of every version runs. Given the
versions the controller wants, each with the copies its list names
and its kind, the hosts as their heartbeats describe them, the slot
records as they stand, the snapshots the plane holds and the moment,
answer what the execution module is to write: the slots to create and
the host of each, the slots to move and why, the slots to drain
first, the slots to wake, the slots to remove, and for every slot
nobody can take, why not. Everything is
handed in as arguments and every answer is data, the same for the same
input; the execution module writes the records this module answers.

## The inputs

A WANTED VERSION is `{name, agentId, port, type (service, task,
job or worker), slots ([{copy, closed?}], THE LIST of its copies as
its order holds it: each copy's number and, for a closed one, why it
is closed; the numbers are the order's own, never given twice, and
the list may hold any of them), everyHost? (true for an agent the
release names to run one copy on every host, whose slots are its
hosts' own and whose `slots` are read by nobody), draining? (true
for a version the controller told to drain, a newer one of its agent
serving), listens? (a copy
of it accepted connections on a fixed port), release, createdAt}`.

A HOST is a live heartbeat's facts: `{host, draining, release, releases (the releases installed on it,
its own among them), hostSystem ({machineImage, kernel, criu, arch, release}),
pressure (its live memory over its total memory, zero to one), cpus,
copies (the copies it holds now, its heartbeat's live copies
counted), starting (the copies starting on it now), failed ([{port, copy,
starts, at}], the starts that failed on it within the last ten
minutes), running? ([{port, copy}], the copies listed in this heartbeat)}`. The live hosts alone are handed in; a host the execution
module hands in as gone is GONE, and for each slot record whose host
is gone it hands in the moment a pass first found it gone,
`hostGoneAt`.

A SLOT RECORD is `{port, copy, host, epoch, since, draining?, parked?,
hostGoneAt?, stopped?}`, one per copy a host job is to run (`parked`
true once the copy put itself to sleep, its entry's `state` `parked`,
`stopped` true once the copy left on its word, its entry's `state`
`stopped`; the record of a copy that left for good is removed by the
execution module before this module is asked, and is never handed
in), and A
SNAPSHOT is `{port, copy, hostSystem, epoch?}`, the facts of a copy's snapshot
as its slot record names it, when it names one (`epoch` the one it was
taken under, the execution module's to read; the placement reads
`hostSystem` alone): a copy with a snapshot goes only to a host where
the snapshot can be restored.

A RECORD THAT NAMES A SNAPSHOT whose copy has not left cleanly (`stopped`
not true) is the copy's one road back, and is removed only with its
version's retirement: on a gone host it MOVES as a listed record of
its kind does (a task's at once, a service's or a listener's once
`hostGoneAt` is a lease behind), and on a draining host once its copy
is gone from the heartbeat; a record the version's list does not name
whose host lives is DRAINED (the answer `drain` for a record not yet
marked `draining`, `keep` while marked) and removed once its copy left
cleanly, the move off a gone or draining host coming first. A record
naming a snapshot whose copy left cleanly, and a record naming none,
follow the rules below as they stand.

The lease is handed in as `leaseMs`.

## The slots wanted

THE HOST JOB'S VERSION, the one whose agent id is `cernanto/host`,
is answered untouched whatever the hosts and the records say, a record
of it on a gone host standing until that host returns. Every other
version follows the rules below. A LISTED VERSION WANTS THE SLOTS
ITS LIST NAMES, open and closed alike: a copy that is closed runs on
until it leaves by itself, so its slot is wanted like any other. A
listed slot with no record is created. A SLOT RECORD THE LIST DOES
NOT NAME IS REMOVED: the execution module takes a copy off the list
only once it has left for good or never served, so nothing that is
still at work is removed here. A version marked `everyHost` has
one slot on each host, each slot PINNED to its host: A SLOT WHOSE
HOST IS HANDED IN KEEPS IT, ON A HOST THAT DRAINS TOO (the answer
`keep`), since such a copy is its host's own and ends with its
host's stop; a host that is not draining and has no
slot of the version gets the lowest number no slot of the version
holds, unless the version is `draining`, which gets no new slot; and
A SLOT WHOSE HOST IS GONE MOVES TO A LIVE HOST, CLOSED
(the answer `move` with `closed: true`), beside that host's own
copy, to finish what its log holds and leave, since nobody else
reads its log. A PARKED RECORD (`parked` true) is a copy asleep: it
is KEPT while its slot is closed in the list, and WOKEN once the
list names its slot open (the answer `wake`, with the host chosen
for it as for a move, its own when that host may take it); a wake
keeps the record with its snapshot, under the host chosen. A version
absent from the wanted ones (retired) removes every slot it has.

## A slot's host

For a wanted slot with no record, choose among the live hosts that may
take it. A host may take the slot unless: it is draining; its
`failed` names this port and copy with three or more
starts; the slot's record
names a snapshot whose `hostSystem` the host cannot restore (a restore
needs the same `machineImage`, `kernel`, `criu` and `arch`, and the snapshot's
`release` among the host's `releases`), or a task would exceed its CPU
limit on this host. This is in addition to the host's own limit on
simultaneous launches.

Each host can have at most one OPEN copy per available processor
for each task VERSION (port). Round `cpus` down, using zero when
not positive. Versions of the same agent have independent allowances.
A copy is open when its slot in that version's wanted list has no
`closed` reason. A version that drains has no open copies. An every-host
version has one slot per host by its own rule.

Count each open copy number once per host and version, including a
starting assignment. Use the slot records and the host's `running` list
together. A parked or stopped record by itself occupies no processor.
Ignore closed copies even if they are still running or finishing work.
A closed copy itself consumes no CPU slot when placed for recovery.
Account for existing copies before new choices, then count each new
open placement in this answer before choosing the next. A wake or move
of a slot already counted on that host never counts it twice. When
full, try the remaining eligible hosts. Keep running work even if
the limit falls. This rule applies to tasks alone.

Among the hosts that may, rank by: a host that holds no
copy of the version first (THE SPREAD STEP: a host holds a copy of
the version when a slot record of the version names it or a slot
of it was placed on the host in this answer); then the lowest
pressure; then the fewest copies held, its `copies` and its `starting`
together with the slots placed on it in this answer; then the host's
name. A version
marked `everyHost` is placed on every host that may take it and skips
the others. THE HOST'S OWN COPIES FIRST: the versions marked
`everyHost` are decided before every other slot of the answer, their
copies counted on their hosts before any copy moving in from another
host or created anew. When no host may take a slot, the
slot is UNPLACED with the first reason met in the order above, in the
execution module's words: `no host` when no live host stands; `the
copy failed to start here`; `no compatible host
system` with
`the copy has a snapshot taken on another host's system`. Where a
host otherwise fits but the task is at its CPU limit and none fits,
answer `unplaced` with reason and message `task CPU limit`. A slot placed in this
answer counts as a copy of its version on its host and as a copy
held on its host for the slots decided after it.

## A move

A record whose host is gone MOVES once the kind's wait has passed: a
task's or a job's slot as soon as the host is gone; a service's or a
listener's slot once `hostGoneAt` lies a lease or more behind the
moment. A move is a create on another host by the rule above, keeping
the slot's number; a slot that cannot be placed is unplaced as above
and tried again at the next pass. A record whose host is live stays
where it is whatever the pressure: a service's or a listener's slot
moves when its host is gone or draining, and a task's or a job's
slot moves when its host is gone. A COPY THAT RUNS IS NEVER MOVED
FROM UNDER ITS PROCESS: on a host that drains, a task's or a job's
slot is kept, and the controller adds a copy elsewhere and closes
this one, outside this module.

THE ROOM OF A MOVE TO COME. The slots of services and listeners that
leave a gone host or a draining one are decided next, after the
host's own copies and before every other slot of the answer. A move
of theirs that is due is placed by the rule
above. A slot whose move is still to come (its host gone while the
wait runs, or its copy still draining) is answered as the rules say,
`keep` or `drain`, and its room is HELD: a host is chosen for it by
the rule above as if it moved now, and it counts as a copy held on
that host for every slot decided after it in the answer; a
slot no host can take holds no room. The tasks and jobs that move at
once off a gone host are decided after it; one that no host may
take is unplaced like any slot and tried again at the next pass.

A COPY THAT FAILS TO START IS HELD OFF BY ITSELF, and its version
is not. A record whose host's `failed` names its port and copy with
three or more starts MOVES to another host by the rule above, a host
where it failed skipped (the answer `move` with the reason `failed to
start`), keeping its number; with no other host to take it, it is
KEPT where it stands and tried there again once those failed starts
are ten minutes old, which is when the host's `failed` names them no
more. A record that names a snapshot is KEPT through its failed starts
where it stands, and the status reads its failures. A version marked
`everyHost` is the exception: its slot on a host is KEPT through its
failed starts there.

A record on a DRAINING host: a task's or a job's slot is kept, as
above; a service's or a listener's slot is answered
`drain` while its copy still appears in the host's heartbeat, and
moves once the copy is gone from it. A record already marked
`draining` whose copy is gone from its host's heartbeat moves the same
way whether or not the host still says it is draining.

## The answer

For every version's slot, one of: `keep`; `create {host}`; `move
{host, from (the host the record named), reason (`host gone`, `host
draining` or `failed to start`), closed? (true for an every-host
copy's record moved off a gone host, to finish what its log holds and
leave)}`; `drain` (a service's or a listener's slot leaving a
draining host, its record to be marked draining, which the leaving
host reads as the copy's end); `wake {host}` (a parked record whose
slot the list names open: written anew at the next epoch, its
snapshot kept, on the host chosen as for a move); `remove`; `unplaced
{reason, message}`. The answer lists the decisions by port and copy.
The execution module writes the records in that order and the epochs
are its own.

## Tests

Pure, over made-up hosts, versions and records, every rule above a
case of its own. The same input answers the same placement twice.
On a two-processor host three open slots of one task version give two
creates and one unplaced. A different task fits, and another version of
the same task fits even when listed first. Check unequal hosts, one slot
named in both heartbeat and records, a wake and a move.
Test two older versions of the same task on a two-processor host,
each still running with a slot closed for `version`. A third version
gets its open slot on that host. Test a one-processor host with the
only running copy closed for `trouble`. Its open replacement under
a new number in the same version is placed on that host. Include
the closed copies in the heartbeat as well as the slot records in
both tests. A starting open slot of the same version still counts.
A host below the limit can take the last slot even when every other
host has lower pressure.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
