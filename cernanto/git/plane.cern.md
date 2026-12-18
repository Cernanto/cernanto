# cernanto/git/plane

Type: module

Uses:

- cernanto/controller
- cernanto/packages
- cernanto/compile/package
- cernanto/compile/grammar
- cernanto/compile

Reads and changes a namespace of the plane for a git act: it lists
the agents that run there, lands packages out of a commit's folder in
one landing, removes agents, and lays an agent's files, as the plane
holds them, into the folder of a commit.

Every function takes its parameters in the order its sentence names
them, and answers one record with the members named, a member that
has nothing to say left out.

## What a namespace holds

`namespaces` answers the names of the plane's namespaces, as `names`,
sorted.

`listing` answers what a namespace holds: the controller's listing of
the namespace's agents, read as ENTRIES. Of each entry of that
listing it reads `digest`, the package that the entry names; `life`,
the life it stands under; `uses`; its pins, `usesContracts`, each
agent mapped to a contract hash; its claims, `implements`, each `id`
and `contractHash`; `type`, an entry with none being a service;
`verified`, the proof of its tests; `composition`, the modules it
links, each mapped to a digest; `form`; and `package`, the mark of a
package of the registry, whose `digest` is the digest of that
package's own file. An entry that carries a `form` stands for another
agent and is left out. A namespace that the plane does not have, and
a text that is no namespace's name, are refused by the plane in its
own words, which are handed on as they are. It takes `namespace`, and
answers `entries`,
sorted by id, each as `agentId`; `digest`; `contentDigest`, the member
of that name in the manifest of the package that the entry names,
which is the file `cernanto.json` of the package as the plane holds
it, absent where the plane holds no such package; `life`; `uses`;
`pins`; `claims`; `type`; `verified`, where the entry carries it;
`installed`, true for an entry that carries the mark; and `mark`, the
mark's `digest`.

It answers too whether what was landed has started: `ready`, true
when every entry that runs a process, one whose `type` is neither
`module` nor `interface`, has among the listing's `versions` one whose
`status` is `active`, whose `digest` is the entry's, and whose
`composition` is the entry's, an absent one reading as empty; and
`starting`, the ids of the entries that have none, sorted.

`textOf` answers one file of the package that runs under an agent's
id, as `text`: the file's content as the plane holds it, absent where
the package carries no such file. It takes `namespace`, `agentId` and
`path`, the file's path in the package; an agent's source is
`agent.cern.md` there. An agent that the namespace does not hold is
refused with exactly `no agent "<agentId>" in <namespace>`.

`carriedOf` answers the granted files that the package which runs
under an agent's id carries, as `carried`: each entry of the `record`
object of that package's manifest whose path begins `files/` or
`tests/assets/`, mapped to its `sha256`. It takes `namespace` and
`agentId`, and refuses an agent that the namespace does not hold as
`textOf` does.

## The landing

`land` lands packages of a commit in a namespace. It takes
`namespace`; `folder`, a folder that holds the commit's files;
`packages`, each `agentId`, `package`, its file's path from the
folder's root, `installed`, true for a package of the registry, and
`uses`; and `oneByOne`, true where a refused landing is to be made
again a package at a time.

THE LANDING. The packages are put into the plane's store, every one
of them before anything is landed, and landed in ONE landing of the
controller, in that namespace: all of them or none. The packages of
the registry among them are landed first, in a landing of their own
that says they are installed. SO PACKAGES OF BOTH KINDS ARE TWO
LANDINGS, AND THE SECOND MAY BE REFUSED AFTER THE FIRST LANDED. Every
landing is asked to resolve no need through the registry. A landing
that the plane refuses with words that say a package is not held is
made once more after the packages were put again.

WHAT THE PLANE REFUSES IS ANSWERED, AND NEVER THROWN. A landing that
the controller fails is one that the plane refused, in the words of
that failure. Without `oneByOne` nothing more is landed after it: the
function answers `landed`, the ids of the landing that was made
before it, which are the registry's packages where the refused one
is the other and none where it is the first; and `refused`, each
package that did not land, with the plane's own words as its `why`.
With `oneByOne` the packages are then landed one at a time, an agent
before the agents that use it: each that the plane refuses is
answered as refused with the plane's words as its `why`, and so is
each that uses it and finds it nowhere on the plane. WHAT IS NO
REFUSAL OF THE PLANE'S IS ANSWERED TOO, UNDER A NAME OF ITS OWN, AND
NEVER THROWN PAST WHAT LANDED. A package whose bytes could not be put
into the store ends the landing there, at the first putting as at a
putting again: the function answers `failed`, the words of that
failure, and `landed`, the ids of every landing that was made before
it. Those are none where the failure came at the first putting, and
the registry's packages where it came at a putting again after their
landing; nothing is answered as `refused` then. It answers `landed`,
the ids that landed; `refused`, each `agentId` and `why`; and
`failed`, absent where nothing failed. With no package it lands
nothing and answers both lists empty.

## The removals

`remove` removes agents from a namespace. It takes `namespace` and
`agents`, each `agentId`, `life`, the life that a plan saw it stand
under, and `uses`. They are removed an agent before the agents it
uses. Each is the controller's own delete of that agent in that
namespace, under that life, with nothing forced. One that the plane
holds back for the agents
that use it, or refuses, is answered as refused with the plane's
words. It answers `removed`, the ids that went, and `refused`, each
`agentId` and `why`.

## The compile of a deploy from source

`compile` has the plane compile agents from the sources that a
commit's folder holds and deploy them in a namespace: the plane's
ordinary compile and deploy, of those agents and no other. It takes
`namespace`; `folder`; `agents`, each `agentId`, `source`, its path
from the folder's root, and `files`, the paths of the files its
source names; and `id`, the id of the compile, which its caller drew.
The compiler is handed those sources and files, each under its path
from the root, and nothing else of the folder, with those agents as
its targets, to verify and to deploy, in that namespace. So whatever
they use is what the namespace holds. It answers when the compile
has ended: `agents`, each `agentId`, `ended`, the compiler's own word
of how it ended, and `why` where it did not end well. A compiler that
refuses the request before it compiled anything fails the function,
in the compiler's words.

## The laying for a commit

`lay` puts agents, as they run, into the folder of a commit. It takes
`namespace`; `folder`, which holds the files of the commit before;
`scratch`, an empty folder for what the reading writes; `chosen`, the
agents the commit takes; `shared`, the paths that agents which are
not chosen name; and `ways`, as `prune`, true to take out what would
be kept, and `replace`, the paths that a laid file may write over,
each a file's path or a folder's with all that lies under it. Each
chosen agent is `agentId`; `change`, `new`,
`changed` or `removed`; and, where the commit before holds it,
`source` and `package`, its two paths from the root, and `files`, the
paths that its source names there.

AN AGENT'S FILES, AS THE PLANE HOLDS THEM. Its package is read out of
the plane's store by the digest that its entry names, to a file.
Where the entry carries a proof of its tests and the package none,
the package is written again with that proof by the package module,
and that file is the agent's package. Its source and the files its
source names are read out of that package. An agent whose entry's
pins or claims are other than its package's is
refused with exactly `<agentId> runs under other pins than its
package carries: deploy it again, then commit`, and one that the
namespace does not hold with exactly `no agent "<agentId>" in
<namespace>`.

A PACKAGE OF THE REGISTRY, a chosen agent whose entry carries the
mark, has no source of its own in a repository. Its package alone is
laid: the one that was landed, read out of the plane's store by the
mark's digest, where the commit before held it, and for one that is
new there at `.cern/<its id, each "/" written as "--">.cern` from the
root.

WHERE EACH FILE LIES IN THE REPOSITORY. A source lies where the
commit before held it, and for an agent that is new there at
`<agentId>.cern.md`. Its package lies in the folder `.cern` of the
source's own folder, under the source's base name and `.cern`: the
source `desk/hello.cern.md` has its package at
`desk/.cern/hello.cern`. A FILE THAT A
SOURCE NAMES lies at its grant's path from the root, by the
compiler's own rule: a written path that begins `/` is from the root,
and any other is from the source's folder. Its package carries it
under the last segment of that path, a grant of the `Uses:` line
below `files/` and a grant of the Tests section below
`tests/assets/`, a folder with every file under it. So each such file
of the package lies at the grant's path, with what follows that
segment. The grants are the `file` grants that the source's own text
states, on its `Uses:` line and in its Tests section, and THE
DOCUMENT THAT ITS `Implements:` LINE NAMES BY A PATH, `openapi:` and a
path that is no url, which lies and is carried as a grant of the
`Uses:` line is: the document of `Implements:
openapi:orders/openapi.yaml`, in the folder `shop`, lies at
`shop/orders/openapi.yaml` and is carried at `files/openapi.yaml`.

A shared grant denotes one complete set of files. Before changing the
checkout, compare the chosen packages at their resolved grant paths.
Where a package names a folder, every file another chosen package
contributes under it must already be in the first package with the same
bytes. Check both directions, including nested grants. Identical files
are shared. Reject a differing file, a file versus a folder, or a
missing member as a conflict naming the path and both agents. Neither
pruning nor replacing a checkout path resolves a conflict between the
chosen packages. Index the grants by path with the packages that name them.
The file index is a `Map<string, LaidAgent>` from file path to
the first package with that file. Compare the next contributor's
bytes with the first package's file and discard the duplicate.
There is only one owner in the file index, even for an identical
shared file. For each file walk its ancestors once. Refuse a file
at a proper ancestor, or a covering package missing this file,
naming the first owner and the conflicting package.

FIRST, WHAT IS TAKEN OUT. Of each chosen agent that the commit before
holds: its source and its package; each file that its version there
named and that the version now laid carries too; and, inside a folder
that both versions name, each file that the package no longer
carries. A path among `shared` stays. Of an agent whose `change` is
`removed`, only its source and its package are taken out.

THEN THE CHOSEN AGENTS THAT RUN ARE LAID, those whose `change` is not
`removed`, each file over nothing: a file that stands there with the
very bytes is left, and one that stands with other bytes refuses the
laying with exactly `<path> stands here with other content, and
<agentId> would write over it`, unless the path is among `replace` or
under a folder among it, where it is written over.

WHAT IS KEPT stays in the folder and is told: a file that a chosen
agent's version in the commit before named and that its version now
names no more, and a file that an agent whose `change` is `removed`
had named. With `prune` each of them is taken out in its place, a
path among `shared` aside, and nothing is kept.

It answers `laid`, the path from the root of every file that it wrote
or left for its very bytes; `taken`, the paths it took out and did
not lay again; and `kept`, each `path` and `agentId`.

## The laying of one agent from its entry

`layEntry` lays one agent, as an entry of `listing` names it, into an
empty folder, as the laying for a commit lays an agent that is new
there: its source at `<agentId>.cern.md`, its package in the folder
`.cern` beside it, and the files its source names at their grants'
paths. It takes `namespace`; `folder`, an empty folder; `scratch`, an
empty folder for what the reading writes; and `entry`, one entry as
`listing` answers it. IT WORKS FROM THE ENTRY IT IS HANDED: the
package is read out of the plane's store by the `digest` that entry
names, and a package of the registry by the entry's `mark`, so a
caller that lists a namespace once lays every agent of it from that
one listing. A package that the store does not hold is refused with
exactly `the store holds no package <the digest> for <agentId>`.

THE PROOF THAT THE ENTRY CARRIES. An authored package is written again
by the package module with the entry's `verified` wherever the entry
carries one, whatever proof the stored package carries, so the laid
package carries the proof that runs. Where the entry carries none and
the stored package carries one, the agent is refused with exactly
`<agentId> carries a proof that its entry no longer has: verify it
again`. A PACKAGE OF THE REGISTRY is laid as its file is, byte for
byte, at `.cern/<its id, each "/" written as "--">.cern` from the
root, and is never written again. An agent whose entry's pins or
claims are other than its package's is refused as the laying for a
commit refuses it.

It answers `laid`, the path from the folder's root of every file that
it wrote.

## Tests

Uses: cernanto/controller, npm:fs-extra

The tests run on the live plane. Each makes a namespace of its own,
of a name of its own making that begins `git-test-`, and removes it
when it ends; the folders they hand are of their own making with the
granted file package, under a name that the path module resolves to a
whole path, removed when the tests end. They land nothing: a landing
is proven by the plane's own tier. They prove: `namespaces` names
`default`, `cernanto` and the test's own; `listing` of a namespace
that holds no agent answers no entry, `ready` true and nobody
starting; `land` with no package answers nothing landed and nothing
refused; `textOf` and `carriedOf` for an agent that the namespace
does not hold are refused in the exact words; `lay` with one chosen
agent whose `change` is `new` and that the namespace does not hold is
refused in the same words; and `lay` with one chosen agent whose
`change` is `removed`, in a folder that holds its source
`desk/hello.cern.md`, its package `desk/.cern/hello.cern` and a file
`desk/hello/notes.md` that its source named, takes the first two out,
leaves the third in the folder, and answers it as kept under that
agent's id; the same `lay` with `prune` takes the third out too, and
answers nothing kept. And `lay` from the namespace `cernanto`, of the one chosen
agent `cernanto/machine` with the `change` `new`, into an empty
folder, answers among `laid` the two paths `cernanto/machine.cern.md`
and `cernanto/.cern/machine.cern`, and the folder then holds a file
at each. `layEntry` of the entry that `listing` of the namespace
`cernanto` answers for `cernanto/machine`, into an empty folder,
answers among `laid` the same two paths, and the folder then holds a
file at each; and of that entry with a `digest` the store does not
hold, it is refused in the words of the store.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
