# cernanto/controller/install

Type: module

Uses: cernanto/config, cernanto/packages, cernanto/controller/admission, cernanto/controller/state, cernanto/controller/streams, cernanto/controller/execution, cernanto/controller/rollout

Install agents on the plane. `ship` takes certified entries, admits them
and merges them into the agents record. `land` takes a package the plane
holds, or one the registry serves, and lands it together with the
packages it needs. `agentStart` runs an agent's program again,
`agentStartAlone` starts a module by itself, `agentTraces` sets what
an agent's traces stand at,
`agentDelete` removes an agent, `upgrade` and `drainHost` carry
the plane's own words to its machines. Refuse what does not fit, in plain
words. Note every write on the plane's timeline, through the state
module.

## Ship

`ship {protocol, op, agents}` answers `{protocol: 0, digests, agents}`: `digests` every agent
id on the merged record mapped to its package's digest, `agents` the record's
entry count. Mutate the agents record (the state module's record `agents`):
inside each attempt, on the text that attempt read, ask the packages agent
(cernanto/packages) which of the entries' digests and tester digests
it holds (the
manifest is the package's existence), never carried from an earlier
attempt or from before the mutation, since a package the record stopped
naming leaves the packages agent under a claim that changes the record; the
admission module admits the entries on that text and those holdings or
the ship is refused in its words, and the admitted entries merge. Each named agent's entry replaces its
predecessor wholesale, keeping the predecessor's `life`, its `run`
where the shipped entry carries none (the count of the starts a person
asked is the agent's, whatever lands over it, so a package landed
again as it is starts nothing again) and, of the
predecessor's `traces`, a word the new entry may be set to and nothing
else, by WHAT AN ENTRY MAY BE SET TO below: `debug` is dropped once the
agent is a module, any word once the entry is an interface's, a
verification pair's or the host job's, and whatever is none of the
three words, which an older controller may have carried along (a
shipped entry's own `traces` is dropped: the setting is `agentTraces`'
alone to write), and every
unnamed entry and every version stay as they are. THE LIVES, asked
inside each attempt of the mutation once the refusal NO ENTRY IS REMOVED
FROM UNDER ITS USERS below was judged on that attempt's merged entries
(a ship it refuses asks no life), against the agents record that attempt
read and never carried from an earlier attempt or from before the
mutation: an agent runs under a life, one span of its deployment that
every later ship keeps; a shipped entry new to that record, a shipped entry
whose predecessor carries no `life` or one that record's `ending` list
names for its agent id, and a module's entry of that record with no `life`
are each given the life the execution module's `life` answers in that
attempt, with the agent id and the lives that `ending` list names for
that id, which is the life the name stands under then (a life a
delete ended, and whose removal finished, is never answered again); a
life that cannot be had fails the ship in that module's words; a
merged entry drops
`previousDigest`; an omitted `testerDigest` keeps the replaced
entry's for every type but a worker and an interface; an agents record marked
deleting is revived, the marker cleared. THE STANDALONE ENTRIES FOLLOW
THEIR MODULES, in the same mutation, before the compositions are
pinned: a standalone entry of the merged record (one whose `form` is
`standalone`) whose `target` is no module's entry there, or is a module's
entry that carries `form` or carries no `contract` (a module is linked
by its contract, so none can run one that has none), is removed, its
`{agentId, life}` added to the `ending` list when it carries a life;
every other standalone entry
takes its target entry's `digest` and, as its `usesContracts`, the
target's id mapped to the sha256 hex of the target entry's `contract`
text, written where
they differ. A standalone agent has no code of its own, so it fits
its module as the module stands, whatever the module's contract
became. NO ENTRY IS REMOVED FROM UNDER ITS USERS, by a ship as by a
delete: when entries that stay on the merged record name in their
`uses` a standalone entry this rule would remove, the ship is refused
before any life is asked and nothing is written, `"<the standalone id>" is "<its target>"
started by itself, and <those entries' ids, sorted, joined ", "> use it;
this deploy would remove it: remove them first, or delete it all the
same (cernanto delete <the standalone id> --force)`. THE COMPOSITIONS
PINNED, in
the same mutation: every runnable entry of the merged record (a service,
a task, a job, a worker) gets as its `composition` and its `lives` the
composition and the module lives the rollout module computes for it
from the record as it now stands, written where they differ from what
the entry carried (an empty one written as none, an entry whose computed
composition is unsatisfiable left as it was). Then make, through the
streams module, the lane of every
merged entry whose type is `task`, `job`, `worker` or absent; a lane
that cannot be made fails the ship in the module's words. Note
`agents-shipped`, the subject the shipped ids joined `, ` and the
message `shipped <count> agent(s); the plane carries <the record's entry
count>`.

## Land

`land {protocol, target?, targets?, noDeps?, installed?}` answers
`{landed, resolved, warnings}`, the lists in landing order: `landed` the
given packages as `{agentId, version, digest}`, `resolved` the packages
the registry supplied, each with `neededBy`, and `warnings` the lines
below. THE TARGETS are `targets`, a list of one or more, else the one
`target`; refuse a call that names neither or both: `land names its
targets as one target or a list of targets`. Several targets land as one
landing: one closure over all of them, one admission, one ship. Refuse a
protocol other than `0`: `protocol <protocol> is not the wire major 0
this plane speaks`.

A TARGET is a digest, `sha256:` and sixty-four lowercase hex
characters, naming a package the packages agent holds; or A REGISTRY
REFERENCE, an agent id (segments of letters, digits, dots, underscores
and dashes, each starting with a letter or a digit, joined by `/`),
alone or followed by `@` and `x.y.z`, `^x.y.z`, `~x.y.z` or `latest`.
Refuse anything else: `target "<target>" is neither sha256: and
sixty-four lowercase hex characters nor a registry reference (an agent
id does not read as one)`, or the same sentence ending `(the range
must be x.y.z, ^x.y.z, ~x.y.z or latest)`. Resolve a reference through
the index like a need: the fitting versions are those not yanked that
the range admits (`^` the same major at or above, `~` the same major
and minor at or above, a bare version itself alone, `latest` or no
range every version), the highest winning. Refuse a reference with no
document or no fitting version: `<target>: the registry has no fitting
version`. A document carrying `deprecated` adds the warning `<id> is
deprecated: <its message>`. The given package is a third party's when
`installed` says so; a package a reference names is a third party's
whatever `installed` says.

THE PACKAGE. Its manifest is its `cernanto.json` entry in the packages agent's keeping,
read at the same time as its `contract.d.ts` entry. Refuse a package
the packages agent does not hold, or one without the manifest entry: `<digest>
is not a package the plane holds; upload it first`; and an entry that
does not read as a manifest: `<digest> carries a manifest that does
not read as one`. Read the manifest for `name`, `version`, `type`,
`description`,
`functions`, `uses` (id to `{contractHash?}`), `implements` (`[{id,
contractHash?}]`), `sourceHash`, `contractHash`, `contractCompatibleWith`,
`publisher`, `tests`, `contentDigest` and `provenance`
(`verified`, `assistant {name, cli?, model?, effort?}`, `cernanto`,
`doctrine` or `doctrineVersion`, `amendedFrom`, `amendDepth`). Its
contract is the `contract.d.ts` entry when the manifest carries a
`contractHash`. Its IDENTITY is `sha256:` and the sha256 hex of the
manifest entry's text.

THE CLOSURE. A package's needs are every key of its `uses` with that
entry's `contractHash`, and every `implements` stamp carrying a
`contractHash` whose id does not start with `openapi:`. Starting from the
given packages, resolve every need that is neither in the closure, nor
deployed, nor tried before, through THE INDEX: `GET
<base>/index/v1/<id>.json`, the base `registry-index` read through the
configuration agent once per landing (`https://packages.cernanto.com`
when unset or empty, trailing slashes dropped). A 5xx answer is a
retryable failure `the registry index answered <status> for <url>`. Any
other non-2xx answer, or a body that is not an index document
(`versions` entries of `version`, `packageDigest`, `url`, `contractHash?`,
`contractCompatibleWith?` and `yanked?`, beside `deprecated?`), reads as
no document. The fitting versions are those not yanked whose
`contractHash` equals the wanted hash or whose compatible list holds it
(every version when no hash is wanted); the highest by numeric triplet
wins. Fetch its blob at `<base><url>` (a `/` put between when the url
lacks one): a 5xx is a retryable failure `the registry answered <status>
for <the blob's whole url>`, and another non-2xx is refused
`<id>@<version>: the registry answered <status> for <the blob's whole
url>`. When the packages agent holds no package under the sha256 of the bytes,
put the blob into the packages agent's keeping under it. Then read its manifest as above;
its identity must equal the index entry's `packageDigest`, else remove the blob
from the packages agent and refuse the landing `<id>@<version>: the registry's
bytes do not match the index`. A resolved package's own needs are
resolved the same way. A need with no document or no fitting version is
unresolved: without `noDeps` refuse the landing `<the unresolved ids,
sorted, joined ", "> <is|are> needed and not deployed, and the registry
has no fitting version`; with `noDeps` add the warning `<id> is needed
and not deployed; install it too` for each.

THE ADMISSION. The admission module decides over the closure against
the deployed entries, in its words. A package whose deployed entry has the
same id and the same standing (both a third party's, the entry carrying
the package mark, or both the author's own, the entry carrying none) is
the same agent landing again: when the running entry's `digest` is
this package's digest, or the package it names carries this package's
`contentDigest` in its manifest and the same pins (the same uses, each
at the same contract hash), the entry keeps the running digest. A
package whose pins moved lands as itself, its content the same or not.

THE ENTRIES, one per package in landing order (a package before the
packages that need it), the keys in this order, each optional one
present under its condition: `agentId` the manifest's `name`;
`digest` the digest, or the running one above; `testerDigest` the
same digest, when the manifest carries `tests`; `functions` the
manifest's, none when absent; `uses` the keys of the manifest's
`uses`, sorted; `type` when the manifest's is `worker`, `task`, `job`,
`interface` or `module`; `description` the manifest's, a text, when it
carries one; `implements` every stamp carrying a
`contractHash`, as `{id, contractHash}`, when any; `contractCompatibleWith`
when non-empty; `contract` the contract entry, when the manifest
carries a `contractHash`; `sourceHash` when present; `usesContracts` each
use's `contractHash`, when any; `verified`
the manifest's `provenance.verified`, when present; `package`
`{version, publisher?, digest}`, THE PACKAGE MARK, for a package that
is a third party's, `digest` the package's own digest in the packages agent's keeping
(`sha256:` and the hex of its bytes, whatever digest the entry keeps);
`compiled` `{assistant: {name, cli?, model?, effort?},
cernanto?, doctrine? (the manifest's `doctrine`, else its
`doctrineVersion`), amendedFrom?, amendDepth?}`, when any is recorded.
Then one `ship` of every entry.

## The release's landing

`landRelease {}` lands the packages of the release every host of the
plane runs. THE RELEASE is the release the execution module's settings
report, the one every host runs, so a release lands once its last host
runs it. With none reported, or the release `0.0.0` (a repository tree,
whose dev verb lands the tree's packages itself), there is no release
to land: answer `{landed: [], skipped: <the reason>}` and leave the
plane as it is. A release the execution module reports as deployed is
landed already: answer `{landed: []}` and leave the plane as it is.
THE RELEASE FOLDER is where that release lies on this machine. THE
MARK, the file `materialized.json` in this copy's working folder, read
with the file system's own read, names the release this process runs
from: the `release` entry of its `machine` object, `{folder, version}`
(`machine.release`). When THE RELEASE is that release's own `version`, the
release folder is its `folder`; otherwise it is the folder named by THE
RELEASE in the parent of that `folder`, the releases folder, where a
machine keeps every release it installed under its name. A
mark that cannot be read or names no release, or a release folder that
is not there, is no release to land here: answer `{landed: [], skipped:
<the reason>}` and leave the plane as it is. Else read THE RELEASE'S
RECORD, the file
`platform-release.json` in the release folder, a JSON document
`{version, packages}` whose `packages` lists the release's platform
packages, each `{id, version, packageDigest, blobDigest}`. Each
package is the file its id names under the release folder,
`.cern/<the id's last segment>.cern` in the folder of the id's other
segments, so `cernanto/compile/judge` is `<the release
folder>/cernanto/compile/.cern/judge.cern`, read as a file; its
digest, `sha256:` and the sha256 hex of its bytes, is the record's
`blobDigest` for it. The record names every package of the release,
and no other file of the folder is read for one. Refuse a release
folder with no record: `the release <release> carries no
platform-release.json`; a record that does not read as that document:
`the release <release> carries a platform-release.json that does not
read as one`; a package the record names whose file is not there:
`<id> is named by the release's record and its package is not in the
release folder`; and one whose bytes carry another digest: `<id> in
the release folder does not match the release's record`. Put each
into the packages agent's keeping as a deploy does (the package's bytes under its own
digest, unless the packages agent holds it; a package another landing
committed meanwhile, the packages agent refusing the commit for a manifest
it holds or holds no more, is held, and the landing goes on), and land
them all as one landing marked `installed`: every package the record
names a target, one closure, one admission and one ship, in landing
order, each a third party's package, the platform publisher's.
THE RELEASE'S OWN CONTROLLER FINISHES ITS LANDING: when
the ship left the entry of `cernanto/controller` as it stood before the
landing (the same `digest` and the same `composition`), or wrote it
on an agents record that had none, tell the execution module the release is
deployed; when the ship moved that entry, leave the word unwritten: the
controller the landing put on the plane lands the release again once
it runs (a package already landed lands as it is) and writes the word.
Answer `{landed}`, the ids in landing order. A refusal or an
unavailability on the way leaves the word unwritten too, and the next
ask lands again; note
`release-landed` (`the release <release> landed <count> package(s)`,
followed by `; the controller it put on the plane lands it again`
when the word is left for that controller).

## The operator's writes

`agentStart {agentId}` sets the entry's `run` to one more than it was
(absent reading as zero), in one mutation of the agents record, and answers
`{agentId, run}`. Refuse an agent with no entry: `no agent "<agentId>"
on the plane`; the entry of `cernanto/host`, the host job, whose
version stands for the life of the plane whatever its entry says, so
that a start of it would start nothing: `"<agentId>" is the host job;
it runs for as long as its host does, and starts again when its host
does`; a standalone entry, one whose `form` is `standalone`:
`"<agentId>" is "<its target>" started by itself; delete it and the
next call of "<its target>" starts it anew (cernanto delete
<agentId>)`; a module's entry: `"<agentId>" is a module; a call of it
starts it by itself (cernanto call <agentId> <function>)`; and an entry
of any other type that is neither a worker, a service (absent reading
as a service) nor a job: `"<agentId>" is a <type>; only a worker's, a
service's or a job's program starts`. AN AGENT THAT IS STARTED AGAIN
MUST BE ABLE TO START, by the reading the traces' write below makes:
an entry whose composition the rollout module computes as unsatisfiable
on the agents record that attempt read is given no new version, so a start
of it would be counted and would start nothing. Refuse it in that
attempt and leave the agents record as it is: `"<agentId>" cannot start again
as it is deployed: a module it uses changed its contract since it was
compiled; deploy it again, compiled against the module as it is
deployed now (cernanto deploy <agentId>)`. Note `agent-started`
(`run <run> of "<agentId>" asked`).

A MODULE IS STARTED BY ITSELF by `agentStartAlone {agentId}`, which
answers `{agentId, started}`: the id of the module's standalone agent,
and whether this ask put it on the plane. THE STANDALONE AGENT of a
module is one
entry beside the module's own, a service that links the module and has
no function of its own: `{agentId: <the module's id>-standalone,
digest: the module's entry's, functions: an empty list, uses: a list of
the module's id alone, usesContracts: the module's id mapped to the
sha256 hex of the module's entry's `contract` text (an absent contract
hashing as the empty text), form: 'standalone', target: the module's
id, run: 1}`, a service's entry, so it names no type. A module's standalone
entry in an agents record is the entry under that id whose `form` is `standalone`
and whose `target` is the module. Refuse an agent with no entry: `no
agent "<agentId>" on the plane`; and an entry that is no module (absent
type reading as a service): `"<agentId>" is a <type>; a module is
what starts by itself`. Refuse the start of a module's entry
that carries `form`, the test form of a verification pair, which is
the compile's own: `"<agentId>" is a compile's test form; it is not
started by itself`. Refuse the start of a module's entry that carries no
`contract`, which no agent can link, its standalone agent among them:
`"<agentId>" carries no contract; a module is linked by its contract,
so it is not started by itself`. Any other module's entry is started by
shipping its standalone entry by `ship`'s own mutation, so its
admission, its life, the
pinned compositions and its note are the ship's: inside each attempt,
on the agents record that attempt read, the entry is composed from the module's
entry as it stands there. A MODULE THAT IS STARTED IS ANSWERED AS IT
STANDS: where, in that attempt, its standalone entry stands on the agents record
the attempt read, nothing is written and the answer is `{agentId: <the
standalone id>, started: false}`, so two asks made at the same moment
are one start.
Refuse, in that attempt, a module whose standalone id is taken
by an entry that is not its standalone entry: `"<the standalone id>" is on
the plane and is not "<agentId>" started by itself; remove it first
(cernanto delete <the standalone id>)`. Where the entry was shipped,
answer `{agentId: <the standalone id>, started: true}` and note
`agent-started`
(`"<agentId>" started by itself as "<the standalone id>"`). A module
by itself is ended by the delete of its standalone agent, which ends
that agent's life: a start after it is another agent under the same
name, so no call made after it is taken by a copy of the run before.

`agentTraces {agentId, traces}` sets what an agent's traces stand at,
`on`, `debug` or `off`, in one mutation of the agents record, and answers
`{agentId, traces, changed, starts}`. WHAT AN ENTRY STANDS AT is the
rollout module's answer for the entry and the release's agents, asked
of the execution module once, before the mutation.
Refuse, the first of these that holds: an agent with no entry: `no agent
"<agentId>"`; a value that is none of the three: `traces are set to
on, debug or off, not "<traces>"`; an interface's entry: `"<agentId>" is
an interface; it runs no code, so it keeps no traces`; an entry of a
verification pair, one whose `form` is `test` or `tester`:
`"<agentId>" belongs to a compile's test run, which is always traced
in debug`; the entry of `cernanto/host`, the host job: `"<agentId>"
keeps no traces; its log is its record`; and `debug` for a module's
entry: `"<agentId>" is a module; a module's traces are on or off, and
its debug lines are kept where an agent that links it is set to
debug`. WHAT AN ENTRY MAY BE SET TO is what these refusals leave: `on`,
`debug` or `off` for a runnable entry, `on` or `off` for a module's entry,
and nothing for an interface's entry, an entry of a verification pair and
the host job's. Inside each attempt, on the agents record that attempt read: the entry's
`traces` is set to the value, or removed when the value is what the
entry stands at with no `traces` on it, so the record keeps a setting
only where it differs from what stands without one. `changed` says
whether what the entry stands at moved. When nothing changed, the agents record
is left as that attempt read it, the entry untouched: a write that says
nothing changed starts no agent. `starts` lists the agents that
start again for it, each `{agentId, type}` (`service` for an entry with
no type), sorted by id: none when nothing changed; the entry itself when
it is runnable; for a module's entry, every runnable entry but the host
job's whose composition names the module, the one the entry carries
pinned, else the one the rollout module computes for it. AN AGENT
THAT STARTS AGAIN MUST BE ABLE TO: a runnable entry whose composition
the rollout module computes as unsatisfiable on that record is given no
new version, so a setting written for it would not reach its
copies. When something changed and `starts` lists such entries, refuse
the write in that attempt and leave the agents record as it is: for the entry
itself, `"<agentId>" cannot start again as it is deployed: a module it
uses changed its contract since it was compiled; compile it against
the module as it is deployed now, then set its traces`; for a module's
entry, `"<agentId>" is linked by <those entries' ids, sorted, joined ", ">,
which cannot start again as deployed: a module used there changed its
contract since the compile; compile against the modules as they are
deployed now, then set its traces`. Note
`agent-traces` (`the traces of "<agentId>" set to <traces>`) when
something changed.

`agentDelete {agentId, force?}` removes an agent's entry, and with a
module's entry its standalone entry. Refuse an agent
with no entry: `no agent "<agentId>"`. The consumers are the entries that
stay whose `uses` name an entry the delete removes, the agent's own or,
for a module, its standalone entry; when there
are any and `force` is not set, answer
`{consumers}` alone and leave the agents record as it is. Otherwise remove the
entry in one mutation, and with a module's entry its standalone entry, add
`{agentId, life}` to the record's `ending` list for each removed entry
that carries a life, for the reconcile to remove its traces and
its journal, mark the record deleting
when no entry remains, and answer `{removed, remaining, consumers}`: the
agent id, the entries remaining and the consumers. Note `agent-deleted`
(`"<agentId>" removed from the plane`).

`upgrade {release}` and `drainHost {host}` are the plane's own
words, carried to the execution module: hand the release
or the host to its function of the same name, and answer what it
answers, a refusal included. Note `upgrade` (`the release pointer names
<release>`) and `host-drain` (`host <host> drains`) when the execution module
answered.

## Tests

Every write here reaches the live plane the tests run on, so the tests
exercise what mutates nothing, the refusals:
a `ship` refused before anything is written (a wrong protocol, a wrong
op, a spelling that collides with a deployed agent's, a package the
plane does not hold); a `land` refused before anything is read or
written (a wrong protocol, a target that is neither a digest nor a
reference); a well-shaped digest the packages agent holds no package under; a
reference whose id the index has no document for; a start, a start by
itself and a delete of an agent with no entry; a start of a task the
plane runs (`cernanto/controller`), of a module of the plane
(`cernanto/controller/state`) and of the host job (`cernanto/host`),
each in its own words; a start by
itself of an agent the plane runs that is no module
(`cernanto/controller`, a task); a traces write for an agent with no
entry, with a value that is none of the three, for an interface
(`cernanto/documents`), for the host job, and `debug` for a module
(`cernanto/controller/state`); and the release and the drain, which
the execution module refuses on a plane of one machine. An
admitted ship or write is proven by the plane's own tier.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
