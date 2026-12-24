# cernanto/controller/rollout

Type: module

Uses: cernanto/naming

Decide the life of the plane's versions. Given the agents record, what the
execution module runs and its settings, say which agents need a new version
and why, and what each new version is born with. Given an agent's entry and
its version, say what its launch carries. Given an agent's entry, say what
the agent's traces stand at. Given a pending
version's status, say whether it is active. Given a draining
version, say whether it may go. Say when the next of these rules
becomes due. Everything is handed in as arguments and every answer is
data; the reconcile module reads the world, asks here, and acts
through the execution module.

A runnable entry is every entry whose `type` is other than `interface`
or `module`, a service when it has no type; these rules are the
runnable entries'. THE HOST JOB'S ENTRY, `cernanto/host`, is adopted like
any runnable entry, and its adopted version stands as it is for the
life of the plane, whatever its package, its config, its composition,
its release or the traces set say by now, its status left as the plan
finds it. The
agents record, as this module reads it: `deleting?`,
`bindings?` (with an `accounts` map), `agents` entries `{agentId,
digest, type?, uses, usesContracts? (ids to sha256 hex pins),
implements? ([{id, contractHash}]), contract?, contractCompatibleWith?,
run? (absent reads as zero), form?, testOf?, target?, traces? (what a
person set for the agent's traces, read as AN ENTRY'S SETTING below),
composition? (the
modules pinned at the entry's ship), life?, lives? (the modules' lives
pinned with the composition)}` and `versions` entries `{agentId, version,
port, digest, status ('pending'|'active'|'draining'), config?,
worker?, run?, finished?, composition?, life?, lives?, release?,
slots?, traces?, moduleTraces? (what its launch carries of traces,
read as the same section says), createdAt}`, every other field carried
along. THE
LIFE: an agent runs under a life, the span of its deployment from its
admission to its delete, and a version runs under the life it was
born with and belongs to the entry of that life alone, whatever its
package: in every rule below, an agent's versions are those whose
`life` is the entry's, a version that names no life read as the
entry's. An entry waits for its life, given at its ship, before it needs a
version. The execution module's listing is `[{name, agentId, version, port, life?}]`,
and its settings carry its
release (when it pins one), the release's agents and its memory
budget. A version's status from the execution module says whether it exists,
its desired and ready copies and, for a worker's run that ended, an
`exitCode`; or it carries an issue (refused or unavailable) in their
place.

## The composition

A runnable entry's composition is a map of module agent ids to package
digests: THE PINNED ONE the entry carries as `composition`; an entry that
carries none is read as THE COMPUTED ONE, from the record's entries alone:
(1) Take each id in the
entry's `uses` whose entry is a module's, admitted when the entry's
`usesContracts[<id>]` equals the sha256 hex of that module's
`contract` text or is listed in its `contractCompatibleWith`. (2) For
each id in the entry's `uses` whose entry is an interface's and whose
pin the entry carries, take every module's entry whose `implements` carries
that interface at that `contractHash` and that stands in the entry's
own namespace or in `cernanto` (THE NAMESPACE of an entry is its whole
id's: an implementor of another namespace is linked into no agent
of this one, so a change in one namespace rolls nothing of another),
leaving out a verification pair's
entry, one that carries `form`: a module's test form is composed into the
tester whose `testOf` names it, through that tester's own `uses`, and
into no other agent, so a verify rolls none of the interface's
consumers. (3) Repeat the two steps over
every admitted module's own `uses` and `usesContracts` until nothing
is added, each module once, the entry itself left out. (4) Each admitted
module contributes its entry's `digest`; sort the keys. Beside it, THE
MODULE LIVES: each admitted module's entry's `life`, keyed the same way,
a module's entry with no life contributing none; an entry's pinned lives are
the `lives` it carries. A computed composition is UNSATISFIABLE when a
`uses` of the entry itself, or of a module admitted on the way, names
a module while the pin beside it is absent or matches neither that
module's contract nor its compatible list: the entry needs no version
(its current one keeps serving), and its id is answered among the
unsatisfiable, whatever it carries pinned. An id with no entry leaves
the composition as it is.
Export the computation as its own function.

## The traces

AN ENTRY'S SETTING is its `traces` when that is a word the entry may stand
at: `on`, `debug` or `off` for a runnable entry, `on` or `off` for a
module's entry. Anything else under that name is no setting and is read
as absent, whatever its kind: an agents record may hold what an older controller
carried along on a shipped entry, and a value this module cannot read
never stops a plan. A version is read the same way: its `traces`
when that is one of the three words, and of its `moduleTraces` the
entries that are `on` or `off`, anything else read as absent.

THE AGENTS KEPT ON are the runnable agents whose id is `cernanto/compile`
or `cernanto/llm` or begins `cernanto/decision/`, and the coding
assistant modules whose ids begin `cernanto/assistant/`. The plane
and the compile screen read their records back. Store their traces
unless a person has set them otherwise. WHAT AN AGENT'S TRACES STAND AT, given its entry and the
release's agents, is the first of these that holds: `debug` for an entry
of a verification pair, one whose `form` is `test` or `tester`; the
entry's setting when it has one; `on` for an agent among THE AGENTS
KEPT ON; `off` for an agent whose id is among the release's agents; `on`
for any other agent. Export it as its own function.

THE SETTING A LAUNCH CARRIES, for a runnable entry: none for an entry of a
verification pair, whose copies are traced in debug by their form;
else the entry's setting when it has one; else `on` for an agent among
THE AGENTS KEPT ON; else none. THE MODULES' SETTINGS of a composition:
each module id of the composition whose entry has a setting, mapped
to it. A module among THE AGENTS KEPT ON with no explicit setting
carries `on`. The same default applies in `tracesOf` for such a
module. An explicit `off` wins. Keep the keys sorted and omit the
map when empty.

## The plan

Given the agents record, the execution module's listing (absent when the execution module could
not answer it), the execution module's settings, the roll budget and the
moment, answer the plan: the compositions, the unsatisfiable agents, the
adoptions and the needs.

THE BINDINGS DIGEST is the sha256 hex of the JSON of the record's
`bindings.accounts` map with its keys sorted (an absent map hashing as
`{}`), absent when the record carries no `bindings`.

AN ADOPTION is a listed version whose agent has a runnable entry that
carries a life, whose listed life, when the listing names one, is the
entry's, whose port is no version entry's port for that agent, and
whose agent has no non-draining version entry at all. Its version
entry is `{agentId, version (one past the highest version of the agent's
version entries, of every life, 1 without one), port (the listed
port), digest (the agent's), status:
'pending', createdAt (the moment), composition (the agent's, when
non-empty), life (the agent's), lives (the agent's, when non-empty),
config (the bindings digest, when present), release (the settings'
release, when present)}`. With the listing absent, the adoptions are
empty.

A NEED is a runnable entry with a satisfiable composition and no
adoption whose agent has no non-draining version (the reason `new`)
or whose newest non-draining version (the highest `version`) differs
from the entry, the first difference in this order naming the reason: in
`digest` (`package`); in `config` against the bindings digest,
absent and absent being equal (`config`); in `run`, absent reading as
zero (`run`); in `traces` against THE SETTING A LAUNCH CARRIES for the
entry, absent and absent being equal (`traces`); in `composition` or in
`lives`, absent reading as the empty map, or in `moduleTraces` against
THE MODULES' SETTINGS of the entry's composition, absent reading as the
empty map (`composition`); or, for an agent among the release's agents while the
settings name a release, in `release` against that release (`release`).
THE PACING: answer every `new`, `package`, `config`, `run` and `traces`
need; of
the `composition` needs at most the budget, the oldest newest-version
first (by `createdAt`, then by agent id); of the `release` needs one,
chosen the same way. A need carries the agent id, the reason, the
composition and the newest non-draining version when there is one.
An agents record marked `deleting` answers empty adoptions and empty needs.

## The agents record after planning

Given the agents record as it stands, the listing, the settings, the moment and
the ports allocated, one per needed agent id, answer the record
rewritten, the adopted versions, the planned versions each with
its need, and whether anything changed. First append the adoptions of
this record. Then, for each allocated port whose agent, in this record, is
a runnable entry that was not adopted and needs a version by the rule
above (the pacing aside), append a version: for a service or a
worker, mark its every non-draining version `draining` first (the
replacement); the version is `{agentId, version (one past the highest version
of the agent's version entries, of every life), port, digest (the
agent's), status: 'pending',
worker: true (for a worker), run (the agent's, when above zero),
composition (when non-empty), config (the bindings digest, when
present), createdAt (the moment), release (the settings' release, when
present), slots (1 for a service or a worker, and none for a task
or a job, whose copy takes every call it is sent),
life (the agent's), lives (the agent's, when non-empty), traces (THE
SETTING A LAUNCH CARRIES for the entry, when there is one), moduleTraces
(THE MODULES' SETTINGS of the composition, when there are any)}`, its
keys in that
order. Then mark `draining` every non-draining version whose agent
has no entry, whose entry is no runnable entry, or whose `life` is
another than its entry's. On an agents record marked `deleting`, the
rewrite's one change is marking every non-draining version
`draining`. For a `composition` need, the planned version's CHANGED
MODULE IDS are the keys whose digest differs between the previous
version's composition (the empty map without one) and the new one,
with the ids whose setting differs between the previous version's
`moduleTraces` (the empty map without one) and the new one, each id
once, sorted.

A TASK OR A JOB ROLLS WITH OVERLAP: the new version is appended
beside the one it has, and the older one's copies are closed once the
new one serves, each leaving when it holds nothing.
A SERVICE OR A WORKER ROLLS BY REPLACEMENT, its older versions marked
draining as above, so their copies are closed before the new
version's copy starts.

## The launch

Given an agent's entry, one of its versions and the settings' release, answer
the launch facts: the agent id, `version`, `port`, `digest`,
`composition` (the empty map when absent), `life` and `lives` when the
version carries them, the type (`service` when
the entry has none), for a worker `run` (the version's, zero when
absent), `slots` when the version carries it, `traces` and
`moduleTraces` when the version carries them, and `form`,
`testOf` and `target` when the entry carries them (the pair's canonical
agent, which both forms state on their calls). When the version carries no
`release` and the settings name no release, answer instead that the
execution module names no release.

## The gate

Given a pending version's status and whether its agent is a worker,
say whether it is GATED: the status carries no issue and reports it
exists with at least one ready copy, or, for a worker, carries an
`exitCode`. A worker whose status carries an `exitCode` is also
FINISHED.

## Ready to go

Given a draining version, the record's versions and its status
(absent when it was not read), say whether it is ready to go. A
VERSION NOTHING REPLACES GOES AT ONCE: when the record holds no version
of the agent with a higher `version` under the same life, active or
pending, the version is ready to go, its agent being deleted or running
no process any more, and its copies are stopped. A VERSION THAT IS
BEING REPLACED GOES WHEN ITS COPIES HAVE LEFT: else it is ready to go
when the status carries no issue and reads it absent or with an empty
`list`, every copy of it having left for good. A copy that is closed
and still finishes what it holds keeps its version, whether the
version that replaces it serves already or is still starting.

## The listed versions no entry names

Given the listing (absent reading as empty), the agents record after planning
and the adopted versions, answer every listed version that was
not adopted, whose port is no version entry's for its agent, while
the agent has a non-draining version entry; each with the agent's
newest non-draining version.

## The due moments

Given the record's versions after the pass, the moment and the
pending versions this process has already noted as waiting, answer
the moments: for each pending version, the moment it has been
pending two minutes, when it is younger than that and not yet noted.
A version whose `createdAt` does not read as a moment has no
moment.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
