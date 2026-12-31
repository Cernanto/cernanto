# The package: the code ships with the English that asked for it

[Documentation](../README.md) · [Project README](../../README.md)

`...(tel === undefined ? {} : { phone: tel }),` is the line in the HubSpot example's code that keeps a saved phone number when an enquiry comes in without one. Here's how a line like it gets lost. You maintain the sales tools at a company that sells ovens and fridges to restaurants. A coding assistant wrote you the agent that copies each enquiry from your website into HubSpot, and halfway through that chat you caught a bug. The website omits fields the customer leaves blank. The agent sent an empty phone number instead. A chef's second enquiry wiped out the number a salesperson had saved after their call. You asked for an enquiry with no phone to leave the stored number alone, the assistant changed a line, and the code went into git, where it worked all summer. In November a newer model is asked to add the restaurant's number of covers. Nothing beside that line says anyone asked for it, and the tests from the chat only ever create a contact from nothing. The rewrite fills each missing field with an empty string, which HubSpot's own API document says clears a property. By Friday the sales team is finding contacts with no phone where a number used to be.

Keeping the code in git was right: it's what runs, and git keeps every version of it. What git never held is the request, which went with the chat, or a test that fails without that line. Sean Grove of OpenAI described the habit in his 2025 talk [The New Code](https://www.youtube.com/watch?v=8rABwKRsec4): we keep the generated code and delete the prompt, and that feels, he said, like "you shred the source and then you very carefully version control the binary." I trust a rule in code once I can point to the sentence that asked for it and the test that fails without it.

Each agent of Cernanto, a new programming language whose sources are plain English, ships as one file, its package, which keeps both. The repository's HubSpot example asks for the scene's rule in a clause of its source (`agents/examples/connections/hubspot.cern.md`):

```md
Given a contact's email, first and last name, and optionally a
phone and a company, create the contact, or update the one that
already has that email, and answer it as found; an update that gives
no phone or company leaves the stored ones as they were.
```

Its package, `agents/examples/connections/.cern/hubspot.cern`, carries that source beside a test that a second session wrote from it without seeing the code. The test creates a contact with the phone `555-0100`, updates it with a new name and no phone, and checks what's left (`tests/examples-connections-hubspot.test.ts`, with the checks of the id and the names cut):

```ts
const c2 = await upsertContact(email, 'Augusta', 'King');
assert.equal(c2.phone, '555-0100', `phone kept: ${JSON.stringify(c2)}`);
assert.equal(c2.company, 'Analytical', `company kept: ${JSON.stringify(c2)}`);
```

That's the test that fails without the rule. By HubSpot's own document, an update carrying an empty phone would clear the number, and `c2.phone` would no longer read `555-0100`. The code the coding assistant wrote from the source leaves a phone the call didn't give out of the update (`code/index.ts` in the same package, where `tel` is the phone argument):

```ts
const properties: { [key: string]: string } = {
  email: mail,
  firstname: first,
  lastname: last,
  ...(tel === undefined ? {} : { phone: tel }),
  ...(org === undefined ? {} : { company: org }),
};
```

The package also holds the contract and the dependency versions used by the compiler. Its manifest records the coding assistant and live verification when applicable. The package is an uncompressed tar archive that you can inspect without a running plane.

## How a package is written

When a deploy compiles a task like this one, a session of your coding assistant, Claude Code, Codex, Antigravity, Grok Build or OpenCode, writes the code. The code has to pass the compiler's gates: the type-check and the static scans. A second session writes the tests from the source and the contract, and never sees that code. The tester is a temporary agent on the plane, which runs your agents on a laptop or on your own servers. It runs those tests against the agent and the real HubSpot.

When a test fails, a triage reads the failure against the source and decides which side is at fault. A code verdict sends a fix to the session that wrote the code, and a tests verdict sends one to the session that wrote the tests. Then the round runs again, up to three repairs by default. A platform verdict runs the round once more with no edit, and a second platform verdict fails the compile ([When a test fails: the triage](INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)).

When the tests pass, the compile writes the package with that moment as its verified stamp. The deploy puts the package in the `.cern/` folder beside the source, and you commit the two together. A later compile starts from that package and changes only what moved.

Read `provenance` in the manifest of the package you are deploying. This command works from the root of a checkout.

```sh
tar -xOf agents/examples/connections/.cern/hubspot.cern cernanto.json
```

The `assistant` entry identifies the tool, model and effort. Look for `verified.at` to see when that package passed live verification.

`attempts` counts the code phase's attempts, each a run of the gates over the code, most of them after a turn of the session; a check of code written before records one with no session ([`code-phase.cern.md`](../../cernanto/compile/code-phase.cern.md)). `triageCount` counts the repairs a triage asked of the code when the tests didn't type-check against it. The live rounds are counted separately, in the compile's report, so a zero here doesn't tell you how many rounds ran.

## The model decided once

That session decided at the compile how a contact is written. The code searches by email, then sends an update or a create. Either one carries the email and both names, plus the phone and the company only when the call gave them. No model is asked when the agent runs. The path depends on what the call gives and on what HubSpot already holds, so the same arguments create the contact on the first call and update it on the second. Every update follows the same field rule.

An agent written the usual way, a model with a prompt and tools, also keeps its English, as the prompt. That's useful when nobody can write the route down in advance. But its model chooses the steps again on every run, "the model, choosing tools turn by turn" in the words of the [comparison example](../../agents/examples/comparison/README.md). Some sources do call for a judgment, as that example's refund desk does twice: once about what the customer is asking for, and once about whether the item is unused. The compiled code then asks a model one typed question and branches on its answer. A fresh judgment can still be wrong, and a replay reuses the recorded answer ([Judgments](../write/JUDGMENTS.md#the-model-decided-once)).

In Cernanto, November's change would be a sentence added to the source. The compile edits the code it already tested. Where the change touches the tests, the session that updates them is told by its doctrine to "keep every test that still holds". Every test then runs live again before the package ships. In [Inside a compile](INSIDE-A-COMPILE.md#three-more-deploys-and-what-each-one-kept), a change to a fee's cap had the seventh day of grace checked again, though the edit never mentioned it.

To have a new model regenerate the code from the source, deploy with `--recompile`. The compiler uses the coding assistant configured on the plane and the compiler’s default model. You can’t choose a model in the deploy command. [Why Cernanto](../WHY-CERNANTO.md#keep-the-source-you-meant) sets the terms: "Recompilation can produce different code; it must pass the same applicable checks." Until then the package is what runs, and [Writing agents](../WRITING-AGENTS.md#your-project) says why you keep it: "A recompile costs minutes and money and never answers the same code twice, so the package is the record of what was verified."

## What the package holds

Run `tar -tf agents/examples/connections/.cern/hubspot.cern` from a checkout. Look for these entries. The hash suffix of the document can change when the input document changes.

```text
cernanto.json                               manifest
agent.cern.md                               source
contract.d.ts                               public declarations
code/index.ts                               implementation
tests/examples-connections-hubspot.test.ts  live tests
openapi/api.hubspot.com-<hash>.json         pinned API document
```

The document filename includes the first four hex characters of `documentHash`, computed over the original response. The file inside the package is formatted JSON. Its entry in `record` hashes those stored bytes, so the hashes may differ. See [How a grant becomes a typed function](../write/OPENAPI-AND-MCP.md#how-a-grant-becomes-a-typed-function).

Other agents' packages hold more entries:

- An agent that grants npm packages adds npm's own `package-lock.json` at the root.
- A file the source grants goes under `files/`.
- An MCP server's tool listing goes under `mcp/`, as `mcp/deepwiki.listing.json` does in DeepWiki's package.
- When the tests grant npm packages, the tests' own lock comes last in `tests/`.

Some things are left out on purpose. A package carries no `node_modules` and nothing else a machine can produce from what's in it: no JavaScript stripped from the code, and no module written from a document. HubSpot's code imports `./openapi/hubapi.js`, and no such file is in the list. The plane writes it from the pinned document when it lays the package out. The counter has no grants, so it needs none of those dependency files.

## The manifest, field by field

`cernanto.json` is JSON with its keys sorted at every depth. Here's each field, with HubSpot's value where it's short, or another package's where HubSpot's is empty:

| Field                               | What it holds                                                                                                                                                                                                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`, `type`, `version`           | The agent's id, its type and its version. The version is `0.0.0` in a package compiled from your source; a registry's copy carries the published version. HubSpot's: `examples/connections/hubspot`, `task`, `0.0.0`.                                                                                              |
| `packageFormat`, `target`           | The archive format and execution target. A compiled procedure targets TypeScript on Node. A loop uses English instructions on the loop runtime.                                                                                                                                                                    |
| `description`                       | The source's first sentence, cut to 240 characters. Absent when the source has no such sentence.                                                                                                                                                                                                                   |
| `functions`                         | The exported functions, which are the agent's API. HubSpot's has four, `upsertContact` among them.                                                                                                                                                                                                                 |
| `sourceHash`, `contractHash`        | The hash of the source's text, and of the contract's when there is a contract.                                                                                                                                                                                                                                     |
| `contractCompatibleWith`            | Earlier contract hashes that the package still accepts. A caller pinned to one of these hashes can continue to use it.                                                                                                                                                                                             |
| `uses`                              | Each agent the source grants, by its id, with the hash of the contract the code was written against where the compile knew it. No kind stands beside it: what kind of agent it is, is that agent's own to say. Empty in HubSpot's, which grants no agent.                                                          |
| `implements`                        | Each interface the agent implements, by its contract's hash, or an OpenAPI document it serves, by the document's hash and its file. [`examples/basics/formal`](../../agents/examples/basics/formal.cern.md) implements `examples/basics/greeting`.                                                                 |
| `npm`, `openapi`, `mcp`, `files`    | The world the code was compiled against: each npm package with the version installed, each document and each MCP server's tool listing by its hash and file, and each granted file. HubSpot's `openapi` entry also keeps the sign-in steps and the scopes.                                                         |
| `tests`                             | What the tests were written against: the hash of the contract and of the Tests section, the agents the tests call (HubSpot's list the agent itself) and their own npm versions. When the tests replaced an agent with a mock, it also lists that agent with the hash of the contract the mock was written against. |
| `record`, `contentDigest`           | The hash and size of every file except the manifest and an optional `cernanto.sig`, and the hash of that record.                                                                                                                                                                                                   |
| `provenance`                        | The coding assistant with its model and effort, the attempts and the triage count, the compiler and its doctrine (the instructions its sessions read), the tools' versions, and the verified stamp.                                                                                                                |
| `license`, `copyright`, `publisher` | The source's license and copyright, and the publisher a registry stamp adds.                                                                                                                                                                                                                                       |

## The same bytes from the laptop to the servers

The tar writer is deterministic:

- It writes ustar's 512-byte blocks, with the owner and the modification time zero in every header.
- The entries come in a fixed order: the manifest, npm's lock, the source and the contract, then the files of `code/`, `tests/`, `files/`, `openapi/` and `mcp/`. Each folder is sorted by path, with the tests' own lock last in `tests/`.
- The manifest's keys are sorted by their character codes, with two-space indentation and a final newline.

So a compile writes the same inputs to the same bytes on any machine. One writer differs: stamping a version for the registry sorts a folder's files by the machine's locale. Two machines in different locales can stamp one package into two different files.

A package goes by four hashes, and each moves for its own reasons:

| Hash                               | What it names                                                                                                                                                | What moves it                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| the whole file's hash              | the package on a plane, which keeps it and lands it under this name                                                                                          | any byte, including a verified stamp or a version         |
| the manifest's hash                | the package in the registry's index; through the record, it covers every file but an optional `cernanto.sig`, whose change moves the whole file's hash alone | any field of the manifest, and so any file                |
| `contentDigest`, the record's hash | the content, the same across compiles                                                                                                                        | a byte of a recorded file; a stamp or a version leaves it |
| the deploy identity                | the package without its verified stamp                                                                                                                       | everything but that stamp                                 |

A version stamped for the registry, or a verified stamp added after the proof, rewrites the manifest alone. The first two hashes move and the content digest stays. A verified stamp leaves the deploy identity as it was, too.

The cli and the plane check a package before they use it. They hold every file to the record, the record to the content digest, the source to `sourceHash`, the contract to `contractHash` and the npm versions to the lock. The cli's reader and the reader that lays a package out on the plane refuse a file one byte off its record. They refuse the whole package with it, in the same words: `<path> does not match the record; the package is corrupt or edited`. So the rule in [Writing agents](../WRITING-AGENTS.md#your-project), never edit a package, has a program behind it.

A deploy compares the source hash, license and copyright lines, granted files and contract pins with the package. A current, verified package can land without a compile. A normal deploy can verify an unstamped source package. Workers, interfaces and [loops](../write/LOOP-AGENTS.md) have no live verification stamp. A loop package carries instructions and a contract and uses an assistant at runtime.

On the plane, the packages agent, `cernanto/packages`, keeps the bytes in slices among the plane's objects, under the whole file's hash. It commits them by writing a record last. A process that fetches the bytes checks them against that hash.

Promotion is a deploy of the same commit onto another plane, your servers' after your laptop's, or into another namespace. In Writing agents' words, "the bytes the first verified land as they are". A package from the public registry lands the same way and must match the hash its index names ([Search and the registry](../write/SEARCH-AND-REGISTRY.md#taking-an-agent-from-the-registry)). So do Cernanto's own platform agents. Each is a package beside its source under `cernanto/`, pulled from the registry when a release is installed.

To roll back, check out an earlier commit and deploy it. Each package that still meets the rules above deploys unchanged. If its pinned dependencies no longer match, the package needs a new compile.

## What the plane makes from it

Every time a copy starts, `cernanto-agent` gives it a new working folder. A child process runs `cernanto-agent --materialize`. The compiler and package readers leave with the child before the agent starts. Two copies of the same version have separate working files even on the same machine.

- The runtime converts TypeScript to JavaScript and identifies the direct uses of clocks, timers and randomness that replay must recognize.
- The materializer selects how the copy runs. Tasks replay individual calls. Services restore their shared memory by replaying calls in order. An interrupted job call fails. A worker resumes the run the controller assigned it.
- The runtime writes `./os.js` and the functions that connect this agent to its dependencies. It prepares the list of linked providers for each interface. Changing the default provider still takes effect at the next bind.
- The materializer prepares bindings for OpenAPI operations and MCP tools. For each HTTP operation it serves, the version has a route, a function and the rules for reading inputs and writing responses. Arguments and credentials come from each request.
- The granted files go under `assets/`.
- The host can reuse an npm dependency tree installed from the same lock. Each process gets its own links to that tree.
- The runtime is linked.
- Each module the agent links is laid out from its own package inside the agent's folder, so it runs in the agent's process.

Before it runs the code, the launcher checks that the copy still owns its slot. It calls the generated `main(launch)` with the facts of this copy. The runtime library linked into the version opens the store and installs the process hooks before it loads the agent. A call made while a module loads therefore sees the same environment as a later call.

On exit the process removes its working folder. The host also removes the folder of a copy it finds dead. A snapshot restore prepares the package again at the path the saved process expects, including when the copy moves to another host. Store anything that needs to outlive the process outside its working folder.

The tester that proved the agent was laid out the same way, from the package it proved. Some things stay out of a package because the runtime every process links, and the plane itself, keep them. The journal, which records the calls of a task, a service and a worker, is one. The traces and the snapshots are the others ([The journal and snapshots](JOURNAL-AND-SNAPSHOTS.md)).

## Recorded: HubSpot's package, read back with no plane

The manifest's `contentDigest` covers the record of packaged files. Its `sourceHash` matches the hash of `agent.cern.md` in that record. You can inspect the source without contacting a plane.

```sh
cernanto source agents/examples/connections/.cern/hubspot.cern
```

```md
# HubSpot

Uses:

- openapi:https://api.hubspot.com/public/api/spec/v2/specs/release/22154/version/3
```

The source includes the phone-number rule and the license. Compare the entire file with the copy in your checkout using `cmp`. Equal files produce no output.

```sh
cernanto source agents/examples/connections/.cern/hubspot.cern | cmp - agents/examples/connections/hubspot.cern.md
```

So a teammate who has only the package still has the English that a better model would start from. With `--to <folder>`, the same command writes the source into a folder with the files it names, laid out as a workspace.

## Where it stops

A package keeps the world as it stood at the compile. HubSpot's document is the one the compile fetched, so a change HubSpot makes to it reaches the agent only at its next compile. The tests prove only the cases they ran. The clause and its test cover an update that leaves the phone out. An empty string passed as the phone is sent as it is, and HubSpot's document says that clears the field. If your form sends empty fields, that needs a sentence of its own in the source.

A package includes the npm lockfile for any granted npm packages. A machine that needs to install dependencies without direct npm access needs a mirror. The package reader also checks `packageFormat`. If it refuses an incompatible archive, use a matching tool to extract any files you need and recompile from the source for the new format. See [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits).

## Try it

From the root of a clone, with nothing running:

```sh
tar -tf agents/examples/connections/.cern/hubspot.cern
tar -xOf agents/examples/connections/.cern/hubspot.cern cernanto.json
tar -xOf agents/examples/connections/.cern/hubspot.cern agent.cern.md | shasum -a 256
```

The first command lists the entries. The second prints the manifest with its pins and `provenance`. Compare the third command's output with `sourceHash`. On Linux use `sha256sum`. To see the simpler layout of an agent with no grants, run `tar -tf agents/examples/basics/.cern/counter.cern`.

With the cli installed ([Quickstart](../../README.md#quickstart)), `cernanto source`, `cernanto compiled`, `cernanto tests` and `cernanto contract` read the same file with no plane. The `cmp` pipe above compares the whole source with the tree's.

Then trace `deleteContact` the way this guide traced the phone. The source asks to "Remove a contact by its id and answer whether it was there." In the tests, find the two removals of the same id and the answers each one expects. In `code/index.ts`, find the comment that says why the function reads the contact before it removes it.

You can try the idea without Cernanto. Pick a condition in code a coding assistant wrote for you, one that looks as if it could be deleted. Then look for the sentence that asked for it and the test that fails without it. Those are the two things I'd hand the next model.

## Where to go next

- [Inside a compile](INSIDE-A-COMPILE.md#when-the-code-is-written-again), for what makes a compile write a package again.
- [Testing](../write/TESTING.md#what-passed-is-kept), for how the tests a package carries are written, run and kept.
- [Contracts](CONTRACTS.md), for the hashes under `uses` and what happens when a contract moves.
- [Search and the registry](../write/SEARCH-AND-REGISTRY.md#publishing-an-agent-of-yours), for publishing a package and the stamp it gets.
- [Running on several servers without changing the agent](../run/SEVERAL-SERVERS.md), for one package on several servers.
- [Your project](../WRITING-AGENTS.md#your-project) in Writing agents, for the `.cern/` folders and committing a package.
- [The cli's commands](../run/CLI.md#cernanto-source), for every option of `cernanto source`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
