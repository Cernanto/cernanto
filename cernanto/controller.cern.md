# cernanto/controller

Uses: cernanto/controller/reconcile, cernanto/controller/install, cernanto/controller/status, cernanto/controller/streams, cernanto/controller/execution, cernanto/controller/waits

The plane's controller. Ship entries into the agents record, land packages, start
and remove agents, set what their traces stand at, list, make and
remove the plane's namespaces, answer the
operator's views, and run the pass that
makes the running plane match the agents record. The granted modules do
the work: every function this agent exports forwards its input,
untouched, to the module function of the same name and answers what it
answers, refusals included; the pass goes to the reconcile module, the
ship, the landing and the operator's writes to the install module, and
the views to the status module.

## The functions

`convergeOnce {}` runs one pass. `ship`, `land`, `agentStart`,
`agentStartAlone`, `agentTraces`, `agentDelete`, `upgrade` and `drainHost` are the install
module's writes, and `namespaces`, `namespaceCreate` and
`namespaceDelete` its three functions of the plane's namespaces, which
change nothing that runs and so ask no pass. `agents`, `history`, `ls` and `hosts` are the status module's views (the status module's description of one agent is read
through `agents`). An entry `agents` answers is the record's own, with
the `life` the agent stands under. A VIEW AND AN OPERATOR'S WRITE TAKE
AN AGENT BY ITS TWO VALUES, its id as its namespace writes it and its
namespace: `agents`, `history`
and `ls` take an optional `agent`, `namespace` and `allNamespaces`,
and `agentStart`, `agentStartAlone`, `agentTraces` and `agentDelete` an
optional `namespace` after what they took before, each handed to its
module as it came, absent when absent, where the module reads it as
`default`. An entry, a version, a line of
`ls` and a history entry each carry their agent's
`namespace`, as the status module answers it, and so do the answers
of `agentStart`, `agentStartAlone`, `agentTraces` and `agentDelete` and
each row of `land`'s `landed` and `resolved`, as the install module
answers them, and a line of `ls`
carries beside it the `ports` of its copies, whole numbers in ascending
order, and, on an interface's line alone, its `implementors`, each
`{namespace, agentId}`. `describe {}` is this agent's own and answers
`{protocol: 0, role: 'plane-operator'}`. `need`, `copyReady`,
`copyExited`, `copyRested`, `copyLoaded` and `copyTroubled` are the
plane's words, below.

`agentCrash {agentId, namespace?}` is an operator's request to
interrupt a running agent without warning, made through the plane's
API. Refuse platform agents in any namespace first, whoever asks; then
refuse a caller other than `cernanto/api`. Read the named agent and its versions through
the status module. Refuse a missing agent, a module or interface, a
verification pair and any agent without a single active version.
Ask the execution module for the `crashTarget` of that whole id,
port and version. Call `crash` once on `cernanto/host` by id, on the
selected host, giving the whole id, port, copy, epoch and attempt.
Wait at most forty seconds for `{crashed: true}`. Never select another
attempt on failure. On confirmation, ask the execution module to
`waitForRecovery` from the mark it took. Answer `{namespace, agentId,
version, copy, elapsedMs}` when a replacement serves, with milliseconds
since asking the host, or pass on the reason for failure.
Change no entry, run or version. Recovery follows the usual `copyExited`
and `copyReady` path.

## When a pass runs

A pass runs when a call asked for one, when a word of the plane asked
for one, and when the alarm rings, at the moment a rule of the
reconcile becomes due. Every pass is one call of `convergeOnce {}` to
the agent id `cernanto/controller`, spelled literally whatever id this
agent was compiled under (a copy deployed under another id hands its
passes to the plane's controller), made with the language's own
function for calling an agent named at run time, and awaited. The
passes of a process run one at a time and outside its calls: a
request made inside a call is answered at once and the pass follows,
outliving the call, and the requests that arrive while a pass runs
are one more pass after it, however many arrived.

A pass is asked when `ship`, `land`, `agentStart`, `agentStartAlone`,
`agentTraces`, `agentDelete`, `upgrade` or `drainHost` returned from its module, whatever it
answered, before the caller is answered (a forwarded call that failed
answers its failure as it is); once when this agent loads, for what
happened while no controller ran; when `need`, `copyReady`,
`copyExited`, `copyRested`, `copyLoaded` or `copyTroubled` asks one;
and when the alarm rings.

THE WORDS OF THE PLANE, each answered `{asked: true}` at once, the
pass its own after the call. They are the runtime's and the host job's
own, said of a copy's record, and they name an agent by its two
values, as every function here does: its `agentId` as its `namespace`
writes it, and that `namespace` (`default` when absent), of which this
agent makes the agent's whole id before anything reads it. The
platform router also says `need` for an OpenAPI task with no serving
copy. `need {agentId, namespace?}` is a caller's word that
its call for the agent found no copy to send it to; the runtime
says it, and says it again every minute while it still asks. The word
is noted through the streams module, where the pass reads it as the
agent's demand and opens or adds the agent's first copy; before that pass, the
execution module is asked to look at the agent's copies, once per
agent named since the last pass, so a copy away on a host whose host
job no longer takes a call is found and moved by the pass. `copyReady
{agentId, port, copy, host, namespace?}` is a copy's own word, said by its runtime
once its record says it serves: the agent's needs are forgotten
through the streams module, since the calls that waited for a copy
find this one, and the pass activates its version. THE
WORD IS ALSO HANDED ON, as it came, to whoever waits for a copy's
start, AND THE HANDING ON IS NEVER THE WORD'S OWN CALL: once the pass
was asked, the word leaves what it carried for the loop of the
handings on (below), wakes that loop and is answered at once, having
called nobody. A word never keeps its place in this copy for the sake
of the handing on: the service of those who wait has no copy between
two of its versions, only a pass can start one, and a pass needs a
place here too, so words that waited for that service would hold every
place and the plane would stand still.
`copyExited {agentId, port, copy, host, why?, namespace?}` is a copy's word at its
clean end, its runtime's, and a host job's for a copy it found gone: the
pass reads what the copy's record and its host's heartbeat say now
and places, retires or starts again. `copyRested {agentId, port, copy,
host, namespace?}` is a host job's word that a copy has held nothing
for the idle time: the pass reads what the heartbeats say now, and
closes the agent's last copy when nobody uses the agent. `copyLoaded
{agentId, port, copy, host, namespace?}` is a host job's word that a
copy's load has gone above the low mark, and `copyTroubled {agentId,
port, copy, host, why, namespace?}` its word that a copy is in
trouble, with why: the pass reads the loads and the troubles the
heartbeats carry now, adds, opens and closes copies by them, and
keeps its alarm a step ahead for as long as an agent is loaded. A word naming
no agent answers `{asked: false}`.

ONE PASS AT A TIME ACROSS THE PLANE. The pass takes the pass lease
inside the reconcile module and answers `lost` when another copy holds
it. After a lost pass the alarm stands as the last pass that answered
left it, and one more pass is made five seconds later, so what this
copy was asked for is seen by a pass of its own once the holder's pass
ends; every further ask until then (a word's, the alarm's, a call's)
is that one pass: a busy plane says many words a second, and a copy
that is not the holder answers them with one pass in five seconds.
THIS PROCESS MAKES ONE PASS AT A TIME, SO NO PASS OF IT IS LOST TO
ANOTHER PASS OF ITS OWN. Every pass goes through `convergeOnce`, the
loop's and a caller's alike, and a `convergeOnce` asked while another
of this process is under way WAITS FOR ITS TURN, in the order they
were asked: it reaches the reconcile module once the one before it
has answered or failed, or has been under way for THE PATIENCE OF A
PASS (below), which holds the turn no longer. So a word that comes
while a caller's pass runs is answered by a pass right after it, and
a caller's pass after a setting it had just written sees that
setting. `lost` therefore says that ANOTHER COPY holds the lease, and
a pass a caller made through `convergeOnce` that answers `lost` is a
lost pass of this process like the loop's: the call leaves the loop
that one more pass five seconds later and wakes it.

THE ALARM. The pass answers `nextDue`, the moment the next rule of the
reconcile becomes due. After each pass arm one alarm for that moment,
the latest answer replacing the earlier alarm; the alarm asks for one
pass. A pass a caller made through `convergeOnce` (the API's after
a configuration write, another copy's pass) is a pass of this process
too: the call leaves its answer's `nextDue` for the process's loop, as
a request for a pass is left, wakes the loop and answers, and the loop
arms the alarm for that moment on its own turn, outside any call. A
pass that answers no `nextDue` clears the alarm, and the next pass
waits for a call or a word.

THE LOOP IS THE PROCESS'S OWN. The passes, the alarm, the patience and
the retries are made by one loop that runs for the life of the process,
on its own turn, never inside a call: a word (`need`, `copyReady`,
`copyExited`, `copyRested`, `copyLoaded`, `copyTroubled`), a pass a caller made and the alarm each leave a request
for the loop and wake it, and the loop makes the pass and arms the
alarm and the retries itself, since a timer armed inside a call is the
call's own and ends with the call.

THE HANDINGS ON HAVE A LOOP OF THEIR OWN, beside the pass's and like it
the process's own: it runs for the life of the process, on its own
turn, never inside a call. A `copyReady` word leaves what it carried
there and wakes it, and the moment it wakes it starts the handing on of
every word left, in the order they came: each a call of its own that
does not wait for the answer (`wait: false`), started and left to end
in its own time. So it waits for none of them, neither before the next
word nor for any pass, and no pass waits for one. A handing on is taken
the moment the service of those who wait has a copy that serves,
however long that is, since a start that nobody was told of leaves a
call waiting for it; one that ends in a failure is one debug line and
is let go.

THE PATIENCE OF A PASS. Give up a pass unanswered after two minutes
and make one more; the newer pass's answer governs the alarm, and a
late answer of the given-up pass is left aside.

A FAILED PASS. A pass whose call answers an error is one line with the
error's words, and one more pass is made ten seconds later, and again
after each failure, until a pass answers; the alarm stands as the last
pass that answered left it. A pass that cannot be made (the store
not reachable yet, this process not one the plane runs) is one debug
line, and the next request is served.

THE RELEASE'S LANDING. After every pass this copy held and answered
while the release is not landed, ask the install module to land the
release when this copy is the controller the agents record names: the status
module's description of `cernanto/controller` carries this process's
own package digest and composition (the language's functions for them, an
absent composition reading as none), or the agents record holds no such entry
yet (the description refused for an agent the plane does not have: a
fresh plane, whose first landing writes it). The ask is the pass
holder's, after its pass, so a release is landed by its own
controller, one copy at a time: the copies of the version that
replaced this one ask once the agents record names them, and a description
that cannot be read leaves the ask to the next pass. A refusal or an
unavailability is one line with its words and the next pass asks
again; a landing that answers `skipped` ends the asking for the
process's life. While the release is not landed, a copy the agents record
names makes one more pass a lease after each pass it held (the lease
the execution module's settings report), so a landing that waited for
the hosts is asked again once the last of them runs the release. The
platform's packages reach a server's plane by this landing.

## Tests

Refuse a crash of a platform agent even from the default namespace.

Every function fronts the live plane the tests run on, so the tests
exercise what mutates nothing: `describe`, the admission refusals,
the operator's views, each read called as it is and its answer's shape
asserted against what this plane holds (asked with no namespace, every
entry, version, line and history entry carries the `namespace`
`default`; asked with the namespace `cernanto`, every one carries
`cernanto`), and `need {}`, which names no agent and answers `{asked:
false}`. The writes are probed through
their refusals alone; `convergeOnce`, a `ship` that would be admitted
and every admitted write are proven by the plane's own tier.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
