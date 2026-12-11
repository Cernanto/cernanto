# How a release is installed: the runtime from npm names every package of its platform by its hash

[Documentation](../README.md) · [Project README](../../README.md)

Installing Cernanto takes two commands, and this guide follows what each one lays on the machine and how to check that it's what was released. Picture the machines at a small architecture studio, where one of the architects wants to try Cernanto for the permit paperwork, on the laptop that also holds the client drawings. The [Quickstart](../../README.md#quickstart) asks for Node.js 26 or later, plus `bubblewrap` and `socat` on Linux, and two commands:

```sh
npm install -g cernanto
cernanto dev
```

Before anyone types them, you want to know what lands on that laptop, and how you'd tell that what arrives is what was released. The first command lays one program from npm. The second pulls the runtime from npm and, for release 0.9.4 on a laptop, 63 packages from the Cernanto registry, so it's the one to read. You can read the list it pulls them by before you run it: `platform-release.json`, a file at the root of the npm package `@cernanto/runtime`.

Cernanto is a new programming language whose sources are plain English. You write an agent as `<id>.cern.md`, a compile has a coding assistant write its TypeScript, and a plane runs it, either your laptop under `cernanto dev` or your servers. A release is one version on three things: two packages on npm, the cli `cernanto` and the runtime `@cernanto/runtime`, and the platform's packages in the Cernanto registry, each stamped with that version. The runtime carries the record of its platform, which names every package by its hash, but it carries none of the packages. What an install will pull should be readable before it pulls anything, and here that record is a file in a package npm serves. The cli holds every package it pulls to the record, and a package that doesn't match stops the install with none of the platform written.

The cli's README gives these lines as what a first start prints, with your version in place of `<version>` and the count of packages in place of `<n>` ([First run](../../cli/README.md#first-run)). Each line is a step below, in the same order. The README's lines after the plane's address are left out here:

```text
$ cernanto dev
installing the local runtime @cernanto/runtime <version> into ~/.cernanto/runtime/<version>
pulling the platform release <version>, <n> packages, from https://packages.cernanto.com
the platform release <version> is installed
starting the local plane
landing the platform release <version>: <n> packages
the platform release <version> is landed; the plane converges it
the local plane is up: http://127.0.0.1:7434
```

## The runtime carries the record

`cernanto dev` writes a `package.json` into `~/.cernanto/runtime/<version>` that pins `@cernanto/runtime` at exactly the cli's own version, then runs npm there ([`release.ts`](../../cli/src/release.ts)). The runtime library rides inside that package and the format kit rides inside the cli, so neither is a name on npm. `cernanto dev` is the one command that installs the local runtime. Any other command that finds no plane and no runtime says so and names `cernanto dev`.

Two files at the runtime's root describe the release. Here's the first, `release.json`, from `@cernanto/runtime@0.9.4` as npm serves it:

```json
{
  "version": "0.9.4",
  "packed": "2026-12-04T12:31:49.886Z",
  "commit": "fd46c539",
  "node": "v26.13.1"
}
```

`packed` orders the releases a server holds, and `node` names the Node a server runs the release on. The second file, `platform-release.json`, is the record. It names 66 packages: every platform package of the commit the release was packed from, except the rehearsal coding assistant, `cernanto/assistant/fake`, which "answers a compile's sessions from script files, with no model" ([`platform-release.ts`](../../format/src/platform-release.ts)). Here's the record's entry for the package a laptop binds for `cernanto/documents`, the plane's records:

```json
{
  "blobDigest": "sha256:c37ca7afadaeff8d16e4068da0b10bc3610c2934e30c751cb6e51b71a9dbe210",
  "id": "cernanto/documents/sqlite",
  "packageDigest": "sha256:d88dc196f67bb20acd3c587118c3a7567e810dcaea436db63bc75b1ede655819",
  "version": "0.9.4"
}
```

`packageDigest` is the hash of the package's manifest, and it names the package's file in the registry. `blobDigest` is the hash of the file's bytes. The cli holds the bytes it downloads to it, and a plane keeps the package under that name ([The package](../inside/THE-PACKAGE.md#the-same-bytes-from-the-laptop-to-the-servers)).

## The packages that fit come from the registry

Before it pulls anything, the cli runs `platform-fit.js`, a program of the runtime it installed, to learn which packages this machine leaves out. The program answers `{store, fits, leftOut}` ([`platform-fit.ts`](../../runtime/process/src/platform-fit.ts)). A laptop's store is files and SQLite, so a laptop leaves out the cloud store's three implementors: `cernanto/documents/dynamodb`, `cernanto/objects/s3` and `cernanto/trace/reader/dynamodb`. A server whose store is DynamoDB and S3 leaves out the three laptop implementors instead. On a laptop, that leaves 63 of the 0.9.4 record's 66 packages. The rule belongs to the runtime, whose binds read the same rule, and the cli holds no copy of it ([How the machine picks the store](../inside/THE-STORE.md#how-the-machine-picks-the-store)).

Each package that fits comes from `https://packages.cernanto.com/blobs/` under its `packageDigest`. The SQLite package, for example, is `blobs/sha256-d88dc196f67bb20acd3c587118c3a7567e810dcaea436db63bc75b1ede655819.cern`. Its bytes are held to the record first ([`platform.ts`](../../cli/src/platform.ts)):

```ts
const blobDigest = sha256DigestOf(bytes);
if (blobDigest !== entry.blobDigest) {
  refuse(`its bytes hash to ${blobDigest}, the release names ${entry.blobDigest}`);
}
```

The package's manifest hash, name and version are checked against the record next. A package that fails any of these checks ends the install with `does not match the platform release: <what>; nothing was installed`. Only after every package has passed does the cli write them all into `platform.part`, along with the workspace marker and the record of what the folder holds, and then rename that folder `platform`. So a pull that failed leaves nothing a start would mistake for a platform. A later `cernanto dev` reads that folder off the disk and doesn't contact the registry.

Next, the runtime's `release-view.js` lays out `~/.cernanto/release`. It holds links to the runtime and to the platform folder, arranged as in our repository, and a `release.json` that also names the runtime folder the release was laid over. Where the system refuses a link to a file, the platform's record and its workspace marker are copied instead ([`release-view.ts`](../../runtime/process/src/release-view.ts), [`links.ts`](../../runtime/lib/src/kernel/links.ts)).

## The plane lands the platform by its record

The host job, `cernanto/host`, is a package of the platform like the rest. It starts from the view, on the same Node the cli runs on. Once the gateway answers, the cli lands the platform folder "by its record: exactly the packages the record names, as the installed packages of the platform's publisher" ([`dev.ts`](../../cli/src/dev.ts)). That publisher is `cernanto`. At every start, the cli reads the folder for this landing, checks each file against the record again, and refuses any package file the record doesn't name ([`landing.ts`](../../cli/src/deploy/landing.ts)). Nothing compiles. Each package already holds the code a compile wrote from its English source in our repository, and that code is what the plane runs ([The platform in its own language](../inside/PLATFORM-IN-ITS-OWN-LANGUAGE.md)). The cli then waits up to five minutes, until every platform agent other than the modules and the interfaces has an active version.

Here's where the first start leaves each part. The cli itself lives in npm's global prefix. After `cernanto dev down`, running `npm uninstall -g cernanto` and `rm -rf ~/.cernanto` removes all of it ([Stopping, upgrading, removing](../../cli/README.md#stopping-upgrading-removing)):

```text
~/.cernanto/
  runtime/0.9.4/                       npm's folder for the runtime
    node_modules/@cernanto/runtime/    release.json and platform-release.json at its root
    platform/                          the packages that fit, under the record of what it holds
  release/                             the view: links to both, and release.json
  dev/                                 the plane's data
```

The first start installs none of the examples. The examples and the two interfaces, `interfaces/chat` and `interfaces/email`, are packages of the registry at each release's version. No runtime carries a record of them, and 0.9.4 left out `examples/connections/jira`, which carries no verified stamp. `cernanto registry get examples/` copies the latest version of each example into a folder of yours as source. `cernanto registry get examples/@0.9.4` gets one release's examples, and `cernanto registry get interfaces/` gets the two interfaces ([Taking an agent from the registry](../write/SEARCH-AND-REGISTRY.md#taking-an-agent-from-the-registry)).

## A server takes the same release

There's no separate release archive to download. A server installs a release the way a laptop does, from npm and the registry, under `/opt/cernanto/`. It has to be there, because the runtime reads the server's machine file only for a release installed under that path, and the host's launcher chooses among the folders in `/opt/cernanto/releases` ([Install the release](../RUNNING-A-PLANE.md#install-the-release)). Write `/etc/cernanto/machine.json` first, because the install reads it to decide which packages fit. Then choose the version once and use it on every server. Your laptop's version is the `version` field in `~/.cernanto/release/release.json`, and `npm view cernanto@latest version` prints the newest:

```sh
V=0.9.4     # your laptop's release, or the one you name
npm install --prefix /opt/cernanto/npm/$V cernanto@$V @cernanto/runtime@$V
node /opt/cernanto/npm/$V/node_modules/cernanto/dist/install-release.js /opt/cernanto/npm/$V /opt/cernanto/releases/$V
```

In its help's words, `install-release` "pulls the platform's packages the runtime names that fit this server, each held to its digest, lays the release's own Node at bin/node of the release folder, and lays the release folder over the prefix, whole". The help adds: "A release folder that stands is left as it is" ([`install-release.ts`](../../cli/src/install-release.ts)). The Node it lays is the version `release.json` names. For 0.9.4 on an x64 or arm64 server, the Node archive comes from `https://nodejs.org/dist/v26.13.1/` and is checked against that folder's `SHASUMS256.txt` before any file from it is laid ([`release-node.ts`](../../cli/src/release-node.ts)). So every server of a plane runs the same Node, whatever Node the machine has of its own. A snapshot restored on another server finds the same binary at the same path, `/opt/cernanto/releases/0.9.4/bin/node`.

You can point the install at a mirror of the registry, or of nodejs.org, instead. The packages a mirror serves are still held to the runtime's record. The host's unit runs the host job on the release's Node. At a fresh plane, the controller lands the release folder's packages by its record, and its compiled code checks each file against its `blobDigest` again. It refuses a file that differs with `<id> in the release folder does not match the release's record` (`code/index.ts` in [`install.cern`](../../cernanto/controller/.cern/install.cern)).

## An upgrade moves all three

On a laptop, the cli moves first. A plane that's running keeps the release it runs, because the view is laid out again only while the plane is parked. The newer cli tells you how to move it: `the local plane runs release <running>; cernanto dev down, then cernanto dev brings it up on <own>` ([`dev.ts`](../../cli/src/dev.ts)). So:

```sh
npm install -g cernanto@latest
cernanto dev down
cernanto dev
```

That start installs the new version's runtime into its own folder, pulls its platform, lays out the view over it and lands the new record, and the plane converges to it. The plane comes back with everything it held. Your agents run on the new runtime from their next start, and none of their generated code changes until you recompile them ([Stopping, upgrading, removing](../../cli/README.md#stopping-upgrading-removing)).

On servers, install the next release beside the running one on every server, with the same two commands under the new version's folders. Then tell the plane to upgrade. This example runs from a laptop that logged in to the servers as `prod`, the name the server guide's login uses:

```sh
cernanto --context prod cluster upgrade <release>
```

The hosts go one at a time. Each drains and ends, and its unit starts the launcher again on the highest release installed. Once every host runs the new release, the controller lands its packages and the platform's agents roll to it. Each version of your agent keeps the release it was born with, so its snapshots restore on the binaries they were taken under. A new version of the agent takes the new release ([Upgrading](../RUNNING-A-PLANE.md#upgrading)). The host job doesn't roll at all. A new host job reaches a server by this upgrade and a laptop by `cernanto dev`. On a plane of one server, the controller refuses the upgrade with `this plane is one machine: its release is the host's own` (`code/index.ts` in [`execution.cern`](../../cernanto/controller/.cern/execution.cern)). On such a plane, the host runs the highest release installed each time its unit starts it ([`cernanto-host`](../../runtime/process/bin/cernanto-host)).

## Where it stops

Most of a first start's wait is the install of both coding tools, Claude Code's and Codex's, whichever coding assistant your machine already has. Nothing on the screen tells you this is happening. The two tools come with the npm dependencies of `cernanto/assistant/claude-code` and `cernanto/assistant/codex`, the platform's two coding assistant agents, which the plane installs under `~/.cernanto` during that first start.

A release that raises the store's format refuses a plane made before it. The refusal begins `the plane was written in another shape` and names the reset ([`connection.ts`](../../runtime/lib/src/kernel/connection.ts)). On a laptop, the cli may refuse first, in its own words: the plane "was made by another version of cernanto" and "cannot be carried over" ([`dev.ts`](../../cli/src/dev.ts)). On a laptop, `cernanto dev reset` removes the plane's folder, `~/.cernanto/dev`, and starts a fresh plane. Your deployed agents are removed along with their journals, settings, logins and traces. The sources and packages in your workspace stay, and `cernanto deploy` lands them again. On servers, recovery is manual. Stop every host, then empty the store (the table's items and the bucket's objects), which deletes every record, journal, package and snapshot the plane kept. Only then start the hosts again ([Installing again over a previous plane](../RUNNING-A-PLANE.md#installing-again-over-a-previous-plane)).

Both npm packages ask for some of their third-party dependencies by range. Each asks for `zod` at `^4.6.6`, for example. So two servers installed at different times can resolve different versions of those dependencies under the same release. Also, a plane upgraded from one release keeps any package the next release dropped. The rest of the limits are in [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits).

## Try it

You can read a release's record before installing it on any machine:

```sh
npm pack @cernanto/runtime@0.9.4
tar -xOf cernanto-runtime-0.9.4.tgz package/platform-release.json
```

Back at the studio, once the plane is up, follow the SQLite package from the record to its file on disk:

```sh
cat ~/.cernanto/release/release.json
ls ~/.cernanto/release/cernanto/documents/.cern
grep -B 1 -A 2 '"cernanto/documents/sqlite"' ~/.cernanto/release/platform-release.json
shasum -a 256 ~/.cernanto/release/cernanto/documents/.cern/sqlite.cern
```

The first command prints the release your plane runs, with the runtime folder it was laid over under `runtime`. The second lists `sqlite.cern` and no `dynamodb.cern`, which is the fit on your own machine. The third prints the package's entry in the record. The fourth prints the hash of the file's bytes (`sha256sum` does the same on Linux). That hash is the entry's `blobDigest` without the `sha256:` prefix, `c37ca7af…` on 0.9.4, because the cli refuses any other bytes. Then `cernanto contract cernanto/documents/sqlite` prints the plane's card for the package, and its `installed` line names the version and says `published by cernanto`.

Before you install any tool that downloads more at its first start, find the list it downloads from, and check whether it verifies each piece against that list.

## Where to go next

- [Running a plane on your own servers](../RUNNING-A-PLANE.md): the whole server procedure, including the upgrade.
- [The store](../inside/THE-STORE.md#how-the-machine-picks-the-store): the place and the fit behind what a machine holds, and the store's format.
- [The package](../inside/THE-PACKAGE.md#the-same-bytes-from-the-laptop-to-the-servers): the four hashes a package goes by.
- [The platform in its own language](../inside/PLATFORM-IN-ITS-OWN-LANGUAGE.md): the agents a release installs, read from their sources.
- [From your laptop to your servers](FROM-LAPTOP-TO-SERVERS.md): deploying your own packages onto a plane of servers.
- [The cli's commands](CLI.md#cernanto-dev): every option of the commands above.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
