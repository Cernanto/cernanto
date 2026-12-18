# The package: the code ships with the English that asked for it

[Documentation](../README.md) · [Project README](../../README.md)

`...(tel === undefined ? {} : { phone: tel }),` is the line in the HubSpot example's code that keeps a saved phone number when an enquiry comes in without one. Here's how a line like it gets lost. You keep the sales tools at a company that sells ovens and fridges to restaurants. A coding assistant wrote you the agent that copies each enquiry from your website into HubSpot, and halfway through that chat you caught a bug. The website leaves out a field nobody filled in, and the agent sent an empty phone instead, so a chef's second enquiry wiped out the number a salesperson had saved after their call. You asked for an enquiry with no phone to leave the stored number alone, the assistant changed a line, and the code went into git, where it worked all summer. In November a newer model is asked to add the restaurant's number of covers. Nothing beside that line says anyone asked for it, and the tests from the chat only ever create a contact from nothing. The rewrite fills each missing field with an empty string, which HubSpot's own API document says clears a property. By Friday the sales team is finding contacts with no phone where a number used to be.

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

The package also holds the contract and the pins of the world the code was compiled against. It names who wrote the code, `claude-sonnet-5-5` through Claude Code, and when its tests passed live against a HubSpot account, `2026-12-01T08:20:52.420Z`. It's an uncompressed tar that plain `tar` opens, it holds nothing a machine could derive, and its bytes land the same on your laptop and on your servers. The model decided this code once, at the compile, and the package keeps what it decided with what proved it.

## How a package is written

When a deploy compiles a task like this one, a session of your coding assistant, Claude Code, Codex, Antigravity, Grok Build or OpenCode, writes the code. The code has to pass the compiler's gates: the type-check and the static scans. A second session writes the tests from the source and the contract, and never sees that code. The tester is a temporary agent on the plane, which runs your agents on a laptop or on your own servers. It runs those tests against the agent and the real HubSpot.

When a test fails, a triage reads the failure against the source and decides which side is at fault. A code verdict sends a fix to the session that wrote the code, and a tests verdict sends one to the session that wrote the tests. Then the round runs again, up to three repairs by default. A platform verdict runs the round once more with no edit, and a second platform verdict fails the compile ([When a test fails: the triage](INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)).

When the tests pass, the compile writes the package with that moment as its verified stamp. The deploy puts the package in the `.cern/` folder beside the source, and you commit the two together. A later compile starts from that package and changes only what moved.

The compiler uses a model too, and the manifest says which. Here's HubSpot's `provenance`, with five keys cut, the compiler's identity and the tool versions among them:

```json
"provenance": {
  "assistant": {
    "cli": "2.1.327",
    "effort": "medium",
    "model": "claude-sonnet-5-5",
    "name": "cernanto/assistant/claude-code"
  },
  "attempts": 3,
  "triageCount": 0,
  "verified": {
    "at": "2026-12-01T08:20:52.420Z"
  }
}
```

`attempts` counts the code phase's attempts, each a run of the gates over the code, most of them after a turn of the session; a check of code written before records one with no session ([`code-phase.cern.md`](../../cernanto/compile/code-phase.cern.md)). `triageCount` counts the repairs a triage asked of the code when the tests didn't type-check against it. The live rounds are counted separately, in the compile's report, so a zero here doesn't tell you how many rounds ran.

## The model decided once

That session decided at the compile how a contact is written. The code searches by email, then sends an update or a create. Either one carries the email and both names, plus the phone and the company only when the call gave them. No model is asked when the agent runs. The path depends on what the call gives and on what HubSpot already holds, so the same arguments create the contact on the first call and update it on the second. Every update follows the same field rule.

An agent written the usual way, a model with a prompt and tools, also keeps its English, as the prompt. That's useful when nobody can write the route down in advance. But its model chooses the steps again on every run, "the model, choosing tools turn by turn" in the words of the [comparison example](../../agents/examples/comparison/README.md). Some sources do call for a judgment, as that example's refund desk does twice: once about what the customer is asking for, and once about whether the item is unused. The compiled code then asks a model one typed question and branches on its answer. A fresh judgment can still be wrong, and a replay reuses the recorded answer ([Judgments](../write/JUDGMENTS.md#the-model-decided-once)).

In Cernanto, November's change would be a sentence added to the source. The compile edits the code it already tested. Where the change touches the tests, the session that updates them is told by its doctrine to "keep every test that still holds". Every test then runs live again before the package ships. In [Inside a compile](INSIDE-A-COMPILE.md#three-more-deploys-and-what-each-one-kept), a change to a fee's cap had the seventh day of grace checked again, though the edit never mentioned it.

A better model reaches the agent at a compile that writes the code again from the source, a deploy with `--recompile`. That compile runs on the coding assistant your plane binds, at the compiler's default model, since no deploy names a model. [Why Cernanto](../WHY-CERNANTO.md#keep-the-source-you-meant) sets the terms: "Recompilation can produce different code; it must pass the same applicable checks." Until then the package is what runs, and [Writing agents](../WRITING-AGENTS.md#your-project) says why you keep it: "A recompile costs minutes and money and never answers the same code twice, so the package is the record of what was verified."

## What the package holds

A package is one uncompressed tar of what the model wrote, the author's inputs and the pins of the world at compile time. HubSpot's holds six entries, in this order, with the byte counts its manifest's record gives:

```text
cernanto.json                                         the manifest, outside its own record
agent.cern.md                                  1,205  the source, as its author wrote it
contract.d.ts                                  2,635  the typed functions other agents call
code/index.ts                                  8,329  what the coding assistant wrote
tests/examples-connections-hubspot.test.ts     3,164  what the second session wrote
openapi/api.hubspot.com-6781.json            220,308  HubSpot's API document, pinned at the compile
```

The document's file name carries its host and `6781`, the first four hex characters of the hash of the document as the compile fetched it. The compile keeps the document as two-space JSON. So the record hashes the file as `5c2e09a9…`, while the manifest's `documentHash` begins `67810082` ([How a grant becomes a typed function](../write/OPENAPI-AND-MCP.md#how-a-grant-becomes-a-typed-function)).

Other agents' packages hold more entries:

- An agent that grants npm packages adds npm's own `package-lock.json` at the root.
- A file the source grants goes under `files/`.
- An MCP server's tool listing goes under `mcp/`, as `mcp/deepwiki.listing.json` does in DeepWiki's package.
- When the tests grant npm packages, the tests' own lock comes last in `tests/`.

Some things are left out on purpose. A package carries no `node_modules` and nothing else a machine can produce from what's in it: no JavaScript stripped from the code, and no module written from a document. HubSpot's code imports `./openapi/hubapi.js`, and no such file is in the list. The plane writes it from the pinned document when it lays the package out. The counter, which grants nothing, is five entries in 9,216 bytes.

## The manifest, field by field

`cernanto.json` is JSON with its keys sorted at every depth. Here's each field, with HubSpot's value where it's short, or another package's where HubSpot's is empty:

| Field                               | What it holds                                                                                                                                                                                                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`, `type`, `version`           | The agent's id, its type and its version. The version is `0.0.0` in a package compiled from your source; a registry's copy carries the published version. HubSpot's: `examples/connections/hubspot`, `task`, `0.0.0`.                                                                                              |
| `packageFormat`, `target`           | The format, `6`, and what the code runs as, TypeScript on Node.                                                                                                                                                                                                                                                    |
| `description`                       | The source's first sentence, cut to 240 characters. Absent when the source has no such sentence.                                                                                                                                                                                                                   |
| `functions`                         | The exported functions, which are the agent's API. HubSpot's has four, `upsertContact` among them.                                                                                                                                                                                                                 |
| `sourceHash`, `contractHash`        | The hash of the source's text, and of the contract's when there is a contract.                                                                                                                                                                                                                                     |
| `contractCompatibleWith`            | The hashes of earlier contracts this one is still compatible with, so an agent pinned to one of them stays current. The package of [`examples/basics/severity`](../../agents/examples/basics/severity.cern.md) lists one.                                                                                          |
| `uses`                              | Each agent the source grants, with its type and, where the compile knew it, the hash of the contract the code was written against. Empty in HubSpot's, which grants no agent.                                                                                                                                      |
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

A deploy checks each package against its source. The package is current when these still match what it was compiled from: the source's hash, its license and copyright lines, the files it grants, and its pins on other agents. A current package lands as it stands, without a compile. Anything else goes to the compile. So does an agent that landed with no verified stamp, so it can be proved live. Workers and interfaces are the exception, since they have no live round.

On the plane, the packages agent, `cernanto/packages`, keeps the bytes in slices among the plane's objects, under the whole file's hash. It commits them by writing a record last. A process that fetches the bytes checks them against that hash.

Promotion is a deploy of the same commit onto another plane, your servers' after your laptop's, or into another namespace. In Writing agents' words, "the bytes the first verified land as they are". A package from the public registry lands the same way and must match the hash its index names ([Search and the registry](../write/SEARCH-AND-REGISTRY.md#taking-an-agent-from-the-registry)). So do Cernanto's own platform agents. Each is a package beside its source under `cernanto/`, pulled from the registry when a release is installed.

Rolling back takes the same road. Check out an earlier commit and deploy it, and each package it holds lands as it stands, with no compile, as long as it's still current by the rule above. One whose pins no longer hold goes to the compile, like any package that isn't current.

## What the plane makes from it

No process runs the tar itself. Before a version runs on a host, the plane lays its package out into a folder:

- The TypeScript is stripped to JavaScript.
- Beside it, the plane writes:
  - an entry that wires the exported functions
  - the os module, `./os.js`. Slack's code imports `caller` from it to ask who called.
  - a stub for each agent the code calls, and a bind for each interface
  - a module for each granted OpenAPI document or MCP server, `./openapi/hubapi.js` among them
- The granted files go under `assets/`.
- `npm ci` installs the npm closure from the lock alone, at the lock's versions. The closure is every package the lock names: the granted ones and everything they depend on.
- The runtime is linked.
- Each module the agent links is laid out from its own package inside the agent's folder, so it runs in the agent's process.

The tester that proved the agent was laid out the same way, from the package it proved. Some things stay out of a package because the runtime every process links, and the plane itself, keep them. The journal, which records the calls of a task, a service and a worker, is one. The traces and the snapshots are the others ([The journal and snapshots](JOURNAL-AND-SNAPSHOTS.md)).

## Recorded: HubSpot's package, read back with no plane

We opened HubSpot's package from the tree on 2026-12-05. Its record names five files beside the manifest, from the 1,205-byte source to the 220,308-byte document, under the content digest `sha256:4b1b9c5c…`. The manifest's `sourceHash`, `a5b64f43…`, is the hash the record gives `agent.cern.md`, so the manifest vouches for the source it carries. Then the cli printed that source from the file alone, without asking any plane:

```sh
cernanto source agents/examples/connections/.cern/hubspot.cern
```

```md
# HubSpot

Uses:

- openapi:https://api.hubspot.com/public/api/spec/v2/specs/release/22154/version/3
```

The rest of its 1,205 bytes follow, including the phone clause and the license. They're the tree's `hubspot.cern.md` byte for byte. This pipe checks the whole file, and `cmp` prints nothing when the two match:

```sh
cernanto source agents/examples/connections/.cern/hubspot.cern | cmp - agents/examples/connections/hubspot.cern.md
```

So a teammate who has only the package still has the English that a better model would start from. With `--to <folder>`, the same command writes the source into a folder with the files it names, laid out as a workspace.

## Where it stops

A package keeps the world as it stood at the compile. HubSpot's document is the one the compile fetched, so a change HubSpot makes to it reaches the agent only at its next compile. The tests prove only the cases they ran. The clause and its test cover an update that leaves the phone out. An empty string passed as the phone is sent as it is, and HubSpot's document says that clears the field. If your form sends empty fields, that needs a sentence of its own in the source.

The npm closure isn't in the package, only its lock. So a machine with no network to the npm registry needs a mirror for a closure it hasn't installed before; a machine that already holds the locked tree uses it. And the bytes last as long as their format. A tool of format 6 refuses a package of any other format, in these words: `this package is format <n> and this tool speaks 6; recompile the agent to repack it`. What outlives a format is the source, which a recompile turns into a new package. The rest of the limits are in [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits).

## Try it

From the root of a clone, with nothing running:

```sh
tar -tf agents/examples/connections/.cern/hubspot.cern
tar -xOf agents/examples/connections/.cern/hubspot.cern cernanto.json
tar -xOf agents/examples/connections/.cern/hubspot.cern agent.cern.md | shasum -a 256
```

The first command lists the six entries, and the second prints the manifest with its pins and `provenance`. The third prints `a5b64f43…`, the manifest's `sourceHash` (`sha256sum` does the same on Linux). `tar -tf agents/examples/basics/.cern/counter.cern` lists a package that grants nothing.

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
