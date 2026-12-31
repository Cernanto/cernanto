# @cernanto/runtime

This package runs agents and workflows written in [Cernanto](https://cernanto.com), a programming language that uses plain English.

When a model chooses every step, it can skip one. Cernanto compiles your instructions into tested TypeScript. The runtime starts each copy of an agent as a separate process and handles crash recovery, scaling and tracing. Together, the runtime and the agents it runs form a Cernanto plane.

**On a laptop, install the [`cernanto`](https://www.npmjs.com/package/cernanto) CLI.** The first time you run `cernanto dev`, the CLI installs the matching runtime and starts the local plane for you.

```sh
npm install -g cernanto
cernanto dev
```

<a id="what-is-in-it"></a>

## What the package includes

- **`cernanto-agent`** starts a copy from its slot record or starts the host job from this release. It checks ownership before calling the version's generated `main(launch)`.
- **The materializer** runs in a child process each time an agent starts. It prepares the agent's code, bindings and linked runtime in a private working folder. The compiler exits before the agent loads. The process removes its folder when it exits.
- **For Linux servers**, the package includes the host launcher `cernanto-host`, the release selector `cernanto-release` and a systemd unit template.
- **`platform-release.json`** lists the platform agents in this release and the digest of each package. The installer downloads the packages from the Cernanto registry and checks them against this list.
- **`release.json`** describes the release, including the version of Node.js it uses.

Use `--help` with any command to see its options.

<a id="when-you-install-it-yourself"></a>

## Install the runtime on Linux servers

On each Linux server, use npm to install the same version of the runtime and CLI in a dedicated folder. Then run the CLI's `install-release` program. It downloads the platform packages, installs the release's version of Node.js and prepares the folder the host runs from.

```sh
V=<version>
npm install --prefix /opt/cernanto/npm/$V cernanto@$V @cernanto/runtime@$V
node /opt/cernanto/npm/$V/node_modules/cernanto/dist/install-release.js /opt/cernanto/npm/$V /opt/cernanto/releases/$V
```

For the full procedure, see [Running a plane on servers](https://github.com/cernanto/cernanto/blob/main/docs/RUNNING-A-PLANE.md).

## Versions

The CLI, runtime and platform agents share one release version. The CLI installs the matching runtime on a laptop. On servers, pin both packages to the same version across the plane. To upgrade, install the new release in its own folder. Never use `npm update` to upgrade a plane.

Local use requires Node.js 26 or later on macOS, Linux or Windows. Server deployments require Linux.

## License

Business Source License 1.1, source-available. Internal production use is permitted at any scale. Other production use is permitted unless it offers the Licensed Work on a hosted or embedded basis as a competitive offering, as defined in the Additional Use Grant. The test is a paid Product that significantly overlaps the engine's agent or workflow platform capabilities.

The grant covers managed services in customer environments and provider charges for required infrastructure or usage, or support covering the Product, including bundled charges. It also clarifies assistance with a customer's permitted use and applications that use the engine internally. Each release converts to Apache License, Version 2.0 four years after its first public distribution. The full text is in this package's `LICENSE` file, and the repository's [LICENSE](https://github.com/cernanto/cernanto/blob/main/LICENSE) is the map.
