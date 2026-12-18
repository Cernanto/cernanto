# cernanto/notebooks

Type: task

Uses: cernanto/documents, cernanto/objects, cernanto/naming, file:notebooks/release/

Keep Markdown notebooks and independent workspace files for each namespace.
A notebook is only its Markdown. Never read, move, rewrite or delete its
inputs as part of saving, copying or removing a notebook.

Each operation ends with an optional `namespace`, validated by naming
before access, defaulting to `default`. Only that namespace can see the
read-only release tree, whose paths are relative to `notebooks/`.
Read the documents and objects through their default implementors.

## Notebooks

A notebook name matches `^[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$`.
Its path is `notebooks/<name>.md`. The first heading supplies the title or
use the name. Join the trimmed lines of the first paragraph below it up
to a blank line, heading or fence for the optional description. Cut a
description longer than 240 characters to 237 followed by three dots.

`notebooks` lists the release then the namespace's own, each sorted by
name. Answer origin (release or namespace), name, title, description when
present, revision, text (hex SHA-256 of the UTF-8 text), and writtenAt as
ISO text for a saved notebook. `notebook` takes origin and name and
answers the same with the actual text, or null if absent. The revision
is the hex SHA-256 of the compact UTF-8 JSON object with keys origin,
name and text in that order, using the text hash.

`notebookWrite` takes name, text and optional expected revision.
Create when expected is absent and require that exact revision otherwise.
`notebookRemove` takes name and expected, returning null if absent.
Both return name and revision. Refuse stale writes with
`the notebook "<name>" was saved since it was read: read it again`.
Preserve optimistic concurrency by comparing the entire document on
every write. Each notebook document at `notebooks/own/<namespace>/<name>`
holds revision, title, optional description, writtenAt and text hash.

## Workspace files

`workspaceFiles` lists each available data path, sha256, size in bytes
and origin, sorted by path. A namespace file takes precedence over the
release. `workspaceFile` takes path and answers the current bytes or
null. Files live anywhere under `notebooks/`, independently of the
names of the notebooks. Only accept plain paths without hidden or empty
components, control characters, backslashes, colons or trailing dots
or spaces in a component. Reserve notebook, agent source and package paths.

`workspaceFileWrite` takes path, bytes and optional expected sha256.
Identical bytes are idempotent. Creating needs no expected hash.
Overwriting different content requires the current hash. Return the
file metadata. `workspaceFileRemove` takes path and expected sha256
and removes the namespace path only if that hash still holds. Answer
whether the path existed. Refuse a concurrent change. Store metadata
under `notebooks/workspace/<namespace>/<sha256 of path>`.

Limit a file or Markdown document to 64 MiB. Write content at
`notebooks/bytes/<sha256>` before publishing the document. Leave
content in place on removal. Upgrade older documents before losing any
references, creating each old path as an independent file without
overwriting an existing path, then removing the old inventory and
updating the revision under compare and swap. Keep the exact previous
revision on the migrated document so a draft begun before migration
can be saved. The next save clears that previous revision.

## Tests

Use unique names and clean up. Check independent file and Markdown
revisions, namespace boundaries, release visibility, stale writes,
invalid paths, same-name conflicts and removal of a notebook without
removing its inputs.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
