# cernanto/git/notebooks

Type: module

Uses:

- cernanto/notebooks

Holds what a git act does with the notebooks of a namespace: which
notebooks a commit holds, where each one stands between the namespace,
the commit it is level with and the commit an act goes to, the lines of
an act, the bringing of a namespace's notebooks to a commit, and the
laying of them into the folder of a commit. A notebook has no package
and nothing of it runs, so it is told by its Markdown alone.

Every function takes its parameters in the order its sentence names
them, and answers one record with the members named, a member that
has nothing to say left out. Read and write the folders that a call
hands with Node's own modules, and ask `cernanto/notebooks` for
everything a namespace holds: this module keeps no record of its own.

## A notebook in a repository

Every version is one independent entry under the repository root's
`notebooks/` folder. A notebook has a name made of lowercase letters
and digits with single hyphens inside, in parts joined by slashes. Its
path is `notebooks/<name>.md`. Its version has the SHA-256 of the UTF-8
Markdown in `text` and an empty `files` map.

Every other regular data file has a unique name `file:<path>` using the
full path from the root. Its version has empty text and a single
entry mapping that path to its SHA-256 in `files`. Treat paths ending
in .files like any folder. Skip README.md, sources, packages, hidden
and invalid paths on both sides of the comparison. Do not follow symlinks when reading or writing.
Compare entries by name and version. File additions, changes, commits,
conflicts, restores and removals are independent of Markdown changes.

`ofTree` answers the notebooks that a commit's folder holds. It takes
`tree`, the folder, and answers `notebooks`, sorted by name, each as
`name`, `text` and `files`. A folder with no `notebooks` folder
answers an empty list.

## Where a notebook stands

`here` answers a namespace's own notebooks, as `cernanto/notebooks`
and its `workspaceFiles` list them for that namespace. It takes `namespace` and answers
`notebooks`, sorted by name, each as `name`, `revision`, `text` and
`files`, the path of each file mapped to its hash. File revisions are the content hash. An entry whose
origin is `release` is no notebook of the namespace's own and is left
out.

A notebook has three versions: HERE, what the namespace holds; THE
LEVEL COMMIT's, what the commit that the namespace is level with
holds; and THE REPOSITORY's, what the commit that an act goes to
holds. Each notebook falls in one line of this table:

| Here against the level commit | The repository against the level commit | `is` | `change` |
| --- | --- | --- | --- |
| the same | the same | `level` | |
| here holds one, the level commit none | the same | `new here` | `new` |
| both hold one, otherwise | the same | `changed here` | `changed` |
| here holds none, the level commit one | the same | `removed here` | `removed` |
| the same | the repository holds one, the level commit none | `to pull` | `new` |
| the same | both hold one, otherwise | `to pull` | `changed` |
| the same | the repository holds none, the level commit one | `to pull` | `removed` |
| otherwise | otherwise, and here is the same as the repository | `level` | |
| otherwise | otherwise | `in both` | |

`new here`, `changed here` and `removed here` are NOT COMMITTED.

`stand` says where each notebook stands. It takes `here`, the
namespace's own, each `name`, `text` and `files`; `level`, the
notebooks of the level commit as `ofTree` answers them, absent where
the namespace is level with no commit, which holds none; and
`repository`, the notebooks of the commit an act goes to, absent
where there is none, where the level commit's stand for it. It
answers `notebooks`, every notebook that one of the three names,
sorted by name, each as `name`; `is`; `change`, where the table
gives one; `known`, whether the level commit holds it; and `held`,
whether the repository holds it. It answers
too what a status shows: `notCommitted` and `toPull`, each a list of
`name` and `change`; `inBoth`, the names; and `clean`, true when no
notebook is not committed.

## The lines of an act

`plan` makes the lines of an act that goes to a commit. It takes the
`notebooks` that `stand` answered, and an optional `mirror`, true for
a namespace that is kept a mirror of its branch. It answers `lines`,
sorted by name, each as `name`, `does`, `change` where it has one and
`why` where it is left:

- `write`: a notebook `to pull` whose `change` is `new` or `changed`,
  with that `change`.
- `remove`: a notebook `to pull` whose `change` is `removed`, with
  that `change`.
- `leave`: a notebook `in both`, with the `why` `changed here and in
  the repository`.

A notebook that is `level`, and one that is not committed, is on no
line.

A MIRROR'S LINES BRING BACK WHAT WAS DONE HERE. Where `mirror` is
true, three kinds of notebook get another line than above. One that
is `changed here` or `removed here` is a `write` with the `change`
`back`: what the commit holds is brought back over what was done
here. One that is `in both` and `known` is a `write` with the
`change` `back` where it is `held`, and a `remove` with the `change`
`removed` where it is not. One
that is `in both` and not `known` was made here and was never the
repository's: it is a `leave` with the `why` `was made here and was
never the repository's, and the commit brings another`. A notebook
that is `new here` is on no line in a mirror either.

## Bringing a namespace to a commit

`bring` makes lines in a namespace. It takes `namespace`; `tree`, the
folder of the commit that the act goes to; `lines`, as `plan` answered
them; and `here`, the namespace's own notebooks as `here` answered
them when the lines were made. It answers `lines`, in the order it
was handed them, each as it was handed with `done`, true where the
line was made, and for one that was not made its `why`.

- A `write` line saves the named Markdown using `notebookWrite` or
  the named file using `workspaceFileWrite`, over its revision in
  `here` or creating it if absent.
- A `remove` line removes only that name at its revision using
  `notebookRemove` or `workspaceFileRemove`. Absence is success.
- A `leave` line is not made, and keeps its `why`.

WHAT THE NOTEBOOKS AGENT FAILS IS ANSWERED, AND NEVER THROWN. A line
whose save or removal the notebooks agent fails, whatever the failure
and whatever its kind, is left with the words of that failure as its
`why`, and the lines after it are still made: a notebook that was
saved since `here` was read fails so, and so does one that the agent
takes for no notebook. A `write` line whose text is not in the tree is
left with the `why` `the commit holds no notebook "<name>"`.

## Laying notebooks into a commit

`lay` puts notebooks, as a namespace holds them, into the folder of a
commit. It takes `namespace`; `chosen`, each `name` and `change`; and
`folder`. It answers `laid`, the paths from the root that it wrote,
and `removed`, the paths that it took out, each sorted.

Validate every selected path and resolve every write before touching
the tree. For a missing notebook fail with `no notebook "<name>" in
<namespace>`. Write each selected Markdown or file from the namespace,
or unlink its path for a removal, cleaning up empty parent folders
below notebooks/ before writing replacements. Allow a directory to
become a file and the reverse. Preserve all unselected paths.

## What a diff reads

`textOf` answers a notebook's text as a namespace holds it. It takes
`namespace` and `name`, and answers `text`, absent where the
namespace holds no notebook of its own under that name.

`changedFiles` says which files two versions hold otherwise. It takes
`one` and `other`, each a version or absent, and answers `files`,
sorted by path, each as `path` and `change`: `new` for a path that
only `other` holds, `removed` for one that only `one` holds, and
`changed` for one that both hold with another hash.

## Tests

Uses: cernanto/notebooks, npm:fs-extra

The tests run on the live plane. They save notebooks in a namespace of
their own naming, begun `git-notebooks-proof-` with a few letters
drawn for the run, which the plane does not have, and remove every
notebook they saved before they end. The folders they hand are of
their own making with the granted file package, under a name that the
path module resolves to a whole path, removed when the tests end; they
read what `lay` wrote with the same package, and they ask
`cernanto/notebooks` itself for what a namespace holds.

- `ofTree` lists valid Markdown and each data path independently.
  Include a nested file under a legacy .files directory.
- `stand` reads the table: with made-up versions it answers `level`
  for a notebook that the three hold the same; `new here`, `changed
  here` and `removed here`, each with its `change`, among
  `notCommitted`, and `clean` false; `to pull` with `new`, `changed`
  and `removed` among `toPull`; `level` for one that both sides
  changed to the same version; and `in both`, among `inBoth`, for one
  that both changed otherwise, with `known` true where the level
  commit holds it and `held` true where the repository does. With no
  `repository` nothing is to pull.
- `plan` answers a `write` for `to pull` new and changed, a `remove`
  for `to pull` removed, a `leave` with its words for `in both`, and
  no line for what is level or not committed. With `mirror` true it
  answers a `write` with `back` for `changed here` and `removed
  here`, a `write` with `back` for an `in both` notebook that is
  known and held, a `remove` for one that is known and not held, a
  `leave` with the mirror's words for
  one that is `in both` and not known, and no line for `new here`.
- `bring` writes and removes individual entries, detects stale writes
  and continues after one fails. `lay` adds, changes and removes a
  notebook without dropping a neighboring file. Only selecting the
  data path for removal removes that file. Preserve README.md.
- `textOf` answers a saved notebook's text, and no `text` for a name
  that the namespace does not hold. `changedFiles` of two versions
  answers a path that only the second holds as `new`, one that only
  the first holds as `removed`, one with another hash as `changed`,
  and none that both hold the same.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
