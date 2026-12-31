# Search and the registry: the line that reaches a service no catalog lists

[Documentation](../README.md) · [Project README](../../README.md)

`cernanto search` looks for dependencies on your plane and in the public catalogs. It searches the Cernanto registry, the MCP Registry, a directory of OpenAPI documents and npm. Each result shows what to put on the `Uses:` line. You look after the systems of a regional theater. Your workflows run in a visual tool whose catalog has ready-made steps for the ticketing service and for Notion, where the ushers' shifts live. The seat map is the theater's own, a small service its developer wrote, with an OpenAPI document on a host in the theater's network. You want each usher to get the sections they'll seat that night, an hour before curtain.

The catalog has no step for the seat map, so you wire the request yourself. In n8n that's the HTTP Request node: you set the method, the URL, the authentication, the query parameters, the headers and the body, or import them from a curl command ([the node's documentation](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/)), with the seat map's document open in another window. The step takes no types from that document and no test against the seat map. The catalog decides which steps come ready-made and typed, and the seat map is a request you fill in field by field. Our own comparison says when that's the right trade: "Choose a visual tool when its editor, catalog of ready-made app connections or hosted service fits your team" ([Comparing with n8n, Make, Zapier or Power Automate](../COMPARISONS.md#comparing-with-n8n-make-zapier-or-power-automate)).

Hand the job to an agent written the usual way, a model in a loop with tools, and the limit moves one step over. The model reaches the tools someone wrapped for it: an MCP server for Notion and, for the seat map, a function whose JSON schema somebody wrote by hand, the way the tools of Cernanto's [comparison loop](../../agents/examples/comparison/loop/refund-loop.ts) were written. It chooses among them again on every run. I don't want what my agent can reach to depend on what someone had time to wrap.

No catalog decides what an agent can reach in Cernanto, a new programming language whose sources are plain English. A private API is granted by its own document's address on a source's `Uses:` line, beside a sentence of the work. The README shows it for an internal API, in an illustration that was never compiled:

```md
# Order Lookup

Uses: openapi:https://orders.acme.internal/openapi.json

Given an order id, answer its status and its total.
```

For the theater, that line would name the seat map's document. The method and address of each call would then come from the document itself, and their parameters and bodies would be typed by it. The compile pins the document and turns its operations into typed functions with no model, and your coding assistant decides the calls once, at the compile. Before the agent ships, the tester on the plane runs the tests a second session wrote, against the real seat map. For a public service, one command, `cernanto search`, reads npm, the MCP Registry, Jentic's directory of public OpenAPI documents, the Cernanto registry and the agents a source in your namespace can use. It prints each find as the entry to write on `Uses:`. And what one team makes and proves, another installs from the registry, or takes as source to change.

## One search, every list

To look for a service, enter its name. For example, to find ways to connect to Notion, run

```sh
cernanto search notion
```

Look at the `USES` column. A result such as `mcp:https://mcp.notion.com/mcp` describes a remote server. A line beginning `npm:` identifies a package. The available entries and versions can change.

Each line starts with the `Uses:` entry as you'd write it. A remote MCP server is written by its url, and a local one by the command that runs it with its environment in front. An OpenAPI document is written by its url, and an npm package at the major of its newest version, since the code is written against one major's API. A command runs to the end of its line, so it goes last after the colon or on a bullet of its own ([What an agent works with](../WRITING-AGENTS.md#what-an-agent-works-with)). Notion isn't among the [examples on real services](../../agents/examples/connections/README.md), and the search didn't need it to be: the theater's agent would grant the first line, Notion's official server, beside the seat map's document.

A local MCP server receives the environment values written on its command line. Those values are part of your source and package. Never put an access token there. With a remote server, the compiler may request sign-in when it reads the server's tool list. See [Accounts and sign-ins](ACCOUNTS-AND-SIGN-INS.md).

The lists print in a fixed order, at most five finds from each. First come the agents a source in your namespace may grant, the namespace's own and the platform's, then the registry, the MCP Registry, Jentic's directory and npm. In a search of every list, an agent your plane runs prints once, on the plane's line, even where the registry lists it too. A first word that names a list (`agents`, `registry`, `mcp`, `openapi` or `npm`) searches that list alone, up to twenty finds, so `cernanto search mcp notion` prints servers only. A list's name alone, as in `cernanto search npm`, is searched as text in every list. The MCP Registry matches part of a server's name, so several words go to it as one name joined by dashes. The search offers one of its servers only in a form a `Uses:` line can carry and a plane can reach. A remote server qualifies when it speaks streamable HTTP at a concrete http or https address that needs no header except a sign-in's, and a local one when an `npx` command runs its npm package.

The cli reads the public lists itself, and the request carries nothing about your plane. npm and the MCP Registry get the words you typed, and the registry's summary and Jentic's list are fetched whole and searched on your machine. A list that can't be read is named with the reason, the others still print, and the command exits with 3. The web UI's `Uses:` field searches the same lists from the browser ([Writing an agent here](../UI.md#writing-an-agent-here)).

## From the line to the code

A document, or a server's listing of tools, is pinned in the package and turned into typed functions with no model ([OpenAPI and MCP as typed functions](OPENAPI-AND-MCP.md#how-a-grant-becomes-a-typed-function)). An npm package is installed at the newest version its grant allows and kept with the lock of its closure. Later compiles keep that version until a `--recompile`, or until you edit the grant so it no longer allows it. Your coding assistant writes the calls, and the type-check holds them to the types. A second session then writes tests from the source and the contract without seeing the code, and the tester on the plane runs them against the real service. When a test fails, a triage judges where the fault lay. A fault in the code or the tests gets a fix and the round runs again; a fault in the platform reruns the round once with no edit ([Testing](TESTING.md#where-the-tests-come-from-and-where-they-run)).

A driver from npm meets n8n's rules for verified community nodes. A thread on its community, ["Verified community nodes cannot implement MongoDB wire-protocol integrations"](https://community.n8n.io/t/314477), asks n8n's team for the supported path for a database integration that needs a wire-protocol driver. One reply says "There is no supported path for this today." Another explains that "verified community packages cannot include external dependencies, so the official `mongodb` driver cannot pass the current verified-node route". Among the thread's answers is an unverified community node, which self-hosted users install themselves. In Cernanto a driver is one more entry on `Uses:`.

Cernanto's [Postgres example](../../agents/examples/connections/postgres.cern.md) grants the `pg` driver beside the auth agent, through which it asks for the database's account:

```md
Uses:

- cernanto/auth
- npm:pg@^8
```

Its source says what to do with a statement: "Given a statement and its parameters separately, run it against the account's database and answer the rows as objects, named by their columns, and the number of rows the statement touched; a parameter is a value, never part of the statement, whatever it contains." The compiled code imports `pg`. Its one function, `query`, hands the driver the statement and the parameters as separate arguments (`code/index.ts` in `agents/examples/connections/.cern/postgres.cern`):

```ts
const raw: unknown = await client.query(sql, params);
```

The manifest records which version of `pg` was installed for the grant. Inspect `tests/examples-connections-postgres.test.ts` inside the same package. One case stores a string that looks like SQL through a parameter and checks that the same text comes back. The Postgres agent uses the database driver at runtime and needs no model for that query.

## Taking an agent from the registry

For a queue at the box office, start by looking for a counter. Search the registry for published packages and the plane for agents already deployed.

```sh
cernanto search registry counter
cernanto search agents counter
```

Look for `examples/basics/counter` and read its description. The registry matches names, keywords and descriptions. An empty result can reflect the words used in a listing. Try a package name or a more specific term before ruling out a service. The first sentence of your own source supplies the agent description, up to 240 characters.

Run `cernanto contract examples/basics/counter@latest` to see how to call the published counter. The CLI downloads the package and checks its contents before it reads the contract. To see which agents and tools the package uses, run `cernanto map examples/basics/counter@latest`. A registry package cannot tell you which agents in your namespace use it. To see those agents after deployment, run `cernanto map examples/basics/counter`.

A name with a version always reads the registry. For a bare name, the CLI first looks for the deployed agent, then for a package in your workspace, then in the registry. The same rule applies to `cernanto source`, `cernanto compiled` and `cernanto tests`.

A published agent then comes to you three ways:

- **By its name.** From a workspace that holds neither its source nor its package, `cernanto deploy examples/basics/counter` installs the package as it is, with what it needs. It keeps the package at `.cern/examples--basics--counter.cern` under the workspace root, each slash of the id as two dashes, to commit with your agents. In the web UI, **+** and **From the registry** install one the same way. A deploy that names no version prefers what your workspace holds of an id, and asks the registry only for an id the workspace lacks.
- **On a `Uses:` line.** Name it by its id, as the basics tour's [usher](../../agents/examples/basics/usher.cern.md) names `examples/basics/formal` and `examples/basics/counter`. You can add a range, written in full: `acme/fact-check@^2.0.0` takes the highest 2.x that isn't yanked, and `acme/fact-check@^2` doesn't resolve. A compile that meets an id neither in your workspace nor in your namespace on the plane installs it from the registry. It keeps the package in the same `.cern/` folder.
- **As source.** Run `cernanto registry get examples/basics/counter` to download the source to `examples/basics/counter.cern.md` and the package to `examples/basics/.cern/counter.cern`. The command also downloads any files the source names. To get every package under the folder, use `cernanto registry get examples/`.

  You now control the local copy. You can deploy it without compiling. If you edit a sentence, the next deploy updates the code. Later registry releases won’t overwrite your copy.

A get fetches every package and checks every path before it writes the first file. The whole get stops with `nothing was written:` and the reasons if your workspace already holds the id as source or as an installed package. A file at the same path with other content stops it too. A file already there with the same bytes is left as it is. A failure partway through the writing can leave the files written before it. A namespace holds an id either installed or deployed from a source. To turn a counter you installed by its name into source of your own, do what the refusal says. Remove `.cern/examples--basics--counter.cern`, and delete the agent from the plane with `cernanto delete examples/basics/counter`. The delete also removes the agent's memory and its traces. A get into a clean workspace needs neither step.

Whichever way a package comes, it has to be the one the index names. The index's digest is the hash of the package's manifest, and the manifest records the hash of every file. A package whose manifest or files differ is refused. A range picks the highest version that fits and isn't yanked, `^1.2.0` within major 1 and `~1.2.0` within 1.2, each from 1.2.0 up. A deploy that names a version or a range, `@latest` among them, asks the registry again and replaces the kept package with the one it picked.

## Publishing an agent of yours

The first segment of a published ID is a registry namespace, independent of a plane's [deployment namespaces](../NAMESPACES.md). Run `cernanto registry login` to sign in with GitHub, then `cernanto registry namespace claim <name>` to claim an available name. The registry reserves `platform` and `local`. An owner can add GitHub users as owners or publishers.

For an agent with live tests, deploy and verify it first. Then run `cernanto registry publish <id>@1.0.0`. The CLI stamps the uploaded copy with that version and your login or the publisher named with `--publisher`. Your local package stays unchanged.

The CLI allows loop packages without a live verification stamp. For other packages without a stamp, including workers and interfaces, publishing requires `--unverified`. For a testable package, this flag skips the protection of a verified result. The registry inspects the package without running it and refuses a package that

- states no license
- carries a lock an install can't reproduce
- has text that looks like a known kind of credential
- takes a new name one edit away from an existing one
- has a version that isn't above the last one published

A version is three numbers, `x.y.z`, and once published it never changes. Anyone can then grant it as `<id>@^1.0.0` or install it by its name. Everything the package carries is public from then on: the source, the code, the tests, the files it was granted and any document the compile pinned. So an agent of the theater's seat map, which carries that private document, stays on the theater's own plane.

From CI, mint a token on your own machine with `cernanto registry token create <name>`, limited to the namespaces you name if you like. It's shown once. The pipeline passes it to `cernanto registry login --token-stdin` on standard input and publishes the same way. A token lasts 90 days unless you mint it for another span.

`cernanto registry yank <id>@1.0.0` marks that version not to install. The yank deletes nothing: the index keeps the version, marked yanked, and from then on an install through the index skips it, even one that names it exactly. `cernanto registry deprecate <id> <message>` marks the whole package. A deploy that installs it, or a get that takes it, prints the message as a warning and carries on, so put the name of the agent to move to in the message. A publisher of the namespace can do both. The gate is ours to run and its code is closed. It allows a publisher 30 versions and 10 new packages a day, caps a package at 200 MiB, and holds every publisher but the platform's own to those daily limits. [The cli's commands](../run/CLI.md#cernanto-registry) lists every option.

## Where it stops

Check the publisher, permissions, maintenance and license before granting a dependency. A successful live test exercises the cases in the suite. It cannot establish that a package is trustworthy or will keep working after a service changes.

## Try it

With the CLI installed and the [plane running](../../README.md#quickstart), compare a general search with one limited to OpenAPI. Substitute the service name in the last two commands.

```sh
cernanto search notion
cernanto search <your service>
cernanto search openapi <your service>
```

The lists change, so yours may print other lines. To go all the way with Notion, write a source whose `Uses:` line names `mcp:https://mcp.notion.com/mcp`, with a sentence of what to do in your Notion workspace. Configure a coding assistant ([Coding assistants, model access and local services](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services)). Then `cernanto deploy <your agent's id>` compiles the agent and tests it on Notion, asking for a sign-in at the compile if the server needs one. Before you take a published agent, `cernanto contract examples/basics/counter@latest` prints its card from the registry. In an empty folder, `cernanto registry get examples/` brings every published example as source.

You can run the same search by hand. Take the service your catalog lacks and look it up where the search would: the MCP Registry at `registry.modelcontextprotocol.io`, Jentic's directory of OpenAPI documents on GitHub, and npm.

## Where to go next

- [OpenAPI and MCP as typed functions](OPENAPI-AND-MCP.md), for what the compile makes of an `openapi:` or an `mcp:` entry.
- [Testing](TESTING.md), for the tests that meet the real service before an agent ships.
- [What an agent works with](../WRITING-AGENTS.md#what-an-agent-works-with), for every form a `Uses:` entry takes.
- [Accounts and sign-ins](ACCOUNTS-AND-SIGN-INS.md), for the account a found service asks for.
- The cli's commands, for every option of [`cernanto search`](../run/CLI.md#cernanto-search) and [`cernanto registry`](../run/CLI.md#cernanto-registry).

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
