# Compile Membership

Type: module

Uses:
- cernanto/compile/plan
- cernanto/compile/grammar
- cernanto/compile/test-phase
- cernanto/compile/judge
- cernanto/compile/package
- cernanto/compile/verify
- cernanto/compile/contract
- cernanto/compile/lanes
- cernanto/controller
- cernanto/config
- npm:fs-extra

Know what a compile is made of before anything compiles: the agents'
entries and the texts they carry, the packages held from the tree, the
foreign packages placed as sources, the ladder that resolves every granted id the workspace does
not hold, the entries served as they are, the type and the module links
of an id, and the ladders that
answer an agent's previous contract, its saved tests and its previous
pins. The compile front (the compile agent, which links this module)
hands in the compile's request, its settings and its work folders,
keeps what this module holds for the compile (THE MEMBERSHIP: the entries
by id, the texts, the held packages, the remembered contracts and
types), and narrates through its
own progress; the notes this module has to say are answered as text
for the compile agent to record. Every path handed in and answered is
absolute. The shapes its functions take and answer (the compile's
settings and folders, THE MEMBERSHIP, an entry, a held package, a
reading, a dependency entry, the pins) are declared in its own
contract, whatever module they came from.

THE COMPILE'S NAMESPACE is kept on THE MEMBERSHIP from its making: the
making takes it, `default` when absent, and every reach of this module
into the plane names it. The ids this module reads, holds and answers
are the workspace's, an agent's id as its source and its package carry
it. Every function of the verify module that takes a namespace is
handed the membership's (the deployed entries, the running contract),
so the entries read are the compile's plane, the namespace's own agents
and the platform's, each id as the workspace writes it; and a registry
need lands in the compile's namespace.

## The entries and the texts

THE DEPLOYED ENTRIES are read at the start of every compile through the
verify module's deployed entries. A read that fails for a passing
reason reads as no entries, so a plane whose controller is mid-change
still compiles its own agents; A REFUSAL IN THE PLANE'S OWN WORDS, a
failure of the kind `terminal` (a namespace the plane does not have
among them), IS THE COMPILE'S FAILURE ITSELF, thrown in those words
before anything more is read, planned or written, never read as a
plane with no agents. Each entry read carries its id, type, `contract` text, `implements` entries, `uses`,
`digest`, `testerDigest`, `verified` time, `verifiedMocks` from
the same stamp when present and
`contractCompatibleWith`. THE DEPLOYED TEXTS are the entries that carry a
contract, by id, each with its type, the interface ids its
`implements` stamps name and its digest when it has one (the
package the plane runs for it). A compile may grant any deployed
agent; a package held in the workspace for an id stands as the
contract of that id before the plane's entry does (THE TREE PACKAGES,
below), so a workspace that holds a package for every agent it grants
compiles whatever the plane's entries say: the tree is the truth for a
compile of the plane's own sources, and a plane whose controller is
mid-change still compiles its own agents. The deployed agents are the
entries' ids with their `uses`; the deployed modules are the entries of
`type: 'module'`; THE DEPLOYED IMPLEMENTORS of an interface id are the
deployed entries whose `implements` stamps name it, sorted, every
interface any entry's stamps name, whether or not the workspace
implements it, each to those entries' ids sorted (nothing when no entries
were read): what the plan and every sub-plan are handed.

A DEPLOYED MODULE IS READ AS A PACKAGE, like every deployed agent:
its contract and its facts out of the package the store holds by the
entry's digest (THE DEPLOYED TEXTS). A compile holds no module's
directory and runs no materialize: a linked module's code reaches its
consumers on the plane, where the runtime materializes the consumer's
package with the module composed in.

## The tree packages

THE TREE PACKAGES: the request's `packages` (for each id, the digest
of the `.cern` package beside the agent's source in the workspace, which
the client put into the plane store before submitting) are HELD BY ID
AS DIGESTS, and a package is fetched and read ONLY FOR AN ID IN THE
COMPILE'S SCOPE: every id the plan module's compile scope answers (the
targets closed downwards over their workspace dependencies, and the
consumers the plan recompiles; a target's workspace dependency is in
the scope and its package is read, so a dependency with no entry on the
plane ships from the tree in place of a session), EVERY ID THE PLAN
BRINGS BESIDE THEM (the plan module's plan over those ids, handed the
deployed implementors and THE PLANE'S DEFAULTS: an implementor the plan brings for a consumer's
live tests, and what it uses in the workspace, is this compile's to
compile or to land like a target's dependency, so one whose package is
current for its source lands from the tree in place of a session; a
plan that finds a cycle brings none), and a module linked
into one of those, transitively (a link followed for a workspace
source's agent grants and a held module's uses, to an id that is a
module or that nothing knows yet); the reads happen once the scope is
known, the targets first, in sorted order per round of the walk, and
every other named package stays in the store unread. For an id in the
scope: the store fetch of the digest into `<work>/inputs/tree/<id
dashed>.cern` (a store that does not hold it, or a fetch that fails,
notes (`prepare`) `<id>: the package named for it is not in the plane
store; compiling without it` and holds nothing); the package module's
package reader into `<work>/inputs/tree/<id dashed>/` (a read that
fails notes `<id>: the package beside it does not read back (<why>);
compiling without it`, and one the reader answers nothing for notes
`<id>: the package beside it does not read back (it is not a
package); compiling without it`, each holding nothing); a package
whose `name` is not the id fails THAT AGENT before anything else, with
zero attempts, `the package beside <id> names <name>; a rename is a
new agent: move the package with the source, or remove it and
recompile`, a failure this module remembers for the id and the
compile agent reports when the agent's turn comes. Otherwise the package
carries no digest: nothing is put into the store at the read, and
it is HELD by id with the reader's whole answer (its `previous`, its
`deployedTests`, its digests, its stamp and the tester digest the
stamp names, its license, copyright and publisher, its uses with each
entry, its contract hash per use, its interface stamps, its compatible
contracts, its lock paths, its source, its granted files'
folder, its documents). Note (`prepare`) `<id>: the package in the
tree (<the content digest's first 10 characters after "sha256:">)`.
Its projection as the entry (below) is `{agentId, digest: '', type,
contract (the package's text), sourceHash, uses (the ids), usesContracts
(each use's contractHash), implements (the interface entries),
contractCompatibleWith, verified (the package's stamp's `at`),
verifiedMocks (that stamp's `mocks`, only when present),
package: {digest, version, contentDigest}}`, with no digest and no
testerDigest, EXCEPT when the plane's entry for the id RUNS THE
PACKAGE'S CONTENT: its `digest` equals the held package's digest, or
the package its `digest` names (fetched from the store into
`<work>/inputs/entries/` and read by the package module's package
reader; one that is no package runs other content) carries the held
package's content digest: then the plane's entry stands unprojected
(that content already runs on this plane: the disposition answers
`current on the plane`), and the held package serves only the read of
its tests and code. THE ENTRY OF AN AGENT, wherever the compile reads an
agent's OWN entry (the code's origin and the previous compile, the
previous contract, the saved tests and tester digest, the verified
stamp): the held package projected as an entry
when one is held for the id, else the plane's entry. The tree wins over
the plane's agents: a held package seeds the compile even when the plane's entry
is newer. The agents' entries keep every other role (served entries, the
membership ladder, the cascade's deployed agents, the implementor
preflight): a package alone passes for no deployment.

## The workspace

THE WORKSPACE: THE FOREIGN SOURCES join first (below), then every
candidate the plan module's scan finds is parsed through the grammar
as uploaded (the parse answers the kind: the source's `Type:` line,
else a task); the parsed candidates (each source in the plan module's
parsed shape, member for member, its `implements` always a list and
its Tests grants under `grants` beside `uses`) are written to `<compile root>/inputs/plan/parsed.json` and
resolved through the plan module into `workspace.json` beside it, the
workspace the compile reads. Parse failures are kept for the gates.
THE FOREIGN SOURCES: for each id of the request's `packages` that no
workspace source claims, in sorted order, the package is fetched and
read as THE TREE PACKAGES reads one and joins the workspace: its
source is written as the id's source (the source file `<leaf>.cern.md`,
the leaf the id's last part, under the folder its earlier parts name,
with the line `Type: <the manifest's type>` placed after
that source's first line when it states no `Type:` line and
the manifest's type is not a task, since the kind is the source's own
to state; so the plan orders it, the compile derives it before its
consumers, and the ladder has nothing to resolve for it), and its
granted files (the reader's
`assets/`, each under its own name) are placed at the paths
that source's grants name (a `file:` grant's path relative to the source,
or from the agents root under `/`; a folder grant's contents under it;
an implemented document's path the same way; a file no grant names
stays unplaced); note (`plan`) `<id>: using the package in the tree`;
it is a target only when named. The asks of the free candidates run at the same time.

THE PLANE'S DEFAULTS are read with the workspace, once it is resolved
and before its scope is taken: for each interface id of the workspace
that another workspace source implements, in sorted order, the
implementor the plane gives a consumer that names none is asked of
the configuration (`defaultOf`, the interface id and the compile's
namespace), and an answer that names one is kept on the membership as
its `defaults`, the interface id to that id as the plane wrote it; an
interface the plane names none for has no entry there. They decide
which implementor of the workspace a plan brings, so every plan over
this membership is handed them: the one THE COMPILE'S SCOPE takes
here, and the ones the compile makes of it after.

THE REGISTRY NEEDS are landed with the workspace, once it is resolved,
FOR THE COMPILE'S SCOPE ALONE (the scope THE TREE PACKAGES reads, from
the request's targets and cascade): A SOURCE THE COMPILE DOES NOT
TOUCH BRINGS NOTHING TO THE PLANE. The needs are every id an agent of
the scope grants (its `Uses` and its Tests section's) that is not a
workspace agent, every `Implements` interface id of such an agent not
in the workspace (an entry starting with `openapi:` is a document, not
an id, and stays out), and, for a source of the type `loop` among
them, `cernanto/loop`, the module that runs a loop, when the workspace
does not hold it (the type's word names it, and no `Uses` line does);
an id a package is held for is no need (THE FOREIGN SOURCES put it in
the workspace); the ids sorted. The agents' entries are read once; for
each need, in order, that no entry carries, ask the controller to land
it from the registry in the compile's namespace, `land(0, <the
reference>, undefined, true, undefined, <the namespace>)`, the
reference the id alone, or the id, `@` and the grant's pin when the
grant carries one (the first grant of the scope that carries a pin
deciding); a landing that answers notes (`plan`, the id its subject)
`<id>: not in the workspace; installed from the registry at <the
landed version, "unknown" when the landing names none>`; a landing
refused notes `<id>: not in the registry (<the refusal's first
line>)` and the id is left to the ladder as it is (a retryable or
target-unavailable failure propagates); the landings run one after
another, and their notes are answered after the workspace's own.

THE READING NOTES of an agent, answered as the lines the compile agent
records (`plan` notes whose subject is the agent's id) once the
agent's code's origin is decided and is not current, say what the compile
read from the source's labels, so its author sees what was understood
before anything is written, as THE WORKSPACE recorded them when it
took the source in (this function reads no file again). The notes, in
this order: `reads a <type>, from the Type: label` when the source
writes a `Type:` line, and `reads a task` when it writes none (the
article is `an` before `interface`: `reads an interface, from the Type:
label`); `reads Uses: <the entries joined by ", ">` when the
head grants any (the labels' entries as written: an agent's path with
its `@<pin>` when one, `npm:<package>` with its pin, `mcp:<server>`,
`openapi:<url>`, `file:<path>`), a local server's entry (`mcp:` and a
command) followed by ` (the module <name>)`, the lanes module's name
for its command, so the author sees the module the code imports;
`reads Implements: <the entries>` when any; `reads License:
<license>` and `reads Copyright: <the entries joined by "; ">` when
the source labels them; and, when the source has a Tests section whose
labels use or mock anything, `reads the tests` followed by `; Uses:
<the entries>` when the tests use any and by `; Mocks: <the entries>`
when they mock any.

A LOOP'S NOTES. For a source of the type `loop` the first note reads
`reads a loop, from the Type: label: nothing is compiled; at each call
the coding assistant is given this source's sentences and chooses its
steps among what it uses`, and the note of the tests, whatever the
section's labels say, reads `the Tests section is kept and not run: a
loop agent's tests are not run yet` and is said whenever the source
has a Tests section. After the note of the Uses line come, in the
order of its entries: for each granted server `uses the server <the
entry as the Uses note writes it> as a loop's tool: a model drives it,
so a server that opens addresses or reads files opens this machine to
it`; for `cernanto/search`, `uses cernanto/search: this loop reads the
web, with the coding assistant's own web tools`; and for
`cernanto/llm` and for `cernanto/decision`, `uses <the agent>: not a
tool of a loop, whose own model judges`.

## The ladder

THE MEMBERSHIP LADDER resolves every id a workspace source grants (its
`Uses` and its Tests section's) that is not a workspace agent, plus
every `Implements` interface id not in the workspace (an entry
starting with `openapi:` is a document, not an id, and stays out),
plus, for a source of the type `loop`, `cernanto/loop`, the module
that runs a loop, when the workspace does not hold it (the type's
word names it, and no `Uses` line does), in
a queue (ids sorted at the start; a resolved MODULE's own uses join
the queue the same way, so the whole closure the consumer composes is
held). THE LADDER LANDS NOTHING: what the compile needs of the registry
was landed with the workspace (THE REGISTRY NEEDS), and an id that only
a source outside the compile's scope grants is resolved from what the
plane holds already, or stays unresolved. The agents' entries and the
deployed texts are read again before the ladder, so what was landed is
among them. Then for each id, in order (a package held for the
id is out of the ladder's reach: THE FOREIGN SOURCES put it in the
workspace):
1. THE DEPLOYED ENTRY: the plane's entry of the id when it carries a
   contract. Its type is the entry's `type` read as a compile type (any
   of the six agent types; absent or unrecognized is a service). For
   an interface or module entry with a digest, the store fetch of
   the digest into `<compile root>/deployed/<id dashed>.cern`, read
   by the package module's package reader for ITS FACTS (its type,
   uses, contract and source; the family Tests section an
   interface's source carries, parsed by the grammar, the kind the
   manifest's); a module's uses join the queue. A module entry with no digest, or
   whose bytes the store cannot answer, is NOT resolved: note (`plan`)
   `<id>: deployed as a module, but its bytes could not be read from
   the store`, next id. Otherwise the entry's contract (the facts' when the package
   carries one; REMOTE CONTRACTS remember it by id), type (the facts'
   when the package states one; INSTALLED TYPES) and digest
   (INSTALLED DIGESTS) are remembered, an interface's family Tests
   section read from its package's source when any (THE FAMILY TESTS, by
   interface id); note `<id>: not in the workspace; using its deployed
   entry (<type>)`. Resolved.
2. THE RUNNING CONTRACT: the previous-contract ladder of the id, when
   it answers (a failure answering nothing): the contract remembered;
   note `<id>: not in the workspace; using the running contract`.
An id no rung answers stays unresolved (the source gates name it); the
ids resolved are answered for the gates as the remote agents.

THE TYPE of an id: its workspace source's type, else its installed type,
else its deployed text's type, else `service`, A LOOP ANSWERING `task`
wherever it is read from (a loop agent is a task on the plane and to
every agent that uses it, and no package pins a dependency of the type
`loop`); the ladder answers the
same before and after this compile records a compiled contract for
the id, since a recorded contract moves THE CONTRACT MAPS alone
(below). THE DIRECT MODULE LINKS
of an id: for a workspace source, its module grants, with
`cernanto/loop` among them for a source of the type `loop`, plus, for each
granted interface, the deployed implementors of that interface other
than the id itself (no repeats); for an id with a held package or a deployed package read, that
package's manifest: its `uses` that are modules plus its `links` (no
repeats; an unreadable manifest gives none); else none. THE
MODULE CLOSURE of a list of ids is the flattened breadth-first walk
over the direct links.

SERVED ENTRIES. A source hash alone cannot prove that a dependency's
files or inherited tests still match. Leave an agent to the ordinary
target checks whenever its source or Tests grant a file, it implements
a local OpenAPI document, or it implements an interface. Those checks
can still return current. Apply this before serving any entry, even
when no package is held in the tree. Its consumers must wait for it
under the same dependency rule as any other unserved entry.

For the remaining entries (skipped when no entries were read; a recompile skips nothing
here, its flag reaching the named targets alone): over the ids handed
in, in their order, a non-target workspace agent with a source is SERVED
from its deployed entry when the entry carries a contract and a source hash
equal to the sha256 of the source file's text, its type read as above
equals the source's type (a source of the type `loop` reading `task`
here too), no package held from the tree for the id
carries another contract or other content (a tree package current
for its source whose contract, or whose content digest against the
entry's digest, differs from the entry's is newer than the entry, an
earlier compile's unshipped work, and the agent is compiled or landed
from it, current from the tree, rather than served from the entry; the
entry's package is never handed back over it), and every workspace
dependency of the
agent (the plan module's dependencies over the shape) is served too;
a served MODULE's contract and facts are read from its package (the
store fetch of the entry's digest into `<compile root>/deployed/<id
dashed>.cern`; a module the store cannot answer is compiled instead).
A served agent's contract joins the contract maps.

## The ladders of an agent's past

THE PREVIOUS CONTRACT of an agent, read on demand: the request's
supplied contract, marked given; else the held package's contract
with the package's source identity, when one is held for the id; else
the running contract through the verify module (a read that fails
answering nothing); else the saved tester's contract through the
package module. THE SAVED TESTER is resolved DOWN THE SAME LADDER,
read once per agent for the ladder and the test phase alike: a held
package's `deployedTests` (already read; handed to the test phase as
`previousTests`) when one is held for the id and carries tests, else
the target entry's testerDigest: the package fetched from the store by
that digest into `<work>/inputs/packages/<the digest sanitized>.cern`,
read by the package module's package reader into
`<work>/inputs/tests/<id dashed>-package` for its `deployedTests` and
its contract and handed to the test phase as `previousTests` the same
way (the tree's package carries the tests the plane certified with it,
so a lab whose entry is gone reuses them); a store that holds none, a
read that fails or a package without tests answers no tester. The
returned source identity is kept; an unavailable read supplies no
contract.

Recover the text of the previous Tests section when the saved
tester has only its `testsSectionHash`. Use one rule for both
rungs, before caching the saved tester. Read `packageSourcePath`
of the very package that supplied the tests and parse that text
unchanged with the grammar. Never insert a Type label or edit the
package text. Reconstruct the effective Tests section using the test
phase's `describeTester`, the same AI closure as the current
target (use the existing workspace directly, false without one)
and the Tests of
the interfaces that source implements, in order, from the workspace
first and otherwise the remembered family Tests, as the target does.
When the section exists and its hex SHA256 equals the saved hash,
supply it as `previousTests.testsSection`. Never substitute the
current target source. If the old source cannot be read, parsed or
matched, keep the saved tests and hash as they are. A missing hash
gives no evidence to recover. Leave existing text untouched.

THE PREVIOUS PINS of an agent are the `lock` object of its previous
compile, read down a ladder that stops at the first rung answering
pins: the `lock` of a `provenance.json` among the request's given
files for the agent, read as JSON (a given compile keeps the pins its
bytes were certified with); then the held package's `previous.lock`
when the target holds one (THE TREE PACKAGES); then the
`previous.lock` the package module's package reader answers over the
deployed entry's digest fetched from the store when the entry carries one.
Given files without a provenance among them, a file or a fetch that
is absent or fails to read, or a provenance without pins, answer
nothing at their rung and the ladder goes on; a ladder that answers
nothing answers nothing (a failure of the read, a cancellation and a
classified failure aside, is the same).

THE DEPENDENCIES of a target resolve from this compile's agents (the
contracts recorded as they compile), the held packages, the deployed texts and the
remembered remote contracts, in that order, the whole module closure
(the directly granted modules and their descendants) and the scanned
implementors included: each entry its id, its directory (empty for a
contract-only dependency), the file holding its contract when one is
known (written under the target's inputs as `inputs/contracts/<id
dashed>.d.ts`), its type and its marks. An implemented interface the
target does not grant contributes its types alone; a scanned
implementor links without granting an import; an implemented openapi
document is an anchor and a coverage contract, with no dependency
module of its own. EVERY DEPENDENCY IS HANDED BY ITS CONTRACT, a module like a wire
agent: the text the contract maps hold for it (a module compiled in
this run records its contract there), inline and with no directory,
whether it is a workspace agent, served, current, refreshed, deployed
or known by a remembered remote contract; the registry mark goes to
registry modules alone (as the plan module's registry rule reads it);
the code workspace and the tester workspace get the same resolution,
so every granted contract type is importable in both.

THE CONTRACT MAPS name every agent or interface a target's Uses,
Implements and Tests section name, and `cernanto/loop` for a target
of the type `loop`, each with its type and its
contract when one is known: this compile's agents as they were
compiled (THE MAPS FOLLOW THE COMPILE: a module's or an interface's
contract as this compile wrote it replaces the agent's entry, its
text, its hash and its type, so every target still to compile
resolves, type-checks against and pins the contract this compile
produced, rather than the tree package's), the held packages, the
deployed texts and the remembered remote contracts, in that order.

## Tests

Uses: npm:fs-extra

Over a workspace of the tests' own under a folder of their own,
written with the granted file package: the
type of an id falls from the workspace source to the deployed text to
`service`; the direct module links and the closure follow a workspace
source's module grants and a granted interface's deployed implementors
without repeats;
the reading notes of a loop that grants a server and `cernanto/llm`
say the loop's first line, the server's line and `uses cernanto/llm:
not a tool of a loop, whose own model judges`;
the reading notes say `reads a service, from the Type: label` for a
source with a `Type:` line, `reads Uses: ...` with a local mcp server's
module name, and `reads a task` for a source that states no kind; a
foreign package whose source states no kind joins the workspace as
a source with the `Type:` line its manifest's kind writes. Loading the
entries of a membership made for a namespace the plane does not have,
a name of the tests' own making, fails for good in the plane's own
words, `no namespace "<the name>" on this plane: cernanto namespace
create <the name>`. The rest of the entries, the packages and the
ladder are proven by the compile agent's own compiles.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
