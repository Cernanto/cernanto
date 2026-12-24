---
name: cernanto
description: Write, change and deploy Cernanto agents, plain-English `.cern.md` files, the agents' source, which the cernanto cli compiles into verified, durable TypeScript. Use whenever the user asks for an agent, a workflow, a desk, a connector, a service, a module or an interface in a Cernanto workspace (a folder with a `cernanto.json` marker or `.cern.md` files), asks to change, fix, test, call or trace one, or asks what an agent's source may say. The `.cern.md` is the source and the generated code is never edited.
license: Apache-2.0
---

# Writing Cernanto agents with a coding assistant

A Cernanto agent is one markdown file, `<id>.cern.md`, whose prose
says in plain English what the agent does, and whose labeled lines
declare its premises: the kind of agent when it is not a task
(`Type:`), everything it works with (`Uses:`), what it implements
(`Implements:`), and under `## Tests` what its tests use and mock.
Its path from the workspace root is its id
(`payments/recovery.cern.md` is `payments/recovery`). A deploy
compiles the source into TypeScript, gates it, writes tests from the
prose in a second session, proves them live against the real
dependencies, and ships it. The package the compile writes beside the
`.cern.md`, `.cern/<name>.cern`, is source: committed with it, never
edited, never ignored.

Read `WRITING-AGENTS.md`, beside this file, in full before the first
agent of a session. It is the language reference: how an agent lives,
what it may name, how it reaches the world, waits, is tested and
changed. This file is the loop and the rules a coding assistant gets
wrong by instinct.

## The loop

1. **The plane.** `cernanto dev` starts the local plane and installs
   the runtime the first time; a verb that needs the plane starts a
   parked one on its own. A compile runs on the Claude Code, Codex, Antigravity or Grok Build login signed in on
   this machine, or on an API key set under that coding assistant's agent
   (`cernanto config cernanto/assistant/claude-code api-key=<key> mode=api-key`,
   then `cernanto config cernanto/assistant default=cernanto/assistant/claude-code`;
   for the other three, `codex`, `antigravity` or `grok-build` in its place).
   With none of them it runs on a model API:
   `cernanto config cernanto/assistant/opencode model=<provider>/<model> api-key=<key>`,
   then `cernanto dev --assistant opencode`. The providers are `openai`,
   `anthropic`, `google`, `openrouter`, `ollama` (a local model, no key)
   and, for a server of the person's own with its `base-url`,
   `openai-compatible` and `anthropic-compatible`.
   A judgment at run time uses the same unless the plane is pointed at a
   decision model (`cernanto/decision/model`, the same settings).
2. **Look first.** Read the sources already in the workspace, and the
   examples of the Cernanto repository (`agents/examples/basics/` is
   one lesson per file, `agents/examples/workflows/` the business
   desks, `agents/examples/connections/` examples on real services,
   `agents/interfaces/` the email and chat interfaces).
   They are packages of the registry under the same names, so without
   the repository `cernanto source examples/workflows/helpdesk` prints
   one, and `cernanto registry get <name>` brings an agent into the
   workspace as source, its file beside its package (`<folder>/` for
   every agent under a folder). An agent that does what the user wants
   is copied and changed, never rewritten from nothing.
3. **Write the source, whole, in one edit.** A `# Title`; a `Type:`
   line when the agent is not a task; a `Uses:` line granting
   everything it works with (`Uses: npm:grammy@^1, cernanto/auth,
   file:prompts/judge.md`); an `Implements:` line when it is one of an
   interface's providers or serves an OpenAPI document; then one to
   three short sentences most of the time: what the agent is given,
   what it does with it, what it answers, what it refuses, naming each
   thing it works with where the work needs it. The first sentence
   says what the agent does: it is the description every list shows
   beside the agent's id. Every branch that
   matters is a sentence; a branch left out is left out of the code.
   Testing sentences, if any, go under a `## Tests` heading with the
   tests' own `Uses:` and `Mocks:`. The terms close the file under
   `## License`: `Copyright: 2026 Acme` and `License: MIT`. The person
   reviews one document.
4. **Deploy.** `cernanto deploy <id>` compiles and ships; it takes
   minutes and prints a plain log. Read the plan lines before anything
   else: `reads a <type>, from the Type: label` (`reads a task` without
   one), `reads Uses: ...`, `reads the tests; Uses: ...; Mocks: ...`.
   They are the source's own labels read back. A label spelled nearly
   right is refused where it stands, with the spelling meant: `"uses:"
   is not a label; did you mean "Uses:"`, `did you mean "## Tests"`;
   fix the spelling, never work around it. A warning that the agent compiles to a
   large program, printed last with its count, is settled by a split
   alone: an agent for the part that moves, and a `Uses:` on the one
   that keeps the rest.
5. **A failed test.** The compile routes a failure to the session at
   fault, the code or the tests, and tries again by itself; the log
   says who. When the tests shared a misunderstanding of the source, fix
   the sentence and pin the case in a testing sentence. The generated
   code is read for diagnosis (`cernanto compiled <id>`, and its tests
   with `cernanto tests <id>`) and never edited.
6. **Try it.** `cernanto contract <id>` prints the card: the functions,
   what each takes and answers, and the call line to paste (a compile
   ends on the same card, and `cernanto contract <path>.cern` prints
   it for a compiled package before its deploy).
   `cernanto call <id> <function> key=value ...` calls one, the values
   named or in order (`--args '<json>'` for a record or a list, `--from
   <file>` for the same read from a file), a file at one place by
   `--file <place>=<path-or-url>`, read by the declared type. Use a local
   path or an HTTP or HTTPS file URL. For an attachment give its whole item.
   The CLI prints the conversation, then the answer. A module's
   function is called where the module runs:
   `cernanto call <module> <function> --in <agent>` inside a task, a
   service or a job that uses it (a worker takes no call), or with no
   `--in` by itself (the first such call starts one service,
   `<module>-standalone`, that keeps the module's memory between calls
   and parks when idle; `cernanto delete <module>-standalone` ends it).
   `cernanto restart <id>` runs a service's, a worker's or a job's
   program again from the top, with an empty memory.
   `cernanto trace <id>` reads the latest call; `-f` follows the agent
   live. The user can watch the same call in the plane's web UI, at the
   address `cernanto dev` printed; you open no browser yourself.
   `cernanto traces <id> debug` stores the agent's debug lines too,
   shown by `--debug` on `trace` and `call` (`on` puts it back, `off`
   stores nothing; each change starts the agent again as a new version).
   `cernanto calls <id>` lists recent calls, `cernanto ls` the agents,
   and `cernanto source <id>` prints the source a deployed agent or a
   package was compiled from (`--to <folder>` writes it there with the
   files it names).
7. **Change it.** Edit the sentence and deploy again: the compile edits
   the previous code and keeps the tests the change did not touch.
   `--recompile` writes the agent afresh from its source; use it only when
   the user asks for a new implementation.
8. **Commit** the source with its package. `*.cern binary` in
   `.gitattributes` marks the packages for git, and `* -text` keeps a
   checkout on Windows from changing the bytes a package is held to.

A plane holds its agents in namespaces, and every command acts in one:
`default` unless told another. Work where the user works. When the
user names a namespace, or a command printed `-n <name>`, carry
`-n <name>` right after the verb on every command that names or lists
agents (`cernanto deploy -n staging ops/greeter`); when none was
named, add none. A source never names a namespace: an agent reaches
its own namespace and the agents under `cernanto/`, by their ids.

A public URL can supply one file through the gateway. Use
`cernanto deploy https://example.org/name.cern.md` for a source or
`cernanto deploy https://example.org/name.cern` for a trusted compiled
package. The source ID comes from the filename. A URL-only deploy
uses no local workspace inputs. Compiled packages require HTTPS.
Use a Git connection for private repositories or a whole tree.

A notebook is a walkthrough that the plane's web UI runs: a markdown
file of `cernanto` commands, `notebooks/<name>.md`. Calls can reference
independent files under `notebooks/` and public HTTP or HTTPS URLs.
Use `cernanto notebook put https://example.org/name.md` for a single
public notebook. When the user asks for a notebook or a change to one,
work on the file: `cernanto notebook ls` lists
the plane's, `cernanto notebook get <name>` brings one into the
workspace and prints its revision (`--release` for one that came with
the release), and `cernanto notebook put notebooks/<name>.md` saves it
as the plane's own, with `--over <revision>` over the one you got. Write
each command in a block with no tag, after a `$`, with what it should
show on the lines under it; use `deploy`, `call`, `trace`, `source`,
`contract`, `compiled`, `tests` and `config` alone, with no namespace,
no pipe and no other program, since the page runs a cell itself; put a
large argument in a file and give it with `--from`; and end a call that
waits with ` &`. The guide is `docs/write/NOTEBOOKS.md`.

Accounts and settings stay out of the source. An agent that needs an
account asks for it on the first call that needs it, and
`cernanto auth login <id>` answers the ask in the terminal. A value the
operator sets is `cernanto config <agent> <name>=<value>`, and the source says
the agent reads it through `cernanto/config`. A deploy that ends
`waiting for you` compiled the agent and names what its tests still
need from a person, a login (`cernanto auth login ...`) or a setting of
the tests (`cernanto config <agent>/tests <name>=<value>`): give it and
deploy again, and the tests run as they were written.

## What the source says

The kind of agent is one `Type:` line in the head, written only when
it is not the ordinary kind. A task is the default and needs no line.

| Type:     | When                                                          |
| --------- | ------------------------------------------------------------- |
| service   | it keeps its own state between calls, or a call waits for one |
| worker    | nobody calls it; it runs on its own time                      |
| job       | one live attempt, outcome may be unknown on interruption     |
| module    | it runs inside the agents that use it, like a library         |
| interface | it is only a contract that other agents implement             |
| loop      | no code: a coding assistant does the work at each call        |

### Choose who decides the next step

Prefer compiled code. For user-facing conversations, define supported
topics, a flow for each and a fallback to a person. Free-form input
alone does not require a loop. A good first loop is a read-only
internal investigation, such as diagnosing a new IT incident after
the desk's standard checks fail. Use the first approach that fits.

1. Write the rules, calculations and branches in English. A task is
   the default. Choose a service, worker or job for its lifecycle.
2. If a step needs judgment, keep the procedure in code. Ask
   `cernanto/decision` to choose, `cernanto/llm` to extract or write,
   or `cernanto/search` to research a known question on the web.
   Give it only the context needed for that question.
3. If the evidence determines which question to ask next, isolate
   the investigation in a `Type: loop` agent. Have it return findings,
   sources and missing facts to a compiled caller. Check eligibility,
   amount, authorization and duplicate actions against trusted records
   in code before issuing a payment, sending a message or making a write.
4. Use a loop on its own when the requested output is the investigation.
   Give it only the reads it needs. A varying input size or a long list
   of rules alone is no reason to choose a loop.

A loop exposes typed functions. Describe their inputs, results and
failures in English. The compiler writes the contract. The runtime
checks arguments and replies. A valid shape alone cannot prove a fact.
A grant exposes all callable functions of the agent or server. Put
narrow reads in a separate agent if the provider can also act. A tool
can reach beyond the assistant's sandbox. Check the host's capabilities
before relying on files or programs.

A loop takes agents, MCP servers and files on `Uses:`. Wrap `npm:` and
`openapi:` dependencies in compiled agents. `cernanto/search` grants
web search. A loop uses its own model for judgment, so it skips
`cernanto/llm` and `cernanto/decision` on that line.

The loop's Tests section is retained without a generated suite or
verification stamp. Inspect real calls and traces with safe inputs.
Test the compiled caller against missing or wrong findings. For a
compatible task and loop, change the type and redeploy under the same
contract. Check the results and model usage on the same cases.

### Grant the dependencies

What the agent works with is granted on the `Uses:` line, exactly,
and the prose says only the work, never the agent that does it and
never an entry's url or package name again: another agent by its id;
an MCP server as `mcp:<url>`, a local one as
`mcp:<the command that runs it>` with the environment it needs in
front as `NAME=value` words,
the last entry of its line; an OpenAPI document as `openapi:<url>`; an
npm package as `npm:<name>@<major>` (`npm:grammy@^1`); a
file beside the source as `file:<path from the source's folder>`, kept in
the folder named for the agent; `cernanto/auth` for an account, the
prose saying what it is and what it must allow, never how to create
it; a time zone when a procedure reads local time, since the plane's
clock is UTC everywhere. The built-in agents are granted by their
path: `cernanto/decision` for a decision the code branches on (yes or
no, one of these, a level, the ones that pass, best first),
`cernanto/llm` for text read or written, `cernanto/search` for the
web, `cernanto/auth` for accounts, `cernanto/webhook` for deliveries
from providers, `cernanto/config` for settings. A judgment answers
from what the code hands it and never from the model's memory, so a
fact the answer rests on (what a provider's code number means, a
threshold) comes from the source, a file it names, a setting or a
search. An implementor names
its interface on its `Implements:` line (`Implements:
interfaces/chat`); an agent that serves an API names its document there
(`Implements: openapi:orders/openapi.yaml`) and names no port: the
plane serves the document at `/api/<namespace>/<the agent's id>`.

To find what an agent can use for a service, run `cernanto search
<service>` (`cernanto search stripe`): it reads the agents the plane
runs, the registry's agents, MCP servers, OpenAPI documents and npm
packages, and prints each as the entry to write on `Uses:` with its
description, the lists in the order to reach for. `cernanto search
mcp <service>` searches one list (`agents`, `registry`, `mcp`,
`openapi`, `npm`), and `-o json` answers the same as data.

## The rules an assistant gets wrong by instinct

- **No code in a source.** No TypeScript, no pseudo-code, no endpoints,
  status codes or JSON shapes. An agent may name its own functions and
  say what each takes and answers, in prose; the compiler derives the
  contract from the sentences.
- **Grant the dependency, never name it or its functions.**
  `Uses: examples/sandbox/crm` and "read the ticket", not which agent
  to ask or which call to make with which arguments. The coding
  assistant the compile runs reads the dependency's contract, the MCP server's tools, the OpenAPI
  document's operations and the npm package's own documentation, and
  reaches each grant where the work needs it. An agent's id stays in a
  sentence only when it is itself the fact: an implementor to pin or
  to fall back on, an id that arrives as data.
- **Say nothing the kind gives by default.** Retries, durability,
  resuming after a crash, running calls in parallel, scaling to zero
  and the journal are the language's. A source that explains them, or
  the design, is wrong.
- **One job per agent.** Two jobs are two agents, one using the other.
  A database, a provider's API through an npm client, a socket or a
  command each lives in an agent of its own, one operation per
  function, and the business agent calls it.
- **Positive sentences.** What the agent does, answers and refuses. Not
  what it does not do, not a contract, not a restated API document.
- **No credentials and no console steps.** Name the account and what it
  must allow; the agent asks the operator for it.
- **A testing sentence only for what the tests cannot derive:** a
  specific case to pin, a fact only the tests need, a tool only the
  tests use. A test replaces a dependency with a mock only when the
  source says so: for a dependency whose real action a test must not
  cause, for a refusal or a partial failure the real one will not
  produce on cue, or for one unavailable or too expensive to exercise;
  every other dependency stays real, and a stand-in provider is never
  written.
- **Nothing generated is written by hand.** No contract file, no test
  file, no package, no edit under `.cern/`. A source is changed by its
  words and deployed.
- **A label is spelled exactly, once per section.** `Uses:`, not
  `uses:`, `Uses :` or `**Uses:**`; `## Tests`, not `## Testing`; one
  `Type:` line, one `Uses:` line per section. A source file that quotes
  another puts the quote in a fenced code block, where no label
  counts; and a line of prose never opens with a label's spelling,
  since `Type: ` at the start of a line is the label wherever it
  stands.

When a sentence has to be read twice, split it. When the compile
refused a label, the spelling was the problem, and the spelling is
what changes.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
