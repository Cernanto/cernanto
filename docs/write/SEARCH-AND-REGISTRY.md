# Search and the registry: the line that reaches a service no catalog lists

[Documentation](../README.md) · [Project README](../../README.md)

`cernanto search` looks for what an agent can use among the plane's own agents and in the public lists (the registry, the MCP Registry, a directory of OpenAPI documents and npm), and prints each find as the entry to write on `Uses:`. Here's the gap it closes. You look after the systems of a regional theater. Your workflows run in a visual tool whose catalog has ready-made steps for the ticketing service and for Notion, where the ushers' shifts live. The seat map is the theater's own, a small service its developer wrote, with an OpenAPI document on a host in the theater's network. You want each usher to get the sections they'll seat that night, an hour before curtain.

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

Recorded on 2026-12-05, a search for a service no example of ours reaches, its output cut to six of its eleven lines:

```sh
cernanto search notion
```

```text
USES                                              DESCRIPTION
mcp:https://mcp.notion.com/mcp                    Notion's official MCP server: search, read, and update your Notion workspace from AI tools.
mcp:NOTION_TOKENS_DIR= npx -y @foreverworks/mcp-notion@0.1.3  Search, read and write your Notion workspaces, with pages as Markdown and typed database queries.
mcp:NOTION_TOKEN= npx -y notion-mcp-server@3.6.1  Token-auth Notion MCP: pages, databases, blocks, comments, files. Runs headless in CI and agents.
openapi:https://raw.githubusercontent.com/jentic/jentic-public-apis/refs/heads/main/apis/openapi/notion.com/notion-api/2026-03-11/openapi.json  Notion API
npm:@notionhq/notion-mcp-server@^2                Official MCP server for Notion API
npm:notion-client@^8                              Robust TypeScript client for the unofficial Notion API.
```

Each line starts with the `Uses:` entry as you'd write it. A remote MCP server is written by its url, and a local one by the command that runs it with its environment in front. An OpenAPI document is written by its url, and an npm package at the major of its newest version, since the code is written against one major's API. A command runs to the end of its line, so it goes last after the colon or on a bullet of its own ([What an agent works with](../WRITING-AGENTS.md#what-an-agent-works-with)). Notion isn't among the [examples on real services](../../agents/examples/connections/README.md), and the search didn't need it to be: the theater's agent would grant the first line, Notion's official server, beside the seat map's document.

The two kinds of server handle accounts differently. A local server keeps no account: its environment rides in the source as you write it. A token you type after `NOTION_TOKEN=` is readable text in your source and in its package, and goes wherever the package goes, the registry too if you publish it. The registry's gate refuses a package with text that looks like a known kind of credential, but a known kind isn't every secret. A remote server that needs a sign-in can ask for it at the compile, since the compile lists the server's tools on the agent's behalf. The plane keeps the account from then on ([Accounts and sign-ins](ACCOUNTS-AND-SIGN-INS.md#who-asks-the-module-the-compiler-writes-or-the-agents-own-code)).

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

The package's manifest records `pg` at `8.23.1` under the grant `^8`. Its `verified` stamp, `2026-12-03T20:32:28.470Z`, is when its tests passed live against a database. One of them, in `tests/examples-connections-postgres.test.ts` of the same package, stores `x'); drop table` and the test table's name through a parameter, and reads the whole text back as a value.

The compiler used a model for that code, `claude-sonnet-5-5` at `medium` through Claude Code by the package's `provenance`. It decided once, at the compile, which calls the code makes, in what order, on what condition and with what data. The tests proved those decisions, the package keeps them, and a later compile changes only what moved. The Postgres agent asks no model at run time, so the same input takes the same path on every call. In an agent whose code asks a judgment, a fresh judgment can choose a different branch among those the code compiled. A replay of an agent that keeps a journal reuses the recorded answer. The search is where a person picks what the agent may reach, and at run time nothing chooses among the lists.

## Taking an agent from the registry

Back at the theater, say the box office wants queue numbers for the returns line on a sold-out night. Nobody there has to write that agent, since the registry holds one. The registry is a hosted service of ours with its own terms, free for the planes you run on Cernanto. `packages.cernanto.com` serves the files a search and an install read, and `registry.cernanto.com` handles sign-in and writes. It holds packages, the ones a compile writes beside a source, the examples and the platform's own agents among them. Here are three searches of it and of the plane, recorded. The first is cut to two of its twenty lines, the most a list named alone prints:

```text
$ cernanto search registry examples
USES                                  DESCRIPTION
examples/basics/counter               Hand out queue numbers from one count this agent keeps for everyone who calls it.
examples/workflows/refund-desk        Serve the storefront's refund requests as the API document describes, over http on port 8085.

$ cernanto search registry weather
nothing found for "weather" in the registry
```

The first line is the box office's agent. The third search, `cernanto search agents counter`, found the plane's own `examples/basics/counter`. Each description is the first sentence of the agent's source, cut at 240 characters, so the sentence that opens yours is what a search matches beside its id. A registry search looks for your words in a package's name, keywords and description, and a word that appears in none of them finds nothing. `weather` found nothing, though the first search's full output lists `examples/connections/open-meteo`. Its description begins "Given a place as latitude and longitude, answer tomorrow's forecast for it" and never says weather.

Before the box office takes it, read it. `cernanto contract examples/basics/counter@latest` fetches the package from the registry, checks it and prints its card. The card shows whether the package was verified live and when, its functions, its version, its digests and its license. Below that comes what the registry knows: the latest version with its downloads and stars, any deprecation, and the last five versions with yanked ones marked. It shows the command that deploys the version shown. With `-o json` it prints the manifest beside the registry's index, and `cernanto source`, `cernanto compiled` and `cernanto tests` read the source, the code and the tests the same way. A name with a version always reads the registry. A bare name reads the agent your plane runs first, then a package in your workspace, then the registry.

A published agent then comes to you three ways:

- **By its name.** From a workspace that holds neither its source nor its package, `cernanto deploy examples/basics/counter` installs the package as it is, with what it needs. It keeps the package at `.cern/examples--basics--counter.cern` under the workspace root, each slash of the id as two dashes, to commit with your agents. In the web UI, **+** and **From the registry** install one the same way. A deploy that names no version prefers what your workspace holds of an id, and asks the registry only for an id the workspace lacks.
- **On a `Uses:` line.** Name it by its id, as the basics tour's [usher](../../agents/examples/basics/usher.cern.md) names `examples/basics/formal` and `examples/basics/counter`. You can add a range, written in full: `acme/fact-check@^2.0.0` takes the highest 2.x that isn't yanked, and `acme/fact-check@^2` doesn't resolve. A compile that meets an id neither in your workspace nor in your namespace on the plane installs it from the registry. It keeps the package in the same `.cern/` folder.
- **As source.** `cernanto registry get examples/basics/counter` lays the source at `examples/basics/counter.cern.md`, its package beside it at `examples/basics/.cern/counter.cern`, and any files the source names. `cernanto registry get examples/` takes every package under the folder. It's yours from then on: a deploy lands it with nothing to compile, the next deploy amends it when you edit a sentence, and a later version in the registry no longer lands over it.

A get fetches every package and checks every path before it writes the first file. The whole get stops with `nothing was written:` and the reasons if your workspace already holds the id as source or as an installed package. A file at the same path with other content stops it too. A file already there with the same bytes is left as it is. A failure partway through the writing can leave the files written before it. A namespace holds an id either installed or deployed from a source. To turn a counter you installed by its name into source of your own, do what the refusal says. Remove `.cern/examples--basics--counter.cern`, and delete the agent from the plane with `cernanto delete examples/basics/counter`. The delete also removes the agent's memory and its traces. A get into a clean workspace needs neither step.

Whichever way a package comes, it has to be the one the index names. The index's digest is the hash of the package's manifest, and the manifest records the hash of every file. A package whose manifest or files differ is refused. A range picks the highest version that fits and isn't yanked, `^1.2.0` within major 1 and `~1.2.0` within 1.2, each from 1.2.0 up. An installed agent's card says when the registry holds a newer version. A deploy that names a version or a range, `@latest` among them, asks the registry again and replaces the kept package with the one it picked.

## Publishing an agent of yours

Publishing goes the other way. A published package's name begins with a namespace of the registry, its first segment, which has nothing to do with the [namespaces](../NAMESPACES.md) of a plane. `cernanto registry login` signs you in with GitHub in the browser, and the token lands in `~/.cernanto`. `cernanto registry namespace claim <name>` claims a namespace, first come, first served. `platform` and `local` are reserved, and `cernanto`, `examples`, `interfaces` and `connectors` are ours. An owner of a namespace adds other GitHub logins as owners or publishers, even before their first sign-in.

Deploy the agent first, so its package carries the verified stamp, then publish it at a version, `cernanto registry publish <id>@1.0.0`. The cli stamps the uploaded copy with that version and with your login as its publisher, unless `--publisher` names another. The package beside your source stays as it was. The cli refuses a package with no verified stamp and tells you to deploy it first; `--unverified` publishes it anyway, and its card then says `not verified`. The upload goes through the gate, which parses and hashes a package and never runs it. The gate refuses a package that:

- states no license
- carries a lock an install can't reproduce
- has text that looks like a known kind of credential
- takes a new name one edit away from an existing one
- has a version that isn't above the last one published

A version is three numbers, `x.y.z`, and once published it never changes. Anyone can then grant it as `<id>@^1.0.0` or install it by its name. Everything the package carries is public from then on: the source, the code, the tests, the files it was granted and any document the compile pinned. So an agent of the theater's seat map, which carries that private document, stays on the theater's own plane.

From CI, mint a token on your own machine with `cernanto registry token create <name>`, limited to the namespaces you name if you like. It's shown once. The pipeline passes it to `cernanto registry login --token-stdin` on standard input and publishes the same way. A token lasts 90 days unless you mint it for another span.

`cernanto registry yank <id>@1.0.0` marks that version not to install. The yank deletes nothing: the index keeps the version, marked yanked, and from then on an install through the index skips it, even one that names it exactly. `cernanto registry deprecate <id> <message>` marks the whole package. A deploy that installs it, or a get that takes it, prints the message as a warning and carries on, so put the name of the agent to move to in the message. A publisher of the namespace can do both. The gate is ours to run and its code is closed. It allows a publisher 30 versions and 10 new packages a day, caps a package at 200 MiB, and holds every publisher but the platform's own to those daily limits. [The cli's commands](../run/CLI.md#cernanto-registry) lists every option.

## Where it stops

A search finds what the public lists hold, and anyone can be behind an entry it finds, so judge its quality as you would any dependency's. The recorded search shows why: one of its npm finds calls itself a client for "the unofficial Notion API". The live tests prove your agent's use of the entry you chose against the real service, in the cases they run. They say nothing of how well its author maintains it. The registry has gaps of its own: there's no operator's yank yet, and no remake of the index. And whether one id should have one owner on a plane several people share is still an open question of the design.

## Try it

With Cernanto installed and `cernanto dev` running ([Quickstart](../../README.md#quickstart)), run the recorded search. Then search for the service your catalog lacks, in every list and in one:

```sh
cernanto search notion
cernanto search <your service>
cernanto search openapi <your service>
```

The lists change, so yours may print other lines. To go all the way with Notion, write a source whose `Uses:` line names `mcp:https://mcp.notion.com/mcp`, with a sentence of what to do in your Notion workspace. Sign in to Claude Code, Codex, Antigravity or Grok Build ([Coding assistants, model access and local services](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services)). Then `cernanto deploy <your agent's id>` compiles the agent and tests it on Notion, asking for a sign-in at the compile if the server needs one. Before you take a published agent, `cernanto contract examples/basics/counter@latest` prints its card from the registry. In an empty folder, `cernanto registry get examples/` brings every published example as source.

You can run the same search by hand. Take the service your catalog lacks and look it up where the search would: the MCP Registry at `registry.modelcontextprotocol.io`, Jentic's directory of OpenAPI documents on GitHub, and npm.

## Where to go next

- [OpenAPI and MCP as typed functions](OPENAPI-AND-MCP.md), for what the compile makes of an `openapi:` or an `mcp:` entry.
- [Testing](TESTING.md), for the tests that meet the real service before an agent ships.
- [What an agent works with](../WRITING-AGENTS.md#what-an-agent-works-with), for every form a `Uses:` entry takes.
- [Accounts and sign-ins](ACCOUNTS-AND-SIGN-INS.md), for the account a found service asks for.
- The cli's commands, for every option of [`cernanto search`](../run/CLI.md#cernanto-search) and [`cernanto registry`](../run/CLI.md#cernanto-registry).

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
