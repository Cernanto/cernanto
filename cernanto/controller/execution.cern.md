# cernanto/controller/execution

Type: module

Uses: cernanto/controller/reservation, cernanto/config, cernanto/controller/placement, cernanto/controller/waits, cernanto/host, cernanto/documents, cernanto/naming

Acts on the plane's records for the controller. Given a version the
controller wants, write its order with the list of its copies; given
the orders, the hosts' heartbeats and the slot records, place every
listed copy on a host as the placement module decides, mark each
closed copy on its record, remove the record of a copy that left for
good, and tell the hosts' host jobs what to start, stop and drain and
which copy's gate changed; given a question of the
controller, answer it from the heartbeats and the records as they
stand. Every answer carries its facts, or says in its own field that
the request was refused or the observation could not be made, in
words.

## The plane's records

The records are reached through cernanto/documents, bound with no
name, so the plane binds its implementor, once at the first call and
kept for the life of the process, a key handed as plain text, a
host's name and a release in it exactly as they read; and the
configuration is read
through cernanto/config; a call handed the configuration its caller read for the pass
reads the configuration from it, and a call without one reads it
afresh. A documents call that fails is `unavailable` in its words. A
family with nothing under it is a plane with no host yet: every read
that needs a host answers from what stands, and the hosts' listing
answers none.

THE FAMILIES. `hosts/<host>` holds one HEARTBEAT per host under the
host's name, written by its host job when what it says changed and kept
as written. `versions/<port>` holds one ORDER per version under
the port in decimal, this module's record of what the controller
wants; the host jobs write the bring-up set's orders at a fresh plane's
boot. `copies/<port>/<n>` holds one SLOT RECORD per copy, what a host
job runs: `{host, epoch, since, launch, release, closed?, idleMs,
stepMs, addSteps, closeSteps, lowMark, memoryMark,
draining?, everyHost?, hostGoneAt?}`, the host that runs the copy, the
epoch of its tenure
(1 for a fresh record, one more at every move to another host and at
every wake of a parked record), the moment the host was given it, the
version's complete launch with `release` beside its facts (the
host job starts the copy from the record alone), `closed`, THE MARK
THAT THE COPY IS CLOSED, with why (`load`, `idle`, `park`, `version`,
`server` or `trouble`): a caller that looks for a copy passes a closed
one by, the copy runs on and takes what still reaches it, and it
leaves by itself at the first moment it holds nothing; `idleMs`, the
idle time in milliseconds, for the copy's host job to tell when the
copy has held nothing for that long; `stepMs`, `addSteps` and
`closeSteps`, THE STEP in milliseconds and THE TIME TO ADD and THE
TIME TO CLOSE in steps, which the copy measures its load by from its
start; `lowMark` and `memoryMark`, THE LOW MARK and THE MEMORY MARK
in whole thousandths, for the copy's host job to tell when the copy's
load has gone above the one and its memory has reached the other
(THE LOAD'S SETTINGS below); `draining`
when its host is leaving and the copy is an agent's one copy;
`everyHost` on the records the host jobs write for the bring-up set;
and `hostGoneAt` the moment a
pass first found its host gone. Beside them ride the host job's fields,
`process`, `stop` and THE SNAPSHOT, `snapshot: {snapshot, journals, bytes, at,
attempt, epoch, hostSystem}`, the copy's own snapshot, and the copy's own
entry (`ready`, `listens`, `exitCode`, `attempt`, `at`, `lease`,
`state`, `gate`), all of them carried through every write of this module as
they stand. The runtime publishes its entry directly on the slot
record. Use the shared entry check before reading the entry's state,
gate, readiness, exit code or listeners. Ignore all those fields on
a stale entry, including an earlier placement whose entry and process
still carry the same attempt. Keep the previous process identity for
stopping it. THE ENTRY'S `state` says where the copy is: `live` while
it runs, `stopped` once its process ended and it is to be started
again as itself, `parked` once it put itself to sleep, its record
kept for the same copy to wake under, and `left` once it left for
good. THE ENTRY'S `gate` is the copy's own word of the gate it knows:
`open`, or why it is closed, the record's `closed` as the copy was
told it; an entry that carries none reads as `open`. A copy KNOWS ITS
GATE when that word is its record's `closed`, or is `open` on a
record that carries none. Further, a record naming a snapshot keeps it through every move and
wake, and its copy is placed on a host whose system can restore it.
`control/<word>` holds the control words: `control/release` the
release the hosts upgrade to, `control/pass` the pass lease,
`control/<host>` (`control/core-a` for the host `core-a`) that host's
word, `drain`, `control/upgrade/<host>` the host's upgrade word,
`control/stop/<host>` the host's stop word, and
`control/deploy-<release>` a release's landing word.
A listing of a family is one listing of its
prefix; a write against a record's revision rests on the exact string
read, and an exclusive create rests on absence.

THE HEARTBEAT is `{host, address, cpus, memoryTotalMi,
memoryLiveMi, pressure, release, releases, hostSystem, live, starting,
unplaced, failed, draining, at, liveUntil}`: `releases` lists the releases installed on
the host, its own among them; `live` lists the copies the host runs as
`{port, copy, name, agentId, version, type, epoch, pid?, ready, starts,
since, memoryMi?, cpuMillicores?, restMs?, low?, high?, calls?,
memory?, trouble?, listens, error?, exitCode?}`,
`restMs` for how long the copy has held nothing, by its host job's
count, absent while it holds something; `low` and `high` THE COPY'S
CPU LOAD, the lowest share of one processor used in a whole step over the time to add
and the highest over the time to close, in whole thousandths, each
absent until the copy has served that long; `calls` how many calls it
holds; `memory` the share of its memory it uses, in whole
thousandths; and `trouble` why its host job says the copy is in
trouble (`memory`, `silent` or `dying`), when it does;
`starting` counts the copies starting on it now; `unplaced` is an
empty list; `failed` lists the starts that failed as `{agentId, port,
copy, message, at, starts}`, one entry per copy with `starts` the
count of its failed starts on that host; `at` is the moment of the
beat in milliseconds, and `liveUntil` the moment until which the beat
holds, in milliseconds, its host job's own word. A host carries `pressure` when it measures one,
its live memory over its total memory, zero to one. A HEARTBEAT
STANDS while its `liveUntil` is ahead of this module's clock at the
read: a record under `hosts/` whose `liveUntil` has passed, or that
names none, is no heartbeat, and every read of a heartbeat's key and
every listing of the heartbeats below answers the ones that stand. A
host is GONE when no heartbeat stands for it, or when
a slot record naming it carries a `hostGoneAt` at or after its
heartbeat's `at` (its host job took no word since its last beat: THE
HOST JOB'S WORDS below); a host job that beats again after that moment
brings its host back. A host is LIVE when it is neither gone nor `draining`.
THE LEASE is `lease-ms` through the configuration agent, 30000
when absent or not a number.

THE ORDER is `{name, launch, release, list, next, everyHost?,
draining?, unplaced?, createdAt, changedAt?, retiredAt?, listened?}`,
what the controller orders a version to run: `name`
the version's name by THE NAMING RULE below; `launch` the
version's complete input with `release` (the plane's release)
beside its facts; `list` THE LIST OF ITS COPIES, `[{copy, closed?,
closedAt?, replaced?}]`, each copy's number, why it is closed when it
is, the moment it was closed, and `replaced`, true once a copy was
added to take its place on another host; `next` the next number to
give, which
starts at zero and only grows, SO A COPY'S NUMBER IS NEVER GIVEN
AGAIN; `everyHost` true for an agent among THE EVERY-HOST
AGENTS, one copy on each live host, whose slots are its hosts' own
and whose `list` stays empty: an agent
whose standing order is marked `everyHost` (the host job marks the
orders of the bring-up set when it writes them, the router's left
unmarked on a laptop's tier whose hosts share one machine and one
port; and a version that replaces an every-host version
is every-host, so a bring-up agent is never planned at one copy
mid-roll), with `cernanto/host` among them always. The mark is written
at the order's creation and read from the
order after, so the placement and the counts follow the order and no
later setting. `draining` is true once the controller told the
version that a newer one serves; `unplaced` lists the copies the last
placement could not place, `[{copy, reason, message, at}]`;
`retiredAt` is the moment of the order's removal, after which the
order is a tombstone and its slot records are removed; `listened`
remembers that a copy of the version listened; `changedAt` is the
moment the version's set of open copies last changed, a copy added,
opened or closed. ONE WRITE DECIDES:
every change of a version's set of copies, a copy added, closed,
opened again or taken off after it left, is one write of the order's
list resting on the order as it was read, so of two controllers that
decide at once one write lands and the other decides again on what it
then reads. The copies an order WANTS are the live
hosts that are not draining for an order marked `everyHost` and
the copies of its `list` otherwise, open and closed alike, by the
order's own mark. A
copy is HELD when its slot record stands, and READY when the
heartbeat of the record's host is live and lists the copy with
`ready` true at the record's epoch.

THE FACTS of a version's launch are exactly `{agentId, port, version,
digest?, composition?, life?, lives?, type, run?, form?,
testOf?, target?, traces?, moduleTraces?}`, and a launch is these facts alone: `life` the life the
version runs under and `lives` the life of each module of its
composition, by the module's id; `traces` what was set for the
agent's traces, `on`, `debug` or `off`, and `moduleTraces` what was
set for its modules', each module's id mapped to `on` or `off`; a process reads its facts from its own
folder, and a worker's launch carries in `run` the number of the run
its process starts when it boots. The facts are the whole of what a
launch, a listing entry and a naming input carry; the naming input is
`{agentId, port}`, and the listing takes an empty input. The port,
the store's version sequence, identifies the version
plane-wide; `version` is the agent's own version ordinal. The
composition maps module agent ids to their packages' digests. A launch may
name THE FORM the package takes: `form` is `test`, the package itself
with the mocks its tests wrote linked in place of the mocked edges,
`tester`, the package's tests as a task with one function `run`, or
`standalone`, a module's package as a service that links the module
and has no function of its own. A launch whose form is `test` or
`tester` names `testOf`, the pair's other id: a tester's the
id its tests call, a test form's the agent it stands for and calls its
dependencies as; a launch of either form that names no `testOf` is
the one thing refused of a pair's launch (`a launch whose form is
test or tester names testOf`). Such a launch carries `target` too, the
canonical id of the agent the pair verifies, which both forms state on
every call they make, where its entry has one, and is taken as it is
where its entry has none. A launch
whose form is `standalone` names `target`, the module it links, and no
`testOf`. The form,
`testOf` and `target` go into the order's launch with the rest of the
facts.

## The operations

`ensure` takes `{name, launch}`, the launch the version's input,
the facts above. Refuse, before any reach, a launch that does not fit
the facts, and a name other than the naming rule's answer for the
launch's agent and port. An order standing for the port is left as it is and
its name answered: a version is immutable, it keeps its stamped
release when ensured again, and ensuring it again leaves a park in
force. An order retired is refused, `this version has retired`.
Else write the order, its list empty and its `next` zero, and answer
`{name}`: a version gets its copies by `change`.

`objectName` takes the naming input and answers `{name}`, the
version's name by the rule; `versionObjectName` answers the
same name as a plain synchronous function, for the callers that name
a version without an await.

`change` takes `{name, seen, add?, open?, close?, replace?}` and changes the
list of a version's copies in ONE WRITE: `seen` is the list as the
caller read it in `status`, each copy as `{copy, closed?, replaced?}`; `add` a
count of copies to add, each given the order's `next` number, which
grows by one for each; `open` the numbers of closed copies to open,
each losing its `closed` and `closedAt`; `close` the copies to close
as `{copy, why}`, each getting `closed` the why and `closedAt` the
moment; `replace` the numbers of open copies that get a copy in their
place, each getting `replaced: true`. Refuse, before any reach: a count that is not a whole number
at or above zero, refused as it was given; a why that is none of
`load`, `idle`, `park`, `version`, `server` and `trouble`; a copy to
open, to close or to replace that `seen` does not hold; and a copy named both to
open and to close. A port with no order, or a retired one, answers
`{exists: false}`. An order whose list no longer reads as `seen`, by
its copies' numbers, their `closed` and their `replaced`, answers `{exists: true,
changed: false}` and writes nothing: its caller decides again on
what it then reads. Else write the list, `next` and `changedAt`
against the entry's revision, a write refused for a moved revision
answered as `changed: false` too, and answer `{exists: true, changed:
true, list}`, the list as written.

`status` takes `{name}`. No order answers `{exists: false, copies:
0, readyCopies: 0}`, and so does a retired order no live heartbeat
lists a copy of. A retired order whose copies a live heartbeat still
lists answers `{exists: true, copies: 0, readyCopies: the copies
still listed and ready, release}`: its removal is asked and the host
jobs are stopping it. Else answer `{exists: true, copies: the open
copies of the list, or the copies wanted for an order marked
`everyHost`, readyCopies: the copies ready, snapshotted: the copies standing
in a snapshot, release: the order's release, draining: the order's,
changedAt: the order's `changedAt`, or its `createdAt` when it names
none, list}`. THE LIST AS THE STATUS ANSWERS IT is one entry for each copy
of the order's list, `{copy, closed?, closedAt?, replaced?, state, knows,
restMs?, away?, host?, low?, high?, calls?, trouble?}`: `state` is `left` when the record's entry says
`left`, `parked` when it says `parked`, `serving` when the copy is
among THE COPIES READY, and `starting` otherwise, a copy with no
record yet among them; `knows` is true when the copy KNOWS ITS GATE,
and for a copy that left or is parked; `restMs`, `low`, `high`,
`calls` and `trouble` are the ones its
host's live heartbeat lists for the copy at the record's epoch, each
when it lists one; `host` is the record's host; and `away` is true
when the record's host is draining.
An order marked `everyHost` has no list of its own: its `list` is
read off its slot records, one entry for each, `closed` as the
record says. THE COPIES READY are the
slot records of the order's port (`copies/<port>/<n>`, one listing)
whose entry says `ready` true with a `state` other than `stopped` and
`parked` and whose host's live heartbeat lists the copy at the
record's epoch, ready or not: the entry is the copy's own word,
written the moment it serves, and a copy its host job lists no more
counts no more. THE COPIES STANDING IN A SNAPSHOT are the slot records
of the port that name a snapshot and whose copy has not LEFT; a copy
has LEFT when its current entry says `state` `stopped`.
The answer carries `exitCode` when the record entry of a worker's
copy carries one (a run that ended reports its exit code beside the
copy counts), and `listening: true` once a ready copy's record
entry has listed a listener in the accepting state on a fixed port
bound on every interface; the order remembers it as `listened`, so a
parked version still says so.

`copies` takes `{name}` and answers the copies, empty for no order
or a retired one: one per slot record, `{name: <port>-<n>, state
(running when the heartbeat lists the copy without an error, pending
otherwise), ready, restarts (the copy's starts less one, at least
zero), host (the record's host), startedAt (the record's `since` as
ISO 8601)}`, with `reason: failing` and the message when the host's
`failed` names the copy, and else with `reason: closing` and the
message `closed: <why>` when the record carries `closed`; and one per
copy the order's `unplaced`
names, `{name: <port>-<n>, state: pending, ready: false, restarts: 0,
reason: unplaced, message}`, the message the placement's words.

`drain` takes `{name}`: a version drains once a newer one of its
agent serves in its place. Its copies are CLOSED, each to finish what
it holds and leave by itself, and none is told to stop. An order
standing gets `draining: true` and every copy of its list `closed:
'version'`, a copy that was closed for another reason among them: one
closed to park or by the load that is still at work is closed for the
newer version like an open one, so that it does what its kind does at
an upgrade. A copy that was open gets `closedAt` the moment, and one
that was closed keeps its own. It is one write against
the entry's revision, asked again up to three times when the entry
moved; an order that drains already, an absent one and a retired one
are left alone. The marks reach the slot records and the copies by
the next placement pass. An order marked `everyHost` has no list:
each of its slot records gets `closed: 'version'` against its own
revision, and its host is told `gate` for the copy by THE HOST JOB'S
WORDS below, at every asking, a record whose `closed` is `version`
already left alone. The answer is `{name}`, with `refused` when a word to a
host job was refused or unavailable.

`remove` takes `{name}`: an order standing gets `retiredAt`, an absent
one is removed already, and the answer is `{removed: true}` either
way; the next placement removes its slot records and the host jobs
stop the copies.

`list` takes `{}` and answers every order without `retiredAt` as
`{name, agentId, version, port, copies (the open copies of its list,
or the copies wanted for an order marked `everyHost`), readyCopies,
release, life?}`,
naming each version's agent by its id and `life` the order's
launch's when it names one, and purges on the way every tombstone
older than an hour whose slot records are gone.

`hosts` takes `{}` and answers one host per heartbeat, `{name: the
host, ready: live, cpuMillicores: the cpus times a thousand, memoryMi:
memoryTotalMi,
release, pressure: the heartbeat's pressure}`, from the heartbeats
alone.

`metrics` takes `{}` and answers one measurement per live copy of a
live host that carries one, `{name: <port>-<n>, cpuMillicores,
memoryMi}`.

`snapshots` takes `{}` and answers `{named: [{port, copy, snapshot}]}`, one
entry per slot record that names a snapshot (THE SNAPSHOT above), `snapshot`
the archive's name, in the order of the records' listing.

## The placement pass

`place` takes `{}` and runs one placement: read every order, every
heartbeat and every slot record once; mark the gone hosts; take the
copies that left for good off their lists; hand the
placement module what it decides over; write its answer; bring each
record's closed mark and idle time in line with its order; pace the
upgrade; and answer the counts. THE RECORDS FOLLOW THE LISTS, and
every step is made again at each pass until it is done, so a pass
that died in the middle is finished by the next.

THE GONE HOSTS. For each slot record whose host is gone and which
names no `hostGoneAt`, set `hostGoneAt` to the moment against the
record's revision; for each record whose host is no longer gone and
which names one, remove it against the record's revision.

THE OLD HEARTBEATS. A record under `hosts/` whose `liveUntil` is more
than a day behind the moment, or that names none and whose `at` is, is
removed against the exact string read, the answer of the removal left
unread: a host that left the plane keeps no record there.

THE LOAD'S SETTINGS, each through the configuration agent, a value
absent, not a number or outside its bounds read as its default. THE
TARGET is `load-target`, a percentage, 70, from 10 to 90: the share
of one processor a copy is to use per step. THE LOW MARK is a tenth under the
target, nine tenths of it. THE MEMORY MARK is `memory-mark`, a
percentage, 90, from 50 to 95. THE STEP is `load-step-seconds`, 60,
at least 1, in milliseconds. THE TIME TO ADD is `add-steps`, whole
steps, 3, at least 1, and THE TIME TO CLOSE is `close-steps`, whole
steps, 15, never less than the time to add. The target, the low mark
and the memory mark are kept and handed on in whole thousandths, ten
times the percentage rounded, so a target of 70 is 700 and its low
mark 630. THE MINIMUM of a task is `task-min-copies`, 0, a whole
number at or above zero: how many open copies a task keeps whatever
its load.

THE IDLE TIME is `idle-minutes` through the configuration agent, 15
when absent or not a number, in milliseconds, never less than one
step, and never less than
five seconds: a caller that waits for a copy looks again within two
seconds, so a copy that just came to serve is never closed before the
call it came for has reached it. The settings report the idle minutes
by those same floors.

THE COPIES THAT LEFT. A copy HAS LEFT FOR GOOD when its record's
entry says `state` `left`; when its entry says `parked` and its order
drains, since nobody wakes the copy of a version that is replaced;
and when its record carries `closed` and its entry an `exitCode`, a
worker's run that is over. When its host is gone or the live
heartbeat no longer lists the copy, first take it off its order's
list against the order's revision. Leave `changedAt` unchanged.
An every-host order has no list. A failed comparison leaves the
record alone for the next pass.

A sender can still be on its way to a copy that left empty.
For a current entry that says `left`, or `parked` under a draining
order, preserve that proof for at least sixty seconds after removal
from the list. Replace the slot at the same key against its revision
with exactly `{state: 'left', leftUntil: <expiry in milliseconds>}`.
This small record has no host, launch, process, address or snapshot.
It occupies no slot. No placement, status, readiness, cleanup of
snapshots or other decision counts it. Count the departure once.
A later pass drops an expired proof against its exact value, never
a new owner. Find proofs in the same listing of copies. Include
the earliest outstanding expiry in `nextDue`, including new proofs.

Never infer a clean departure from a missing or stale record, an
ordinary stopped process, removal of an unlisted slot, retirement
alone, or a worker's exit code. Remove such a record as before when
the rules call for removal. Every-host slot numbers are reused, so
remove their records directly. Exclude all departed slots from the
rest of this pass. The runtime retires the logs.

THE DECISION. Hand the placement module the orders that stand
(retired ones left out; the wanted version's fields from the
order, its `slots` the order's list as `{copy, closed?}`, its
`draining` as the order's and its `listens` from
`listened`), the hosts that are not gone in the shape it reads (a
draining one with `draining` true; its `copies` the heartbeat's live
copies counted; the failed starts within the last ten minutes), the
records with
every field the placement reads (the host, the epoch, `since`,
`draining`, `hostGoneAt`, `parked`, true when the record's entry says
`state` `parked`, and `stopped`, true when the
record's entry says its copy LEFT, as `status` reads it), the snapshots
the records name (each record's `snapshot` as `{port, copy, hostSystem,
epoch}`, the snapshot's `epoch` the one it was taken under), the lease
and the moment.

THE WRITES, in the answer's order. A `create` is a new record by an
exclusive create: `epoch` the moment in epoch milliseconds, `since`
the moment, the launch from the order with the order's `release`,
`idleMs` the idle time, `stepMs`, `addSteps`, `closeSteps`, `lowMark`
and `memoryMark` from THE LOAD'S SETTINGS, and `closed` the why when
the order's list
says the copy is closed; a
record that appeared meanwhile is left as it is. A
`move` is an update against the record's revision after one more
read of the heartbeat key of the host the record names: a host live
again and not draining refuses a move for `host gone`, and a move for
`host draining` or `failed to start` is written on the first read;
the record gets the
new host, the epoch the moment in epoch milliseconds or one more than
the record's when that is higher, `since` the moment, `hostGoneAt`
and `draining` removed, its snapshot kept, and `closed: 'server'`
when the answer says `closed` (an every-host copy that left its gone
host, to finish what its log holds and leave), `everyHost` removed
with it. A `wake` is a
move of a parked record: `closed`, `hostGoneAt` and
`draining` removed, the host the placement's (the record's own when it may
take the copy), the epoch one more than the record's or the moment
when that is higher, `since` the moment, the record's snapshot kept. A
`drain` is `draining: true` against the record's revision. A `remove`
is a delete of the record. Then the order's `unplaced` is rewritten from the
placement's words against the order's revision, emptied when every
copy was placed. A write refused for a moved revision is left for the
next pass.

THE MARKS, after the writes, for every slot record of an order that
stands and is not marked `everyHost`: when the record's `closed`
differs from what the order's list says of its copy (the why of a
closed copy, nothing for an open one), write the list's on the record
against its revision, and tell the record's host `gate` for the copy
by THE HOST JOB'S WORDS below; and when the record's `idleMs`, its
`lowMark` or its `memoryMark` differs from the idle time, the low
mark or the memory mark, write the three as they stand now. A
record's `stepMs`, `addSteps` and `closeSteps` stay as its creation
wrote them: a copy counts over the times it was started with, and its
host job judges it by the same. A copy that does not KNOW ITS
GATE yet, on a record this pass did not write, is told `gate` again,
its host job telling the copy until the copy's own word agrees.

THE UPGRADE PACING, in the same pass, while the control word
`release` names a release. A HOST TO UPGRADE is a live host whose
heartbeat `release` differs from the word while its `releases` carry
the word and none of them stands above the word in THE RELEASE ORDER
(runs of digits by number, the rest as text, left to right). A
standing word `upgrade/<host>` whose host's heartbeat is live under
the word's release is cleared first, and stands no more for the rest
of the pass. One upgrade word stands at a time: while any host's word
stands, the pass writes no other; else the word is written for the
first host to upgrade by name, as the release, by an exclusive
create, in the same pass that cleared the one before, so the hosts
follow one another with no pass between them. A standing word whose
host has no heartbeat is left as it is. A host whose upgrade word
stands while its heartbeat neither drains nor runs the word's release
is told `upgrade` again at every pass. A live host whose heartbeat
`release` differs from the word while its `releases` do not carry it
is told `start` for its own record of the host job, so its host job
reads the releases installed beside it at that sweep and its heartbeat
names the release once it holds it. The pass is due again one lease
after it while an upgrade word stands, while a host to upgrade
stands, while a live host told `start` this way has not listed the
word's release yet, and while a host whose heartbeat says it drains
still holds a slot record other than its host job's.

THE ANSWER is `{created, moved, woken, drained, removed, left, marked,
unplaced, refused?, nextDue?}`: the counts written, `left` the
records of copies that left for good and `marked` the records whose
closed mark was brought in line, `refused` the words of every
word to a host job refused or unavailable, joined `; `, when any was, and
`nextDue` the earliest moment the pass is due again, as ISO text,
absent when nothing waits. Count the expiry of any retained clean
departure. Also count one lease after a gone host's record's
`hostGoneAt` for the record of a service and for the record of A
LISTENER, a version whose order is marked `listened` whatever its
type (a task that listens on a fixed port is one: its copy keeps the
port and moves a lease later, as a service's does), each told by the
order of the record's port; any other task's or job's record moves at
once and is due at no moment of its own; one lease after the pass while an upgrade or a
drain goes on; five seconds after the pass when a word to a host job of
this call found a host gone, so the pass that found the host gone arms the
pass that moves its copies. A moment already passed is left out: its
record was moved this pass or left unplaced, and an unplaced slot
waits the pass's own lease.

## The pass lease

`takePass` takes `{holder}` and takes the control word `pass` for the
holder: an exclusive create of `<holder>:<until>`, `until` one lease
(`lease-ms`, thirty seconds when absent) from the moment, when
nobody holds it; when a holder's `until` has passed, a rewrite
against the revision read, so a holder that died in the middle of its
pass loses the word. Answer `{taken: true, revision}` or `{taken:
false, holder, until}`. `releasePass` takes `{revision}` and clears
the word at that revision alone, a word another holder took since
left standing; answer `{}`.

## The host job's words

The host jobs read their hosts' records when this module tells them to.
A word is a call of `cernanto/host` named at run time, the agent id
spelled literally and the host named in the call's options, made
after the writes of the call that asks for it, once per copy or host,
to a host that is not gone and whose heartbeat lists a ready copy of
`cernanto/host`, a draining host among them, and awaited until it is
answered or fails, forty seconds at most. Its refusal is a terminal
failure in the host job's words and its unavailability a retryable one,
each said in the answer's words. The words: `start` for a copy, to
the host a slot record was written for (a placement, a move, a wake, a
restart, a look); `stop` for a copy with the reason, to the host of a
record this module removed or moved off it, the reason the record's
end in words; `drain` for a copy, to the host of a record
this module wrote `draining` on; `gate` for a copy, to the host of a
record whose `closed` this module wrote or took off, so its host job
tells the copy now; the host's own drain and
upgrade, to the host whose word this module wrote (`control/<host>`,
`control/upgrade/<host>`). EACH WORD CARRIES WHAT ITS FUNCTION
TAKES AS THE WIRE CARRIES IT: several parameters as one record of them
by their names, and one parameter as that value by itself, so the
host's upgrade is told the release as a text, never inside a record.
A HOST WHOSE HOST JOB DOES NOT TAKE A
WORD (the call fails as the target unavailable, the failure kind
`target-unavailable`) is a host gone to this module: write
`hostGoneAt` with the moment on every slot record naming it, resting
on what was read, a record whose `hostGoneAt` stands at or after its
host's last beat left as it is and an older one replaced, so the
placement moves what the host held, and say so in the answer's words.

`look` takes `{agentId}`, a caller's word that no copy of the agent
took its call: read the slot records of the agent's standing orders
once and tell the host job of each host they name `start` for each of
its records, by the words above; the host job reads its records and
starts again a copy found gone, and one that does not take the word is
a host gone, as above. Answer `{told, gone}`: the count of words the
host jobs took, and the hosts found gone this way.

## Crash one copy

`crashTarget {agentId, port, version}` takes the whole id and the controller's
active version. Refuse platform agents, an order that has changed,
retired or begun draining, and a version without exactly one live,
ready copy. Refuse a parked, draining or stale attempt. Take a mark
from the waits service before reading the copies. Answer the controller
`{host, copy, epoch, attempt, after}` for its one call of the host job.
The attempt is that of the process, and `after` is the mark.
Neither this read nor the wait changes the order or marks a host gone.

`waitForRecovery {agentId, port, version, copy, attempt, after}` waits
up to 45 seconds after confirmation for a new process of that
same version and copy to serve. Read the slot after the end, when
`waitForCopies` reports that slot since the mark and once at timeout.
Advance the mark past the arrivals already seen. Require a ready entry
for a different process attempt that agrees with the slot's process,
agent and version. Answer `{ready: true}`. If recovery was not confirmed,
say that the process was ended and where to check the agent. Never
ask for another crash to find out what happened.

## The plane's words

`upgrade` takes `{release}`: the hosts upgrade to the release named
one at a time, each told by a word of its own and draining first (THE
UPGRADE PACING above), and a version keeps the release it was born
with. Refuse, before any reach, a release that is not a release name,
letters, digits, dots, dashes and underscores with a letter or digit
first (`not a release name: "<release>"`); refuse on a plane whose
heartbeats name one live host (`this plane is one machine: its
release is the host's own`); else write the control word `release`
and answer `{release}`.

`markDeployed` takes `{release}`, writes the control word
`deploy-<release>` as `done`, the one fact that a release's packages
landed on this plane, and answers `{release}`; `deployed` takes
`{release}` and answers `{done}`, whether the word stands.

`drainHost` takes `{host}`: draining one host tells it to let its
copies go for the other hosts to take. Refuse a host no heartbeat
names (`no host "<host>"`), and refuse on a plane whose heartbeats
name one live host (`this plane is one machine: nothing drains`);
else put the word `drain` under the record `control/<host>`, the
host's name itself, tell the host by THE HOST JOB'S WORDS, and answer
`{host}`, with `refused` when the word was refused or unavailable.

An observation that could not be made is answered as `unavailable`
in its words, which is a different answer from an absent figure or a
figure of zero.

## The lives

An agent runs under a life, one span of its deployment, and a host's
runtime keeps the record of the life each name stands under, with the
life's traces and its journal. `life` takes `{agentId, ending?}` and
answers `{life}`, the life the name stands under, a new one made when
none stands, the lives `ending` lists ended in the name's record
first. `endLife` takes
`{agentId, life}` and answers `{done}`: true once the life's traces
and journal are removed, false while more remains to remove, to be
asked again. Each is a call of the runtime's function of the same
word, `#life` with `{agentId, ending?}` and `#endLife` with `{agentId,
life}`, on `cernanto/host` named at run time, the host named in the
call's options, the call's `result` being `{life}` or `{done}`: the
first live host by name whose heartbeat lists a ready copy of
`cernanto/host`, awaited forty seconds at most; a plane with no such
host answers `unavailable` in words. The runtime's
refusal is a terminal failure in its words and an unavailability a
retryable one, each answered in the answer's words.

## The naming rule

A version's name is `<agent slug>-s<port>`, the slug the agent id
lowered with every character outside lowercase letters, digits and
dash replaced by a dash; beyond 63 characters it is `<first 24 slug
characters>-<first 8 hex characters of sha256 of the agent
id>-s<port>`. The port a name carries is the decimal after its last
`-s`. Naming reads the input alone and needs no plane.

## The release's agents and the settings

The release's own agents are versions on every plane, listed,
ensured, scaled and removed like any other. Every host's host job writes
the bring-up set's orders and its own slot records of them at a fresh
plane's boot, before the controller runs, and the listing lists them
for the reconcile to adopt. THE RELEASE'S AGENTS are the ids of the
packages the release this process runs from carries, found by THE SCAN
below, so a version of the release's agents is told from any other by its
agent id alone, whoever compiled the package that runs under its name.
THE EVERY-HOST AGENTS are the agents whose standing order, one not
retired, is marked `everyHost`, with `cernanto/host` among them
always, in the orders written and in the settings this module
reports.

THE SCAN finds the release's agents in the folder the release's
packages lie in. Read `machine().release.folder` synchronously from
`./os.js`, the release this process runs from. Under
that folder's `cernanto` folder, walk every folder at any depth, a link
to a folder walked as a folder, and a folder whose name starts with a
dot left out unless its name is `.cern`: every file whose name ends in
`.cern` and that lies in a folder named `.cern` is a package, and its
id is its path from the release's folder with the `.cern` folder and
the `.cern` ending dropped, so `cernanto/compile/.cern/gates.cern` is
`cernanto/compile/gates`. The scan is made anew at every call that
needs it, and nothing of it is kept between two calls. A folder that cannot be read means none. `releaseAgents {}` answers THE RELEASE'S AGENTS as
the scan finds them, sorted, and reads nothing else.

`settings` describes the execution shape, the hosts of the plane, one
machine or several, each running the host job, and reports the kind
`hosts`, THE RELEASE, the one every host runs: the lowest one, in
the release order, that a standing heartbeat names, a draining host's
among them, where a beat that lists no release installed, a beat that
names no `pid` (the one a host writes before its host job serves, and
the last one a host writes when its host job leaves) unless that host's
upgrade word stands, and a host gone name none; so a plane in the
middle of an upgrade keeps the release its hosts ran until the last
of them has moved. When no standing heartbeat names a release, or the
hosts cannot be read, the release is absent for the pass and the next
beat names it again: the release follows the hosts alone, and a host
gone for a moment (its host job late with its beat, or a call it did not
take) moves it nowhere. The orders this module writes carry the same
release. The rest: THE RELEASE'S AGENTS
as the scan finds them, sorted; THE EVERY-HOST AGENTS as the standing
orders mark them, sorted; the idle minutes from `idle-minutes` (15);
THE LOAD'S SETTINGS as `load`, `{target, lowMark, memoryMark, stepMs,
addSteps, closeSteps}`; THE MINIMUM as `minimums`, `{task}`; and
the copy limit, the sum of the available processors of live hosts
that are not draining. A heartbeat has just one processor count, `cpus`, rounded down to
a whole number and zero if absent or nonpositive. Use that same
count for placement, the host listing (in thousandths) and the sum.
With no live host or no readable host information the limit is zero.
No setting overrides processor capacity. Do not read any old copy
limit settings. The settings carry the configuration
they were read from, opaque, as `configuration`, which a reconcile pass hands back to the
pass's operations: an operation handed that configuration reads from it for
that pass, and one without it reads the configuration afresh. That
configuration carries these values alone; a credential is read at the
reach that needs it.

ONE VIEW PER PASS. Each answer of `settings` gives its caller a
fresh configuration object. Register that exact object in a private
WeakMap before returning it. Only objects issued by `settings`
participate. An ordinary configuration supplied by a caller can be
reused across calls and always reads fresh.

The first `ensure`, `status` or `copies` with the registered object
starts one listing each of `versions/`, `hosts/`, `copies/` and
`control/`. Parse the records and evaluate heartbeat expiry once at
the time of the read, and keep that moment with the view. Store
the promise of the resulting Plane in the map immediately, so the
entire pass uses the same parsed view.
All version checks in that pass share it, including a failure to
read the view. Use the original object as the key before validation
copies its fields. Keep the view out of the configuration and the
traces of the arguments.

THE ORDERS ARE READ ONCE FOR THE PASS, IN ITS VIEW. An `ensure`, a
`status` and a `copies` handed the pass's object find their version's
order in the view's listing of `versions/` and read no record of their
own for it; where they need the moment they take the view's, and read
no clock. An `ensure` that writes an order, or that finds at its write
that one stands by now, puts that order into the view, so a `status`
asked later in the same pass finds it there. A call without the pass's
object, including a call with a fresh copy of its fields, reads the
plane and its version's order afresh. Placement, scaling, removal and
every other operation keep their own reads and leave the view as it was
read. The next pass starts with a new object and view.

## Tests

Crashing a platform agent is refused before reaching its host.

The tests run on the live plane the tests run on, whose one host job
runs the controller this module is linked into, and leave its records
and words as they stand: they exercise the naming rule and the port
read back from a name; the refusals that need no reach (a count that
is not a whole number, a name that does not fit its launch, a
malformed launch, a release that is not a release name); the settings
read (the kind `hosts`, the release, the release's agents as the scan
finds them, `cernanto/controller` among them, its numbers at their
defaults when the configuration names none); the release's agents
asked by themselves, the same list; and the reads: `list` names the plane's
own versions, the controller among them; `hosts` answers at least
one host, this machine's, live, with a positive cpu and
memory; `metrics` answers a measurement for at least one live copy;
the `copies` of the controller's own version answer at least one
copy whose `host` is a host the heartbeats name; the `status` of
a made-up version answers `{exists: false, copies: 0,
readyCopies: 0}` and its `copies` `[]`; the `status` and the `copies`
of the controller's own version, asked with the configuration of one
answer of `settings`, answer what they answer without it, and a
made-up version asked with that configuration answers as it does
without it; `snapshots` answers a list,
every entry with its three fields. The writes (`ensure`, `change`,
`drain`, `remove`, `place`, `takePass`, `upgrade`,
`drainHost`) are proven by the local tier and the lab, which move
real records on planes of their own.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
