<a id="how-a-release-is-installed-the-runtime-from-npm-names-every-package-of-its-platform-by-its-hash"></a>

# How Cernanto installs and verifies a release

[Documentation](../README.md) · [Project README](../../README.md)

Use Node.js 26 or later. If you use Claude Code on Linux, install `bubblewrap` and `socat` too. The [Quickstart](../../README.md#quickstart) uses two commands.

```sh
npm install -g cernanto
cernanto dev
```

The first command installs the CLI from npm. The second fetches its matching runtime and the platform packages that fit the machine. To see which packages are needed before starting, [inspect the release record](#try-it) in the runtime package.

In Cernanto, you write an agent in plain English in a file named `<id>.cern.md`. A coding assistant translates it into TypeScript. The plane runs the agent on your laptop under `cernanto dev` or on your servers.

Each release gives the same version number to the CLI (`cernanto`), the runtime (`@cernanto/runtime`) and the platform packages. The first two come from npm. The runtime includes a list of the platform packages and their hashes, so you can inspect that list before you download them from the Cernanto registry. The CLI checks each package against the list. If any package fails the check, the installation stops before writing the platform.

On the [first run](../../cli/README.md#first-run), the terminal shows the current step, its duration and the total time so far. It counts verified downloads and packages available locally. The controller registers them together, so that step shows time alone. While agents start, you can see which ones are still pending. Here is an example with Claude Code. Counts and timings vary by release and machine.

```text
$ cernanto dev
Welcome to Cernanto <version>

✓ System requirements (Node.js <version>)
First setup downloads the runtime and dependencies. Later starts reuse them.

✓ Runtime installed                           4.6s
✓ Platform packages verified (88/88)          0.8s
✓ Local services ready                        6.4s
✓ Platform packages prepared (88/88)          6.1s
✓ Platform packages registered                10.8s
✓ Platform agents active (24/24)              8.5s
✓ Web UI verified                             0.9s
✓ Welcome notebook available                  0.7s
✓ Platform ready  38.8s elapsed
✓ Claude Code connected                       0.3s
The model check uses a small amount of provider quota.
✓ Model access verified                       2.0s

Cernanto is ready!  41.1s total
```

The CLI then lists the commands to compile, deploy and call an agent, open the web UI and stop the runtime. Later starts repeat the checks and show the version, plane address and verified assistant.

Pipes and logs get plain lines, including updates every ten seconds during long steps. Local profilers can subscribe to the Node.js diagnostics channel `cernanto.dev.progress` before the CLI runs. Events include the step, status, elapsed and step times in milliseconds (`elapsedMs` and `durationMs`), and a count when available. They contain no model answers or credentials.

<a id="the-runtime-carries-the-record"></a>

## Where the runtime keeps the release record

`cernanto dev` writes a `package.json` into `~/.cernanto/runtime/<version>` that pins `@cernanto/runtime` to the CLI version, then runs npm in that folder ([`release.ts`](../../cli/src/release.ts)). The runtime package includes the runtime library, and the CLI includes the format kit. Neither is published separately on npm. Only `cernanto dev` installs the local runtime. If another command finds neither a running plane nor a runtime, it tells you to run `cernanto dev`.

The runtime includes two records. Read `release.json` for the version, packing time, source commit and Node version. The launcher uses `packed` to order installed releases. The server runs the version of Node specified by `node`.

Open `platform-release.json` to inspect the `packages` list. Each entry names an agent by `id`, gives its `version` and identifies the files to fetch and check. For a local installation, find the entry for `cernanto/documents/sqlite`.

`packageDigest` is the hash of the package's manifest, and it names the package's file in the registry. `blobDigest` is the hash of the file's bytes. The cli holds the bytes it downloads to it, and a plane keeps the package under that name ([The package](../inside/THE-PACKAGE.md#the-same-bytes-from-the-laptop-to-the-servers)).

<a id="the-packages-that-fit-come-from-the-registry"></a>

## How the CLI selects packages from the registry

The CLI runs [`platform-fit.js`](../../runtime/materialize/src/platform-fit.ts) from the installed runtime. It returns `store`, `fits` and `leftOut`. The local file and SQLite store excludes `cernanto/documents/dynamodb`, `cernanto/objects/s3` and `cernanto/trace/reader/dynamodb`. The cloud store excludes the corresponding local implementations. The runtime uses [the same rule](../inside/THE-STORE.md#how-the-machine-picks-the-store) when binding an interface.

The CLI looks up each selected package under `https://packages.cernanto.com/blobs/` by its `packageDigest`, then checks the bytes against `blobDigest` in [`platform.ts`](../../cli/src/platform.ts).

```ts
const blobDigest = sha256DigestOf(bytes);
if (blobDigest !== entry.blobDigest) {
  refuse(`its bytes hash to ${blobDigest}, the release names ${entry.blobDigest}`);
}
```

The package's manifest hash, name and version are checked against the record next. A package that fails any of these checks ends the install with `does not match the platform release: <what>; nothing was installed`. Once every package passes, the CLI writes the packages, workspace marker and inventory to `platform.part`. It then renames the folder to `platform`. This keeps an incomplete download from looking like a finished installation. On subsequent starts, `cernanto dev` reads the folder from disk without contacting the registry.

Next, the runtime's `release-view.js` lays out `~/.cernanto/release`. It holds links to the runtime and to the platform folder, arranged as in our repository, and a `release.json` that also names the runtime folder the release was laid over. Where the system refuses a link to a file, the platform's record and its workspace marker are copied instead ([`release-view.ts`](../../runtime/materialize/src/release-view.ts), [`links.ts`](../../runtime/lib/src/kernel/links.ts)).

<a id="the-plane-lands-the-platform-by-its-record"></a>

## How the installer checks the platform packages

The host job, `cernanto/host`, is a platform package. It starts from the view with the same Node.js version as the CLI. Once the plane responds, the CLI installs the platform folder "by its record: exactly the packages the record names, as the installed packages of the platform's publisher" ([`dev.ts`](../../cli/src/dev.ts)). That publisher is `cernanto`.

At every start, the CLI checks each file against the record again. It refuses any package file the record doesn’t name ([`landing.ts`](../../cli/src/deploy/landing.ts)). The plane runs the code already compiled from the English source in our repository. No compilation happens at startup ([The platform in its own language](../inside/PLATFORM-IN-ITS-OWN-LANGUAGE.md)).

The CLI then waits until all platform agents except modules and interfaces have an active version. It waits up to five minutes in total.

The CLI itself lives in npm's global prefix. The local installation has this layout. Before [removing it](../../cli/README.md#stopping-upgrading-removing), stop the plane and preserve any data you need.

```text
~/.cernanto/
  runtime/<version>/                   npm's folder for the runtime
    node_modules/@cernanto/runtime/    release.json and platform-release.json at its root
    platform/                          the packages that fit, under the record of what it holds
  release/                             the view: links to both, and release.json
  dev/                                 the plane's data
```

Install examples separately. `cernanto registry get examples/` retrieves the current collection as source with its packages. Use `cernanto registry get examples/@<version>` to select a release, replacing `<version>` with its number. `cernanto registry get interfaces/` gets the chat and email interfaces. See [Taking an agent from the registry](../write/SEARCH-AND-REGISTRY.md#taking-an-agent-from-the-registry).

## A server takes the same release

A server installs the same release from npm and the registry under `/opt/cernanto/`. The launcher looks under `/opt/cernanto/releases/`. Resolve the version once and use that value for `V` on every host. To match an installed CLI, use its `cernanto --version` output instead of looking up the latest release.

```sh
V=$(npm view cernanto@latest version)
npm install --prefix /opt/cernanto/npm/$V cernanto@$V @cernanto/runtime@$V
node /opt/cernanto/npm/$V/node_modules/cernanto/dist/install-release.js /opt/cernanto/npm/$V /opt/cernanto/releases/$V
```

[`install-release`](../../cli/src/install-release.ts) verifies the platform packages, installs the Node version in `release.json` under `bin/node` and prepares the release directory. An existing release directory is left intact. See [Install the release](../RUNNING-A-PLANE.md#install-the-release) for the host launcher and machine configuration.

You can point the install at a mirror of the registry, or of nodejs.org, instead. The packages a mirror serves are still held to the runtime's record. The host's unit runs the host job on the release's Node. At a fresh plane, the controller lands the release folder's packages by its record, and its compiled code checks each file against its `blobDigest` again. It refuses a file that differs with `<id> in the release folder does not match the release's record` (`code/index.ts` in [`install.cern`](../../cernanto/controller/.cern/install.cern)).

<a id="an-upgrade-moves-all-three"></a>

## Upgrading the CLI, runtime and platform together

On a laptop, upgrade the CLI first. The running plane keeps its current release until you stop it. Only then can the CLI update the release view. The new CLI tells you how to restart it with the message `The runtime is running Cernanto <running>. Run cernanto dev down and then cernanto dev to use <own>.` ([`dev.ts`](../../cli/src/dev.ts)). Run these commands in order.

```sh
npm install -g cernanto@latest
cernanto dev down
cernanto dev
```

On restart, the CLI installs the matching runtime in its own folder, fetches the platform packages and updates the release view and record. The plane switches to the new release and keeps its data. Your agents run on the new runtime from their next start, and none of their generated code changes until you recompile them ([Stop, upgrade, uninstall or reset Cernanto](../../cli/README.md#stopping-upgrading-removing)).

On a server, [check compatibility and back up the plane](../RUNNING-A-PLANE.md#upgrading) before installing the new release alongside the old one. With one live host, schedule a restart of the host unit. With several live hosts, install the same release on each and then run

```sh
cernanto --context prod cluster upgrade <release>
```

The hosts go one at a time. Each drains and ends, and its unit starts the launcher again on the highest release installed. Once every host runs the new release, the controller lands its packages and the platform's agents roll to it. Each version of your agent keeps the release it was born with, so its snapshots restore on the binaries they were taken under. A new version of the agent takes the new release ([Upgrading](../RUNNING-A-PLANE.md#upgrading)). The host job doesn't roll at all. A new host job reaches a server by this upgrade and a laptop by `cernanto dev`. On a plane of one server, the controller refuses the upgrade with `this plane is one machine: its release is the host's own` (`code/index.ts` in [`execution.cern`](../../cernanto/controller/.cern/execution.cern)). On such a plane, the host runs the highest release installed each time its unit starts it ([`cernanto-host`](../../runtime/materialize/bin/cernanto-host)).

## Where it stops

During the first start the runtime installs the npm dependencies of the platform agents, including the Claude Code and Codex tools, under `~/.cernanto`. This can take time before `✓ Platform ready` appears. A failed model check leaves the runtime available for configuration. Follow the printed instructions and run `cernanto dev` again.

**Preserve the old store.** A runtime that cannot read the store format refuses to start. Back up the entire stopped plane, including objects, receipts and keys. For an incompatible server installation, configure a fresh store and retain the original for recovery. A replacement server on a compatible plane rejoins the existing store. See [Installing again over a previous plane](../RUNNING-A-PLANE.md#installing-again-over-a-previous-plane).

On a laptop, `cernanto dev reset` removes deployed agents, journals and traces. It keeps settings and logins unless you add `--purge`. Your workspace files stay on disk, but deploying them again starts new agent lives.

Third-party dependencies specified by range can resolve to different versions when installed at different times. An upgrade can also retain a previously installed package that the new release omits. See [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits).

## Try it

To check a local installation against the matching npm package, run these commands in a temporary folder. For an inspection before installation, set `V` to the release number you plan to install.

```sh
V=$(cernanto --version)
archive=$(npm pack --silent "@cernanto/runtime@$V")
tar -xOf "$archive" package/release.json
tar -xOf "$archive" package/platform-release.json
```

Once the plane is up, follow the SQLite package from the record to its file on disk.

```sh
cat ~/.cernanto/release/release.json
ls ~/.cernanto/release/cernanto/documents/.cern
grep -B 1 -A 2 '"cernanto/documents/sqlite"' ~/.cernanto/release/platform-release.json
shasum -a 256 ~/.cernanto/release/cernanto/documents/.cern/sqlite.cern
```

Check that the installed release version matches the one you inspected. A local install lists `sqlite.cern` in the documents directory. Compare the last command's hex output with the SQLite entry's `blobDigest` after the `sha256:` prefix. On Linux you can use `sha256sum` for the file hash.

If a tool downloads more software on its first start, look for its download list before you install it. Check whether the tool verifies each download against that list.

## Where to go next

- [Running a plane on your own servers](../RUNNING-A-PLANE.md): the whole server procedure, including the upgrade.
- [The store](../inside/THE-STORE.md#how-the-machine-picks-the-store): the place and the fit behind what a machine holds, and the store's format.
- [The package](../inside/THE-PACKAGE.md#the-same-bytes-from-the-laptop-to-the-servers): the four hashes a package goes by.
- [The platform in its own language](../inside/PLATFORM-IN-ITS-OWN-LANGUAGE.md): the agents a release installs, read from their sources.
- [From your laptop to your servers](FROM-LAPTOP-TO-SERVERS.md): deploying your own packages onto a plane of servers.
- [CLI reference](CLI.md#cernanto-dev): every option of the commands above.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
