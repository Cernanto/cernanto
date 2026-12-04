# Compile Verify

Type: module

Uses:
- cernanto/controller
- cernanto/auth

Reach into the plane for the compile while it verifies an agent live:
ship the agents' entries through the controller, read the plane's agents back from
it, run the deployed tester under the patience clock, and phrase what
every one of these answers. Every reach is a call of a granted agent's
function.

## The namespace

A compile is for one NAMESPACE of the plane, and its ids are the
workspace's: an agent's id as its source and its package carry it. AN
AGENT IS TWO VALUES, its namespace and its id as that namespace writes
it, and that id is the workspace's own. A platform agent's namespace is
`cernanto` and its id begins `cernanto/`; whoever names an agent by an
id that begins `cernanto/` names that platform agent, whatever
namespace stands beside the id. EVERY FUNCTION HERE THAT REACHES THE
PLANE TAKES THE COMPILE'S NAMESPACE as its last parameter, `namespace`,
`default` when absent, AND HANDS IT ON: every function of the
controller and of cernanto/auth it calls that takes a namespace is
handed it beside the id, and the language's call of a tester names it
among the call's options. So the ids it is handed, the ids it hands on
and the ids it is answered are all the workspace's, and nothing here
turns one text of an agent into another.

THE COMPILE'S PLANE is what a compile sees of the agents view: the
namespace's own agents and the platform's. It is the view asked with
the compile's namespace and the view asked with `cernanto`, their
entries and their versions together, the second left out when the
compile's namespace is `cernanto` itself. What stands in another
namespace is no part of it, so two compiles of one workspace in two
namespaces each read their own plane.

## The plane's reads

THE AGENTS VIEW is what the controller answers for the plane: its entries
exactly as shipped (each with the plane's own `running` beside), its
versions (each with its agent id, its number `version`, the digest of
the package it runs, its status and, when it carries one, its
composition) and its conditions (each with its type, its status, and a
reason and a message when the view names them). A call that fails
for a while (a failure of the kind `retryable` or `target-unavailable`,
told by its kind alone and never by its words), or
an answer that is not the view's shape, reads as no view at all (the
plane blinks during rolls; the caller asks again). THE PLANE'S REFUSAL
IN WORDS IS THE FAILURE ITSELF: a failure of the view of any other
kind, whatever its words say (the controller's refusal of a namespace
the plane does not have among them, whatever that namespace is named),
is thrown as it is by every function here that reads the view,
so a compile for such a namespace ends at its first read of the plane,
in the controller's words, with nothing compiled.

- `planeState`: nothing (null) when there is no view; else, over THE
  COMPILE'S PLANE, `newest`:
  for each agent, its version of the highest `version` with that
  version's `status` and its `digest`; `digests`: each entry's
  `digest` by agent id, over the entries that carry one;
  `compositions`: the composition of each agent's newest version,
  over the agents whose newest carries one; `conditions`: the view's,
  each as `{type, status, reason, message}` with an empty text where
  the view names no reason or no message, or an empty list.
- `deployedEntries`: an empty list when there is no view; else each entry
  of THE COMPILE'S PLANE
  as `agentId`, `digest` (an empty text when the entry carries none),
  `testerDigest` when present, `uses` (the entry's strings; an empty
  list when absent), and `type`, `contract`, `sourceHash`,
  `usesContracts`, `implements`, `contractCompatibleWith` each when
  present and as the entry carries them, `verified` (the `at` of the
  entry's stamp, a string) when the entry carries one: a compile reads it
  to know whether the previous compile passed its live tests, and
  `package` (the entry's `{digest, version?, publisher?}`, the digest a
  string) when the entry carries one: an installed agent's entry names the package
  it came from.
- `runningContract`: the contract the agent given runs with, read off
  the agents view asked for the agent with the compile's namespace: nothing (null) when the view has no entry for the
  agent or its entry carries no `contract` text, and nothing too when
  the controller refuses the read with exactly `no agent "<agentId>"`
  (the id, spelled as asked); else `contract` and the entry's
  `sourceHash` when present. A view of another shape fails with `the
  controller answered an unexpected agents view: <the answer as JSON,
  its first 300 characters>`, and any other failure is the failure
  itself: an agent the caller cannot read is told apart from one that
  was never deployed.
- `pendingAskAccounts`: the asks the agents given are parked on, read
  through cernanto/auth's listing of an agent's accounts, once per
  agent id given, with the compile's namespace (the compile reads the asks of the agents it
  verifies); the answer is the accounts of the pending asks requested
  at or after the moment given (plain string comparison of the iso
  texts), each as its words (the account's agent as the listing answers
  it, a space, and its
  name: what the cli takes after `auth login`), without repeats,
  sorted; a listing that fails adds nothing.

## The ship

`shipEntries` ships the entries through the controller with protocol 0, the
op `agents.ship`, the entries verbatim and the compile's namespace; the controller's refusal is the
failure itself, in its words.

`awaitActive` takes `agents` and `seconds`, `agents` each `{id,
digest}` (the digest the agent's entry shipped), and waits for the
shipped agents to serve: THE COMPILE'S PLANE read every two seconds until,
for each agent, the newest version's `digest` is that digest and
its status is `active`, at most the seconds given. A version of the
package shipped is the one the ship caused; the newest version before the
plane's pass has planned it is the older one, which is active and is
not what is waited for. An agent whose entry is a module or an interface
has no version and counts as served at once; a worker's version
of the package shipped counts when it is `active` or `finished`. It answers
`{active, pending}`: the ids that served in time, and, for each of the
others, `{id, words}`, the words `<id> (no new version)` when the
view has no version of the package shipped and `<id> (version <version>
<status>)` otherwise. It answers in every case: a deploy whose plane
is slow is told so, and goes on.

## The words of a pair that never came up

`notActivatedWords` takes the pair's waits (each `{agentId, before}`,
`before` the agent's newest version number before the ship, 0 when
it had none), the plane's state read then (or null when the plane
gave none) and the timeout in milliseconds, and phrases a ship whose
versions did not come up, read when a tester's run ran out of its
patience: the waiting agents are, for each wait, `<id> (no new
version)` when the state has no version for it above `before`,
nothing when that newer version is `active`, and `<id> (version
<version> <status>)` otherwise; the head is `the plane did not activate
<the waiting agents joined by ", "> within <the timeout in minutes,
rounded> minutes`; with no state the text is `<head>: the plane did
not answer`; else the faults are the messages (or the types, for a
condition without a message) of the conditions whose status is
`False` and whose type is not `AgentsVerified`, and the text is
`<head>: <the faults joined by "; ">` when there are any, else
`<head>: the plane names no fault; a module the agent composes may
still be compiling (a compile that has not ended: deploy that module
again)`.

## The patience clock

The tester's run is bounded by two budgets: the run's (ten minutes
unless given) burns while no credential ask is parked on the operator,
the ask's (fifteen minutes unless given) burns while one is. Every
tick (the smaller of 5000 and the larger of 50 and a quarter of the
smaller budget, in milliseconds) the accounts asked for since the
moment given are read as `pendingAskAccounts` reads them for the
tester and the agent it tests (the two ids given, the tester's and its
`testOf`; a failed read counts as no ask); the elapsed time since the
previous tick is charged to the ask's budget when any account is
pending, else to the run's. When the ask's budget runs out, the clock
ends the wait with the ask's words; when the run's runs out, with the
run's words. The tester's answer ends the clock the moment it arrives:
a result settles the run, a failure fails it with the failure's
message.

## The tester run

`awaitPair` takes `testerId`, `testOf` and `seconds` and waits for a
round's pair to serve: THE COMPILE'S PLANE read every two seconds until the
tester's newest version is active and, unless the test form is a
module (a module's form composes into its tester and has no version
of its own), the form's newest version is active, at most the
seconds given; served answers, else it fails with `<agent> has no active
version after <seconds>s` for the first agent still without one (the
tester's looked at first), followed by the plane's conditions whose
message names that agent, one message per line (a pin the composition
refuses names itself here; an execution module that did not start the process
names itself in the version's own words).

`runTester` runs a round's tester, given the tester's id and its
`testOf`, the moment asks count from, the pair's waits (each
`{agentId, before}`) for the words of a pair that never came up, and
optionally its budgets and words together (`runMs`, `askMs`,
`runWords`, `askWords`; `the run took too long` and `the operator took
too long` when absent): it calls the tester's `run`, by the tester's
id and the compile's namespace, with the
language's own function for calling an agent named at run time (the
os module's `call`, the arguments `{}`, the namespace among its
options, and the function's own answer the `result` of what comes
back) the moment it is asked,
whether or not the tester serves yet (a call waits for its service and
is taken the moment the service serves), races that one call against
the patience clock (its budgets and words the ones given, the asks
counted since the moment given), and reads the settled result with
`testerResultOf`, strictly: an object with `passed` a number and
`failures` a list, else the failure `the tester answered an unexpected
shape (wanted { passed, failures }): <the answer as JSON, its first
300 characters>`; each failure's `name` when a string (else `unnamed
check`) and `message` when a string (else the entry as JSON). The
outcome: `ok` when no failure and `passed` above zero; `output` the
tester's words (`testerWords`): `<passed> tests passed` (`1 test
passed` for exactly one) alone when nothing failed, `the tester ran no
tests` when nothing passed either, else `<passed> tests passed, <n>
failed:` (the same singular for one) followed by one line `- <name>:
<message>` per failure; `passed`; `failures`. When the run itself
fails (a call the plane refuses, a run that ended in failure, an
answer of the wrong shape, and a cut by the patience clock on either
budget), the outcome is not ok, with `passed` 0 and no failures, and
its output is `the tester could not run: <the error's message>`, the
clock's own words being the message when the clock cut it (`the
tester could not run: the run took too long`, `the tester could not
run: the operator took too long`), followed, when the clock cut the
run and the plane's state read then shows an agent of the pair that has
not come up (no version newer than its wait's `before`, or a
newest version that is not active), by a line of its own carrying
the not-activated words over the pair's waits, that state and the
budget that ran out (a pair that never came up says why); a state the plane
cannot give adds nothing, and the prefix stands in every case. An
outcome that is not ok gains `waitingFor` when any account is named:
the accounts asked for since the moment given, read as
`pendingAskAccounts` reads them (a failed read adds nothing) for the
tester AND the agent it tests when the patience clock cut the run on
the ask's budget (the run was parked, whoever asked), and for THE
AGENT IT TESTS ALONE in every other case (a result, a failure of the
run's own, a cut on the run's budget): a request the tester itself
opened and left pending is its test data; sorted and without repeats.
A run parked on the operator is waiting.

A SETTING THE TESTS LACK is waited for as an account is. A result with
failures names in `waitingFor`, after the accounts, every setting a
failure says is not set: a failure whose message carries
cernanto/config's refusal of a tester's read, `the setting "<name>" is
not set at <place>; set it: cernanto config <words>`, adds those
`<words>`, what follows `cernanto config ` to the message's end, with a
leading `-n <a namespace> ` left out when they begin so: `<the place
as the workspace writes it> <name>=<value>`, the last
word spelled so (what the cli takes after `config`), once per setting,
in the order of the failures.

`testerFailures` reads the failed checks back off the words: every
line starting with `- `, split at the first `: ` into the name and
the message (a line without one is a name with an empty message).
`verificationWords`, given the verification and optionally the
entries waited for and the compile's namespace: `verified live` for `live`; `compiled, waiting
for you: ` followed, per entry and joined by `, `, by `cernanto config
<the entry>` for a setting's words (the ones that end in `=<value>`)
and by `cernanto auth login <the account's words>` for an account,
for `waiting`; `compiled, tests not run` for `none`; `compiled`
otherwise. A COMMAND SAYS ITS NAMESPACE: when the namespace given is
neither absent nor `default`, each of the two commands carries `-n
<the namespace>` right after `config` or `login` (`cernanto auth login
-n staging acme/mail billing`), unless the entry begins `cernanto/`, a
platform agent's, which is written with none.

## The pair's removal

`runTester` makes exactly one call of the round's tester; the account
lookup between its ticks never holds a settled call: the call's
settlement is read before and after a lookup, and a lookup still
pending when the call settles is left to its own end while the result
returns at once; on either
timeout the clock ends the wait with its words, and the pair's removal
that follows ends whatever the run was still doing. `removePair`
removes a round's two agents from the plane through the controller's
agent removal, by their ids and the compile's namespace, without force: the tester first, then the test form; a
refusal or a failure is the failure itself, in the controller's words,
and a removal the controller held back (it answers the agents that use
the agent in place of a removal) fails with `agent "<id>" was not
removed: <those agents joined by ", "> use it`.

## Tests

Nothing here reaches a real plane: the controller and auth are faked
by their contracts in the test's world (an agents view the test holds
and changes, a running contract, a ship that records its
entries, an agent removal that records its ids, the asks of an agent's
accounts the test opens). The tester's call is the language's own: in the test's
world, which has no plane, a call to an id nothing serves is refused
in words, and runTester lets that refusal through with its
classification (the test asserts the rejection and its words). The patience
clock's budgets and cuts, and the reach into the plane in a namespace
(the compile's plane, the ship, the pair's wait and its removal), are
exercised by the plane's own compiles;
here the tests prove the words: `testerResultOf` strict over shapes,
`testerWords`, `testerFailures`, `verificationWords` (an account and
a setting's words waited for together read `compiled, waiting for
you: cernanto auth login acme/mail billing, cernanto config
acme/mail/tests folder=<value>`, and for the namespace `staging`
`compiled, waiting for you: cernanto auth login -n staging acme/mail
billing, cernanto config -n staging acme/mail/tests folder=<value>`),
and `pendingAskAccounts` over the faked auth (a
pending request of another agent is not counted, and the read
filtered by `agents` leaves it out), and a tester whose call settles
while the faked auth holds the account lookup returns its result at
once. ONE READ IS MADE OF THE LIVE PLANE, and it writes nothing:
`deployedEntries` asked for the namespace `cernanto` answers the
platform's own agents, every id it answers begins `cernanto/`, and
this module's own, `cernanto/compile/verify`, is among them; asked for
`default`, it answers the platform's agents beside that namespace's
own, and no id it answers begins `default/`; and asked for a namespace
the plane does not have, a name of the tests' own making, it fails for
good in the plane's own words, `no namespace "<the name>" on this
plane: cernanto namespace create <the name>`, a name that holds the
word `unavailable` (`unavailable-<the tests' own mark>`) among them.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
