# cernanto/controller/autoscaler

Type: module

Decide which copies a version has. Given an agent's entry, say whether its
agent keeps one copy up for the life of the plane, and whether its
copies are scaled. Given the list of a version's copies with what
each is doing and how loaded it is, and whether a call waits for the
agent, say what
changes: how many copies are added, which closed ones are opened,
which open ones are closed, each with why, and which get a copy in
their place on another host. Given the hosts' pressures, say which
copy leaves a pressed host. Everything is handed
in as arguments and every answer is data, the same for the same
input; the reconcile module reads the list and changes it through
the execution module, in one write.

## One copy, or one on every host

An agent among the every-host agents (the execution module's settings name
them: the release's bring-up set) RUNS ON EVERY HOST,
one copy on each live host, and this rule comes before every other
rule here: such an agent keeps the copies its hosts give it, whatever
its type. Every job (an entry whose `type` is `job`) keeps one copy
for the life of the plane: A JOB IS ONE PROCESS, ALWAYS UP, since its live body
lives in that process and every call of it has to find it there. So
does an agent whose newest active version's
status reads `listening` (a copy of it accepted connections on a fixed
port). AND SO DOES AN AGENT OF THE BRING-UP THAT NO HOST HOLDS: an
agent whose newest active version the host jobs' bring-up wrote and
that does not run on every host (the router, on a plane whose hosts
share one machine and one port). The plane cannot come up without it,
and nobody calls it, so no call would start its first copy. Given an
agent's entry, the every-host agents, whether the version listens and
whether the bring-up wrote it, answer whether it runs on every host,
keeps one, or neither.

## Scaled agents

Given an agent's entry, whether services park
(`park-services`), the execution module's copy limit and, last, the
settings' minimums, `{task}`, say what the
agent is, with its minimum, its maximum and its ceiling: `scaled`
for a task, whose count of copies may change; `parks` for a
service when services park, which has one copy that is put to sleep
while nobody uses it and woken by the next call; and `fixed` for
every other agent, a job among them, which keeps the copies its
version has. The
entry's type decides, a service when absent. THE
MINIMUM of a task is the minimums' `task`, 0 when none is handed in,
at most
the copy limit. THE MAXIMUM of a task
is the copy limit, at least its minimum. THE CEILING is twice
the maximum: a version never has more running copies than that, open
and closed together. An agent that `parks` has the minimum 0 and the
maximum and the ceiling 1. A TASK THAT IMPLEMENTS AN OPENAPI
DOCUMENT has the same minimum as every other task, zero by default.
Its first HTTP request wakes it through the router. A service
implementing such a document (an `implements` entry whose id starts
with `openapi:`) stays `fixed` whether or not services park.

## The list

A COPY of the list is `{copy, closed?, closedAt?, replaced?, state,
restMs?, away?, host?, low?, high?, calls?, trouble?}`: its number;
`closed`, why it is closed, when it is (`load`,
`idle`, `park`, `version`, `server` or `trouble`), and `closedAt`,
the moment it was; `replaced`, true once a copy was added to take its
place on another host; `state`, `serving` for a copy that answers calls,
`starting` for one on its way, `parked` for one asleep and `left` for
one that left for good; `restMs`, for how long the copy has held
nothing, absent while it holds something; `away`, true when the copy
is to leave its host, the host leaving the plane or being pressed;
`host`, the host it runs on; THE COPY'S LOAD, `low`, the lowest share
of one processor used by its process in a complete step over the time
to add, and `high`, the
highest over the time to close, each in whole thousandths, zero to a
thousand, and each absent until the copy has served that long;
`calls`, how many calls it holds, none when absent; and `trouble`,
why the copy is in trouble, when its host job says that it is. A copy
is OPEN when it carries no `closed`.
A copy RUNS when its state is `serving` or `starting`. A closed copy
MAY BE OPENED when it was closed for `load`, `idle` or `park` and has
not left.

## The change

Given the list, whether a call waits for the agent (`needed`), what
the agent is (`scaled` or `parks`), the minimum, the maximum, the
ceiling, the idle time in milliseconds, whether the version is
the agent's newest active one and, last, THE LOAD'S TERMS, `{target,
lowMark, addMs, closeMs, stillMs}`, handed in for an agent whose
count follows its load and absent otherwise (the target and the low
mark in whole thousandths, the time to add and the time to close in
milliseconds, and `stillMs`, for how long the version's set of open
copies has stood as it is), answer `{add, open, close, replace}`: `add`
the count of copies to add, `open` the numbers of the closed copies
to open, `close` the copies to close as `{copy, why}`, `replace` the
numbers of the open copies that get a copy in their place. A version
that is not its agent's newest active one changes nothing. The rules
are read in this order, each over the list as the rules before it
left it, and an answer that changes nothing is `{add: 0, open: [],
close: [], replace: []}`.

1. THE MINIMUM IS KEPT AT ONCE. While the open copies that run are
   fewer than the minimum: open a closed copy that may be opened,
   the one closed last first; with none left to open, add one.
2. THE FIRST COPY COMES AT ONCE. When a call waits and no open copy
   runs: open one closed copy that may be opened, the one closed
   last first; with none to open, add one copy. An agent that
   `parks` never has a second copy: when its list holds a copy that
   may not be opened, nothing is added and the call waits for that
   copy.
3. A COPY THAT IS TO LEAVE ITS HOST GETS A COPY IN ITS PLACE FIRST.
   For a `scaled` agent, every open copy that runs, is `away` and is
   not `replaced` yet: when the open copies that serve and are
   neither `away` nor `replaced` are already as many as the maximum,
   its place is taken, and it is closed at once, with why `server`;
   otherwise one copy is added for it and `replace` names
   it, as long as the ceiling leaves room for the added copy; one
   the ceiling leaves no room for is left as it is, for a later
   answer. Once an open copy that is not `replaced` serves and no
   open copy that is not `replaced` is still `starting`, close every
   open copy that is `replaced`, with why `server`.
4. A COPY IN TROUBLE IS CLOSED AT ONCE, AND ANOTHER TAKES ITS PLACE.
   For a `scaled` agent, every open copy that carries `trouble` is
   closed, with why `trouble`, and for each of them one closed copy
   that may be opened is opened, the one closed last first, or, with
   none to open, one copy is added, as long as the ceiling leaves
   room.
5. A COPY IS ADDED SLOWLY. This rule and the next decide only for a
   `scaled` agent whose load's terms were handed in, in an answer in
   which no rule above changed anything, and while no open copy is
   `replaced`. THE NEED TO ADD is the sum of the `low` of the open
   copies that run, a copy that carries none adding nothing, divided
   by the target and rounded up, at least the minimum and at most
   the maximum: at least that many copies were needed throughout the
   time to add. When `stillMs` has reached `addMs` and the need to
   add is above the count of the open copies that run: open closed
   copies that may be opened, the one closed last first, then add
   the copies still missing.
6. A COPY IS CLOSED MORE SLOWLY. When rule 5 changed nothing: THE
   NEED TO CLOSE is the sum of the `high` of the open copies divided
   by the low mark and rounded up, at least the minimum, at least
   one and at most the maximum: no more than that many copies were
   needed at any moment of the time to close. When every open copy
   serves and carries a `high`, `stillMs` has reached `closeMs` and
   the need to close is below the count of the open copies: close
   the difference, with why `load`, the copies that hold the fewest
   `calls` first, which are the ones that can leave soonest, and of
   copies that hold as many the one with the highest number first.
   The last open copy is never closed by this rule.
7. THE LAST COPY GOES WHEN NOBODY USES THE AGENT. When the minimum
   is 0, no call waits, exactly one copy is open, it serves and its
   `restMs` has reached the idle time, park it with why `park` for one
   that `parks`. For a `scaled` agent, close it with why `idle` only when
   the load terms are present, the copy has a complete `high` at or below
   the low mark and `stillMs` has reached `closeMs`. A missing CPU window
   cannot count as zero. A high reading keeps the last task open.
8. THE CEILING. A rule that adds a copy adds none once the copies
   that run, open and closed together, have reached the ceiling: it
   opens where it may, and else the call waits until a copy has
   left. A rule that opens or adds never takes the open copies that
   run above the maximum, with three rules aside, each bounded by
   the ceiling alone: the minimum's, the rule for a copy that is to
   leave its host and the rule for a copy in trouble, whose added
   copy takes the place of one that goes.

## The look a step on

Given the list, what the agent is, the minimum and the low mark in
whole thousandths, answer whether the version is looked at again a
step on: true for a `scaled` agent when an open copy that runs
carries a `low` or a `high` above the low mark, when the open copies
that run are more than one and more than the minimum, so a copy
could be closed, when the minimum is zero and just one open copy runs
and has a `restMs` (it may still need its complete CPU window), or when
an open copy is `replaced`; false otherwise,
and false for every agent that is not `scaled`.

## The copy that leaves a pressed host

Given the hosts as `{name, pressure?}`, the versions as `{port,
list}`, the newest active version of each `scaled` agent with its
list, and the spread, answer the one copy that is to leave the most
pressed host, `{port, copy}`, or none. Only the hosts that carry a
pressure count. None when fewer than two hosts carry one; none when
the highest pressure less the lowest does not exceed the spread; and
none while an open copy of any version handed in is `replaced`,
since one copy leaves at a time. Else, among the versions whose open
copies that run each carry a `low`, so the agent's load is known,
take the open copies that serve on the host of the highest pressure
(of hosts of the same pressure the first by name): the answer is the
one that holds the fewest `calls`, and of copies that hold as many
the one of the lowest port and then of the lowest number. None when
no such copy stands there.

## The moment the last copy has rested

Given the list, the minimum, the idle time in milliseconds and the
moment, answer the moment at which the last copy's rest reaches the
idle time, as ISO text: when the minimum is 0, exactly one copy is
open, it serves and it carries a `restMs` below the idle time, the
moment plus the idle time less that `restMs`. None otherwise: a copy
that holds something has no such moment, and one whose rest has
reached the idle time can close once the other conditions hold.

## Tests

A task implementing an OpenAPI document and one without a document
have identical limits for an absent, zero or positive task minimum.
With no minimum both may rest at zero, wake to one on the first
request and return to zero under the same idle and CPU rules. A
service with a document stays fixed. A task with no processor capacity
can add no copy.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
