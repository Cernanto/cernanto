# cernanto/git/changes

Type: module

Uses:

- cernanto/compile/grammar
- cernanto/compile/plan
- cernanto/compile/package

Judges between a git commit and a namespace of the plane: which files
of a commit are agents and whether each is fit to land, how the
agents that run in a namespace stand against a commit, and what an
act that goes to a commit would land, remove and leave. Every answer
is made from the folders and the values that a call hands it.

## The facts of a commit

THE FACTS OF A COMMIT are read from A TREE, a folder that holds the
files of one commit, with a second folder, empty, for what the
reading writes. They are a list of THE AGENTS OF THE COMMIT, and for
each what its files say.

WHICH FILES ARE AGENTS is the compiler's own rule of a workspace, and
the tree's root is the workspace's root. The sources are the ones a
scan of that root finds. Where the root holds a file `cernanto.json`
whose JSON lists `folders`, only the sources under those folders
count; and a folder below the root that holds a `cernanto.json` of its
own is a workspace of its own, so nothing under it counts. Each source
that counts is parsed, and the workspace is resolved from the parsed
sources. A PACKAGE OF THE REGISTRY is a file
`<name>.cern` in the root's own `.cern` folder with no source
`<name>.cern.md` at the root: it is an agent of the commit under the
name that the package carries, with no source.

AN AGENT'S FILES are its source, `<id>.cern.md`, including when
the id ends in `agent`;
its package, the file `<the source's base name>.cern` in the folder
`.cern` beside the source; and THE FILES ITS SOURCE NAMES: each `file`
grant of its `Uses:` line, a document it implements that is written as
a path (`openapi:` and a path that is no url), and each `file` grant
of its Tests section, located as a compile locates them.

EVERY PATH FROM THE ROOT IS POSIX, AS GIT WRITES IT: its parts are
joined by `/` on every system, whatever the system itself joins the
parts of a path with. The facts keep such paths and no other, and so
does every answer and every `why` that names a path. ONLY THE SIGN
THAT THE SYSTEM JOINS WITH IS TURNED INTO `/`, the one that the path
module answers as its separator, and no other sign is: on a system
that joins with `/` a `\` is a sign of a file's name like any other,
so a file at the root that is named `agents\echo.cern.md` is a file
at the root there, told by that name, and no agent of the folder
`agents`.

For each agent the facts keep: `agentId`; `source` and `package`,
each path from the root, absent where the file is not there;
`sourceHash`, the sha256 hex of the source's bytes, where it has a
source; `installed`, true for a package of the registry; and, read
from a package that is there, its `digest`, its `contentDigest`, its
`type`, its `version`, `verified`, whether it carries the proof of
its tests,
`pins`, each agent it uses with a contract hash mapped to that hash,
`claims`, each interface it implements with a contract hash as `id`
and `contractHash`, `uses`, every agent it uses and every interface it
implements, and `carried`, the granted files as the package carries
them: each entry of the `record` object of the package's manifest
whose path begins `files/` or `tests/assets/`, mapped to its
`sha256`; `files`, the path from the root of each file its source
names mapped to the sha256 hex of its bytes; `places`, where each
granted file lies: the path that a package carries it under,
`files/<its asset path>` or `tests/assets/<its asset path>`, mapped
to its path from the root, for every granted file that the tree
holds; `fit`; and `why`, where it is not fit.

A FILE THAT A SOURCE NAMES IS CARRIED UNDER ITS ASSET PATH: a package
carries a file of the `Uses:` line, and a document that its agent
implements by a path, at `files/<its asset path>`, and a file of the
Tests section at `tests/assets/<its asset path>`. So the agent whose
source says `Implements: openapi:orders/openapi.yaml`, in the folder
`shop`, has that document at `shop/orders/openapi.yaml` in the tree
and at `files/openapi.yaml` in its package. The fourth rule below is
asked of every one of them, and `places` names every one of them.

Only files that a workspace upload can carry belong to `files` and
`places`. For an explicit file or folder grant in Uses or Tests,
and for a local OpenAPI document, resolve the path relative to the
source or, after a leading slash, to the workspace root. A segment
named `node_modules` or beginning with a dot in the resulting path
excludes the grant. Never read or hash the excluded file, even if
present on disk. Keep the ordinary files of other grants. Within
a granted folder the compiler's normal exclusions apply.

Beside the agents the facts keep `held`: the path from the root of
every file of the tree whose name ends `.cern.md`, and of every file
that ends `.cern` and lies in a folder named `.cern`, whether it
counts for an agent or not, sorted.

AN AGENT IS FIT TO LAND when all of these hold, and `why` is the
sentence of the first that does not:

1. Its source has a package beside it: `no package beside its
   source`.
2. The package reads and verifies: `its package does not read: <the
   reader's words>`; and carries the agent's id as its name: `its
   package names <that name>`.
3. The sha256 hex of the source's bytes is the package's source hash:
   `its source moved since the package was compiled`.
4. An explicitly excluded grant fails with `the granted path <written>
   is excluded from workspace uploads`. Otherwise the files its source
   names are the files the package carries for
   them, by their path and their bytes: `the granted file <path> moved
   since the package was compiled`, `the granted file <path> is gone
   from the tree`, or `the granted file <path> was added since the
   package was compiled`.
5. It carries the proof of its tests, unless its type is `worker` or
   `interface`, or its package is a loop agent's, which the package's
   reader says and whose tests are not run: `its tests have not
   passed`.
6. Each pin and each claim on an agent of which the commit holds a
   package is that package's contract hash, or one of the hashes that
   package lists as compatible: `<id> moved: the package was compiled
   against another contract of it`.
7. Each agent of `uses` is an agent of the commit or begins
   `cernanto/`: `uses <id>, which the commit does not carry`.

A package of the registry is fit when it reads, verifies and names
itself; the other rules are not asked of it. THE COMMIT IS WHOLE when
every agent of it is fit.

`factsOf` reads the facts of a tree. It takes `tree`; `scratch`, the
empty folder; and an optional `keep`, the path of a file. A commit
never changes: where `keep` names a file that is there and reads as
facts, that file is the answer and the tree is not read; else the
facts are read and, where `keep` was handed, written to it whole,
under a name of its own beside it and then renamed onto it, its
folders made. It answers `agents`, `held` and `whole`.

`keptFacts` answers the facts that a file holds, by its `path`, and
`found` false with no facts where the file is not there or does not
read as facts. It reads no tree.

`owners` says whose each of a list of paths is. It takes `paths`, and
`facts`, a list of the facts of commits. A path is an agent's where
one of those facts names it as that agent's `source`, as its
`package`, or among its `files`. It answers `owned`, each `path` with
its `agentId`, by the first of the facts that names it; and
`unowned`, the paths that are no agent's in any of them, sorted.

## The three versions

AN ENTRY is what the plane holds of an agent that runs in a
namespace, as this module is handed it: `agentId`; `digest`, the
package that the entry names; `contentDigest`, of that package;
`life`; `uses`; `pins`, each agent mapped to a contract hash;
`claims`, each `id` and `contractHash`; `installed`, true for a
package of the registry; and `mark`, for an installed one the digest
of that package's own file.

AN AGENT OF A COMMIT IS WHAT RUNS when the entries hold one under its
id and one of these holds: the entry names the commit's package file,
its `digest` the facts' `digest`, or for an installed entry its
`mark`; or the entry's `contentDigest` is the commit's package's, and
the commit's package has the pins and the claims that the entry has.
Otherwise it RUNS OTHERWISE; and where the entries hold none under
its id it DOES NOT RUN.

AN AGENT IS THE SAME IN TWO COMMITS when its source, its package and
the files its source names are the same bytes in both, by the facts of
the two: their `sourceHash`, their `digest` and their `files`.

Each agent then falls in one line of this table, where the level
commit is the namespace's own, or for an agent that is apart that
agent's own, and the repository is the commit an act goes to:

| What runs | The level commit | The repository | It is |
| --- | --- | --- | --- |
| the level commit's | holds it | holds it the same | `level` |
| otherwise | holds it | holds it the same | `changed here` |
| the level commit's | holds it | holds it otherwise | `to pull`, `changed` |
| otherwise | holds it | holds it otherwise, and that is what runs | `level` |
| otherwise | holds it | holds it otherwise | `in both` |
| runs | holds none | holds none | `new here` |
| does not run | holds none | holds it | `to pull`, `new` |
| does not run | holds it | holds it the same | `removed here` |
| does not run | holds it | holds it otherwise | `in both` |
| does not run | holds it | holds none | `level` |
| the level commit's | holds it | holds none | `to pull`, `removed` |
| otherwise | holds it | holds none | `in both` |
| runs | holds none | holds it, and that is what runs | `level` |
| runs otherwise | holds none | holds it | `in both` |

With no level commit every agent is read as held by none there. A
COMMIT HOLDS AN AGENT when it is one of the commit's agents. AN AGENT
IS HIDDEN where the level commit holds it, the repository's commit
counts no agent under its id, and the repository's `held` still names
one of the two files that the level commit's facts name for it, its
source or its package. An agent that is hidden is `hidden`: no line of
the table is its own, and nothing is done to it. Only where the
repository's commit holds neither file does it hold none. `changed
here`, `new here` and `removed here` are `not committed`.

`stand` says where each agent stands. It takes `entries`; `facts`;
`level`, the id of the namespace's level commit, absent where it has
none; `apart`, the agents that an act left as they run, each `agentId`
and its own `level`, absent where it was level with none; and
`repository`, the id of the commit an act goes to, absent where there
is none. `facts` holds the facts of EVERY COMMIT WHOSE ID IT IS
HANDED, each under that id: the `level`, the own `level` of each agent
of `apart`, and the `repository`. A commit that `facts` lacks fails
with exactly `no facts of <the commit's first seven signs>`. With no
`repository` the level commit stands for it. It answers `agents`,
every agent that an entry, the level commit or the repository's commit
names, sorted by id, each as `agentId`; `is`, one of `level`, `changed
here`, `new here`, `removed here`, `to pull`, `in both` and `hidden`;
`change`, `new`, `changed` or `removed`, for one that is not committed
or to pull; `runs`, whether an entry stands under its id; `known`,
whether its own level commit holds it; and, where the repository's
commit holds it, `fit` and its `why`.

`lists` turns that standing into what a status shows. It takes the
`agents` that `stand` answered and the facts of the repository's
commit, and answers `notCommitted` and `toPull`, each a list of
`agentId` and `change`; `inBoth` and `hidden`, each a list of ids;
`notFit`, the agents of the repository's commit that are not fit,
each `agentId` and `why`; and `clean`, true when no agent is not
committed.

## The plan

THE PLAN of an act that goes to a commit has a line for each agent
that is not `level` and not `not committed`, as `agentId`, `does`,
`change` where it has one, and `why` where it is left:

- `land`: a `to pull` agent that the commit holds and that is fit,
  `change` `new` or `changed`.
- `remove`: a `to pull` agent with `change` `removed`.
- `leave`: an agent `in both`, with the `why` `changed here and in the
  repository`; a `to pull` agent that is not fit, with its `why`; an
  agent that is `hidden`, with the `why` `the commit still holds its
  files and no longer counts it as an agent`; a `land` whose agent
  uses an agent that is left or not fit and that the namespace does
  not hold, with the `why` `uses <id>, which does not land`; and a
  removal of an agent that is STILL USED ONCE THE PLAN IS MADE, with
  the `why` `still used by <those ids, sorted, joined ", ">`. An entry
  that stays and that the plan does not land uses what its own `uses`
  name. An agent that the plan lands uses what the `uses` of its line
  name, whatever the entry that it replaces used: a commit that takes
  a library out, and has its one user no longer use it, removes the
  library.

A line carries what the entries held for its agent when the plan was
made: `digest` and `life`, each null where they held none; and a
`land` line carries what a landing needs of the commit's facts: its
`package`, the path from the root, `installed`, and `uses`.

THE PLAN'S ID is the sha256 hex of the JSON text of: the
`connection`, the commit, and the lines sorted by `agentId`, each as
its `agentId`, `does`, `change`, `why`, `digest` and `life`, a member
that a line lacks written as null. So a plan made again comes out
under the same id only where the namespace still holds what it held
and the lines are the same.

`plan` makes the plan. It takes `connection`, the connection's id;
`commit`, the commit the act goes to; the `agents` that `stand`
answered; `entries`; the facts of that commit; and an optional
`mirror`. It answers `plan`, the id, and `lines`, sorted by `agentId`.
Every removal is a `remove` line there, whatever was allowed.

A MIRROR'S PLAN is the plan of a namespace that is kept a mirror of
its branch, and it is made where `mirror` is handed: a list, which
may be empty, of the ids of the agents that a person said are the
repository's to take. Three kinds of agent get another line in it
than above. An agent that is `changed here` or `removed here`, and
one that is `in both` and `known`, is a `land` with the `change`
`back`: what the commit holds is brought back over what was done
here. WHERE THE COMMIT HOLDS SUCH AN AGENT NO MORE, which one that is
`in both` and `known` may be, it is a `remove` with the `change`
`removed`: what left the repository is removed, whatever was done to
it here. An agent that is `in both` and not `known` runs here and was
never the repository's: it is a `leave` with the `why` `runs here and
was never the repository's, and the commit brings another`, unless
its id is among `mirror`, where it is a `land` with the `change`
`changed`. An agent to land that is not fit there is a `leave` with
its `why`, as in any plan.

A REMOVAL IS MADE ONLY WHERE IT WAS ALLOWED. `allow` takes the `lines`
of a plan, `removals`, the ids of the removals that were allowed, and
`entries`. It turns each `remove` line whose id is not among them
into a `leave` with the `why` `its removal was not allowed`, and after
that each removal of an agent that is still used then, by the plan's
own rule of it, into a `leave` in those words. It answers `lines`,
and `left`, how many of them are `leave`. So a plan's id does not
move with what was allowed.

`sameIn` says whether two commits hold an agent the same. It takes
`agentId` and the facts of the two commits, `one` and `other`, and
answers `same`: true where both hold the agent with the same source,
the same package and the same files that its source names, by their
hashes, and where neither holds it; false otherwise.

`changedIn` says which agents two commits hold otherwise, in one
answer for the two. It takes the facts of the two commits, `one` and
`other`, and answers `agents`, the id of every agent that `sameIn`
answers false for, sorted: one that both hold with another source,
another package or other files that its source names, and one that
only one of the two holds. The two facts are read once, and each
agent of them is looked up once, however many agents they hold.

## An act that was cut

`settle` holds the lines of an act that was cut against the namespace
as it now stands. It takes the act's `lines`, each with the `digest`
and the `life` that its plan saw; `entries`; and the facts of the
act's commit. Each line is answered with `now`: `done`, for an agent
that runs what the line lands, and for one to remove that no entry
holds; `do`, for an agent whose entry is still the digest and the
life that the line saw, null meaning that there was none and there is
none; `changed`, for any other, which someone changed since; and
`left`, for a line that was a `leave`.

## The tree a commit makes

`judge` says whether a commit may be pushed, by the tree it makes. It
takes `before`, the facts of the commit before, absent for a first
commit; `after`, the facts of the tree; `chosen`, the agents the
commit takes, each `agentId` and `change`; and an optional `other`,
the facts of the second commit that a commit of two parents is made
on. It answers `refused`, the
sentence of the first of these that holds, absent where none does:

1. A chosen agent whose `change` is not `removed` and that is not fit
   in the tree: `<agentId> would not be fit to land in this commit:
   <its why>`.
2. An agent that is fit in the commit before and not fit in the tree:
   `<agentId> is fit to land and would not be after this commit: <its
   why>`.
3. An agent of the commit before that is no agent of the tree and is
   not a chosen one whose `change` is `removed`: `<the agent of the
   tree whose files hold that source> names <the source's path>,
   which is the source of the agent <agentId>`, and where no agent's
   files hold it, `<agentId> would no longer be counted as an agent`.
4. An agent of the tree that is none of the commit before and none of
   the chosen: `<its source's path> would become the agent <agentId>,
   which this commit does not take`.

A COMMIT OF TWO PARENTS TAKES WHAT THE SECOND ONE HOLDS. With `other`,
the second rule passes an agent that `other` holds and that is not
fit there, the third passes one that `other` does not hold, and the
fourth passes one that `other` holds.

It answers `whole`, and `notWhole`, the agents of the tree that are
not fit, each `agentId` and `why`.

## Tests

Uses: npm:fs-extra

The tests make their trees with the granted file package, in a folder
of their own making under a name that the path module resolves to a
whole path, removed when the tests end. They prove, of `factsOf`: a
tree that holds the one file `probe/hello.cern.md`, a source of two
sentences, answers one agent, `probe/hello`, not fit, with the `why`
`no package beside its source`, `whole` false, and that path among
`held`; a package file of ten bytes beside that source answers a
`why` that begins `its package does not read:`; with a `cernanto.json`
at the root that lists the folders `["other"]` the tree answers no
agent and still names the source among `held`; a second call with the
same `keep` answers the same facts after the tree was removed; and
`keptFacts` of a path where no file is answers `found` false.

They prove the table with facts and entries of their own writing,
plain data that no file stands behind, one case for each of its
fourteen lines and one for an agent that is hidden. They prove of
`plan`: a `to pull` agent that is fit is a `land` line with its
package's path; one that is not fit is a `leave` with its `why`; an
agent in both is a `leave` with the exact words; a removal is a
`remove` line; a `land` whose agent uses one that is left and that no
entry holds is a `leave` with the exact words; the same input twice
answers the same id, and another life on one entry answers another
id. They prove of a mirror's plan: an agent changed here is a `land`
with the `change` `back`, and so is one removed here and one in both
that is known; an agent in both that is known and that the commit
holds no more is a `remove` line; an agent in both that is not known
is a `leave` with the exact words, and a `land` with `changed` where
its id is among `mirror`. They prove of a removal that is still used:
where the plan lands a version of the one agent that used it and the
`uses` of that line name it no more, the removal is a `remove` line;
and where they still name it, a `leave` that names that agent. They
prove of `allow`: a removal that was not allowed is a
`leave` with the exact words, and one that was allowed and that an
entry which stays still uses is a `leave` that names that entry. They
prove of `sameIn`: two commits whose facts hold an agent with the same
source, package and files answer true; a file of another hash on one
side answers false; and an agent that neither holds answers true. They
prove of `changedIn`: of two commits whose facts hold three agents,
one the same in both, one with another source in the second and one
that the second holds no more, it answers the two that differ,
sorted; and of the same facts twice it answers none. They
prove of `settle` the four words of `now`, one case each. And they
prove of `judge` each of its four refusals in its exact words; a
tree with nothing to refuse, which answers `whole` true; and, with
`other`, the second, the third and the fourth rule each passing where
`other` holds the agent as that rule asks. They prove of `owners`: a
path that is an agent's source, one that is its package and one among
its `files` are each answered under that agent, and a path that no
facts name is `unowned`.

For `factsOf`, put files in a nested `node_modules` and a dot folder,
and an ordinary file beside them. Check that explicit grants and a
local OpenAPI document under excluded folders are absent from both
`files` and `places`, while the ordinary grant remains present.
Check that `agent.cern.md`, `ops.cern.md` and `ops/agent.cern.md`
coexist as three distinct agents with ids `agent`, `ops` and `ops/agent`.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
