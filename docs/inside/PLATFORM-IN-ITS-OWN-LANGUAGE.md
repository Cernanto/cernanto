# The platform in its own language: the compiler and the controller are agents you can read

[Documentation](../README.md) · [Project README](../../README.md)

In the recorded example below, `cernanto ls -n cernanto` listed 67 agents, the platform's compiler, controller, API and host job among them. Imagine choosing a framework for agents without a list like that. You lead the team that keeps a freight company's dispatch running, and you're choosing the agent framework the dispatch will move to. The docs make a good case: typed tools, retries, a graph of steps, a screen for every trace. Then you open its repository to see how its makers use it. The scheduler that would run your agents is ordinary Python, and so is the server behind the API; neither one is an agent of the framework. The rules you'd put your dispatch under have never carried the makers' own work, so the first hard case those rules meet may be one of yours, at night, with a truck at the dock.

That's a reasonable way to write a framework. Its makers keep direct control of their code and the debuggers they already trust, and a scheduler written by hand gives the same answer for the same input. Still, rules for agents earn my trust only once their makers have had to live under them. The agents that compile yours and run the plane, one machine or many, are written in Cernanto itself, a new programming language whose sources are plain English. Its compiler, its controller, its API and its host job are English sources, compiled by the same compiler through the same gates and live tests as yours. This guide reads the shortest platform agent whole, from its source to its live tests, and then tells what living under its own rules costs.

## Which parts are agents

The compiler, `cernanto/compile`, is a job over the twenty modules under [`cernanto/compile/`](../../cernanto/compile/), ten of them named on its own `Uses:` line. The controller, `cernanto/controller`, is a task whose `Uses:` line names five modules under [`cernanto/controller/`](../../cernanto/controller/), and those five use the other seven. One of the seven, the placement module, decides where each copy of your agents runs: the scheduler's work in that other repository. The plane's API, `cernanto/api`, is what your cli and the web UI talk to, and its source declares it in one line, `Implements: openapi:./api/openapi.yaml`. The host job, `cernanto/host`, runs on every host "as the host's own process" and starts the copies the plane placed there. They and 63 more are English sources under [`cernanto/`](../../cernanto/), each with its compiled package beside it in a `.cern/` folder. Here's how the compiler's source opens, with its `Uses:` list cut:

```md
# Compile

Type: job

Uses:
...

Turn an uploaded workspace of sources into verified, durable agents: the
plane's compiler. A compile is one call of `compile`: the workspace
files land on disk, the plan is settled, and each agent in plan order
goes through its code session and gates, its test session and gates,
its live verification on the plane, its package stored and its
entry answered, every step narrated into the compile's document.
```

These are ordinary agents. Each is an entry of the plane's one agents record, named by its path like yours and compiled the way yours are. Their one mark is the namespace they stand in, `cernanto`, which holds the platform's agents alone, and their ids name the same agents from every namespace. The compiler compiles its own next version too: a change to `cernanto/compile.cern.md` goes out with `cernanto deploy`, just as a change to yours does. Its source even plans for the deploy that ships it: "a final ship of this compile's own agent (the id this process serves) would roll the process the compile runs in", so the compile holds that one ship until its done record is written.

## The proof: one platform agent, read whole

Open [`cernanto/llm.cern.md`](../../cernanto/llm.cern.md). This is the agent a dispatch workflow can ask to read an invoice total or extract a tracking number. The first line after the title tells you what it needs.

```md
Uses: cernanto/assistant, cernanto/config, file:llm/prompts/
```

The agent reads its instructions from the [prompt files](../../cernanto/llm/prompts/). It reads its assistant, model and effort from configuration. The source says to bind the coding assistant once per judgment, by name when configured and by the plane's default otherwise. You can see that choice in `code/index.ts` inside [its package](../../cernanto/.cern/llm.cern).

```ts
const client =
  assistant === undefined ? await cernantoAssistant() : await cernantoAssistant(assistant);
```

The same client gets two calls to `oneShot`. The first takes the prompt and any attachments. The second takes a prompt that includes the analysis and asks for a typed answer under a JSON schema. The calling workflow receives the value, for example a number from `llmNumber`. Each assistant records its own one-shot so recovery can reuse a completed result without asking the model again.

The package contains the source, its granted files, the contract in `contract.d.ts`, the implementation and the tests. The manifest's `provenance` records the coding assistant and model that wrote the implementation and when its tests passed. The [test phase](INSIDE-A-COMPILE.md#when-a-test-fails-the-triage) uses a separate session that sees the contract and source. This test draws a picture and checks the actual type and value returned by the deployed agent.

```ts
it('reads the number written in a PNG picture', async () => {
  const n = await llmNumber(
    { photo: { contentType: 'image/png', bytes: drawPng42() } },
    'What number is written in the picture?',
  );
  assert.equal(typeof n, 'number');
  assert.equal(n, 42, `got ${n}`);
});
```

The model used for this test depends on the running plane's configuration. You can [select an assistant for judgments](../RUNNING-A-PLANE.md#using-a-separate-assistant-for-values-or-decisions) independently of the assistant that compiled the package.

Two more packages read the same way, and you've met both if you've compiled an agent and read its trace. `cernanto/compile/grammar` reads "a source file the way the machine reads it", including your `Uses:` line. `cernanto/trace/view` renders the call `cernanto trace` prints "as the conversation it was", and the compiler hands the same text to its triage. Both took one attempt and no triage, with stamps of 2026-12-02 and 2026-12-03.

## The model decided once, here too

A session of the coding assistant wrote each platform agent's code at its compile, under the model its provenance names, and from then on the package runs as code. When the controller places a copy, no model is asked, since none of its family's sources grants an agent that asks one. The placement module's source asks that "every answer is data, the same for the same input". It ranks the hosts that may take a copy by a rule you can read: a host holding no copy of the version first, then the lowest pressure, then the fewest copies held, then the host's name. And it says what happens when no host may:

```md
When no host may take a slot, the
slot is UNPLACED with the first reason met in the order above, in the
execution module's words: `no host` when no live host stands; ...
```

Its first reason became this line of the code in `cernanto/controller/.cern/placement.cern`:

```ts
if (liveList.length === 0) return { reason: 'no host', message: 'no host' };
```

That's what your dispatch agent meets on the night no host can take its copy: the copy is answered unplaced, with its reason in words, and tried again at the next pass. A model wrote that line once and the tests held it to the source. Since then every pass answers the same input the same way, as a scheduler written by hand would.

A later compile changes only what moved, and a check on our own tree holds the platform to that. The check isn't in the public repository you'd clone. It compiles the whole platform workspace again with every agent's contract handed back, except those of the agents that implement an OpenAPI document, whose contract is the document's own. It fails unless every package comes back byte for byte with no coding session opened. At run time a model is still asked where a source says so, as in the judgment above, and that answer is still a model's. A fresh case can read differently on two runs, and a wrong answer can do only what the caller's code lets it do. A judgment the journal recorded is reused on a replay and never asked again.

## From a source in the tree to a process on the plane

1. **The repository is a workspace.** Its root holds a one-line `cernanto.json`, `{ "version": 1, "folders": ["cernanto"] }`, so a platform agent's id is its path. The source `cernanto/llm.cern.md` is the agent `cernanto/llm`, and its package is committed beside it and kept as source too.
2. **A plane lands the packages and boots from them.** A plane started with this repository's own cli lands the tree's packages the way it lands an author's. An installed release takes its platform from the registry instead. npmjs carries the cli and the runtime, and the install pulls the platform's packages that fit your machine, by the record the runtime carries. Either way, each process starts from its package as yours does, composed with the modules it links ([`platform.ts`](../../runtime/process/src/materialize/platform.ts)).
3. **A change is a deploy.** `cernanto deploy cernanto/<name>` amends the package beside the source, lands it and rolls the agent's version, through the compile that [Inside a compile](INSIDE-A-COMPILE.md) walks through. The host job is the exception, by its own source: a deploy of it lands its package for the next release, and the host's upgrade moves the copy that serves.
4. **An upgrade lands a release by its own rules.** On a plane of several servers, once every host runs the new release, the controller lands the release's packages. When those packages bring a new controller, that controller lands them once more, "so a release is always landed by its own rules" ([Upgrading](../RUNNING-A-PLANE.md#upgrading)).

## What's written by hand

```text
written by hand                              compiled from English sources

runtime/lib      the language runtime        cernanto/compile      the compiler, a job
runtime/process  cernanto-agent              cernanto/controller   the controller, a task
format           the package-format kit      cernanto/api          the plane's API, a task
cli              the command-line client     cernanto/host         each host's work, a job
ui               the web UI                  ... and 63 more
```

The runtime keeps what it knows of the platform in one file, [`runtime/lib/src/kernel/seam.ts`](../../runtime/lib/src/kernel/seam.ts). It names the five platform agents the runtime reaches: `cernanto/controller`, `cernanto/host`, `cernanto/config`, `cernanto/packages` and `cernanto/auth`. For each it lists the functions the runtime calls, what it sends and what it reads of the answer. The same file names the store's implementors a machine fits. Its opening comment says why the line falls there: "The platform's agents are compiled from their own sources and move by their own deploys; the runtime is written by hand and moves with a release." Outside the runtime library, the host's launcher, [`runtime/process/bin/cernanto-host`](../../runtime/process/bin/cernanto-host), names `cernanto/host` to start it. A check in our own repository compiles the seam's types against the contracts the tree's packages carry. It turns red the day a contract moves in what the runtime sends or reads. A parameter that only changes places moves nothing, since the runtime sends every call by name.

The scripts that pack and publish a release are written by hand too, and they stay in our own repository. For scale, counted on 2026-12-04: the 67 sources hold 174,019 words of English, compiled into 61,365 lines of TypeScript, the tests not counted. The hand-written side is about 61,000 lines: the runtime library 30,059, the process package 8,792, the format kit 4,365 and the cli 18,107, the web UI not counted.

## Recorded: the plane lists its own

The plane lists its own agents just as it lists yours. Recorded on our dev plane on 2026-12-05 with `cernanto ls -n cernanto`, here's the top of its answer and four of its 67 lines. Each line of the table is cut after the calls-out column, which leaves off the last three columns: the active calls out, the AI tokens and the AI cost.

```text
local plane   namespace cernanto   67 agents   10:31:00

AGENT                           TYPE       STATUS    CPU  RAM    SNAPSHOT  JOURNAL  CALLS IN  ACTIVE IN  CALLS OUT
cernanto/compile                job        ready     0m   360Mi  -         24Ki     4048      0          6482
cernanto/controller             task       ready     0m   232Mi  -         15Ki     7153      0          6208
cernanto/api                    task       ready     0m   201Mi  -         10Ki     8511      0          10.6K
cernanto/host                   job        ready     1m   105Mi  -         127Ki    0         0          0
```

The listing also includes modules marked `linked` and interfaces marked `contract`. A module runs inside the agent that links it. An interface's line sums the figures of its implementors. Each call is served by the selected implementor.

The `task` on the line of `cernanto/api` answered the cli that printed this list. It is the plane's API, and every request the cli makes of the plane is one of its operations. The controller's status module made the list, and it holds itself to it: its Tests section asks that `ls` "lists the controller as a ready line". On your own plane, the `job` on the compiler's line compiles any source of yours that a `cernanto deploy` finds changed. A plane started with the repository's own cli lists the packages in that checkout. An installed release's plane lists fewer, since it holds only the store implementors that fit your machine.

## What living under its own rules costs

When a change to one of your agents breaks its contract, the deploy recompiles, in the same run, the agents of your workspace that pin it and are deployed or named in the deploy, and the live verify proves each one ([What a breaking change recompiles](CONTRACTS.md#what-a-breaking-change-recompiles)). A breaking change of a contract the compiler or the plane's API calls can't take that road. The verified candidate would become the newest version while every caller still speaks the old shape. For a contract the compiler calls, the running compiler is one of those callers and the plane wedges mid-compile. For one only the API calls, the API's callers stall, your cli among them. Three more changes take the same road:

- a compiler module whose contract moves
- the coding assistant `cernanto/assistant` with its implementors, which the compiler binds
- `cernanto/machine`, which the compiler's own modules and the coding assistants link

Such a change goes as one `cernanto compile` with the whole platform as its targets, which writes the packages and ships nothing. Then `cernanto dev reset` stops the local plane at once and removes its data, including your deployed agents, and keeps the plane's settings and logins. It then starts the plane fresh on the new packages. Then a `cernanto deploy` runs the verify, and your own agents each need a deploy of their own after the reset. If the change moves what the runtime sends or reads, `seam.ts` changes with it in the same change. That road is slower than your cascade. A compatible change of a platform contract goes by a plain deploy, as yours does.

The other cost is in the reading. The 67 sources average about 2,600 words, because a platform source states the exact wire rules, the refusals and their words, where yours is a few lines. The compiler's source spells out its refusal of a request that doesn't fit its contract, down to the separator: `the <compile|compile-progress> request does not fit its contract: <path>: <message>`, "one entry per field that does not fit joined by `; `". The trace view's source says it of itself: "Every rule below is exact to the character." The host job's source runs to 11,187 words, the longest of the 67, and the 152 words above are the shortest.

## Try it

With nothing running, you can read the package the proof came from. In a clone, from the repository's root:

```sh
tar -tf cernanto/.cern/llm.cern
cernanto contract cernanto/.cern/llm.cern -o json
cernanto compiled cernanto/.cern/llm.cern
cernanto tests cernanto/.cern/llm.cern
```

The first lists the package's files and the second prints the manifest, `provenance` and all. The last two print the code and the tests from the package file without asking a plane. Give them `cernanto/.cern/compile.cern` or `cernanto/.cern/controller.cern` and they print the compiler's or the controller's the same way. Then read the scheduler against its code: open `cernanto/controller/placement.cern.md` beside `cernanto compiled cernanto/controller/.cern/placement.cern`, and find where it answers `no host`.

With `cernanto dev` running, `cernanto ls -n cernanto` lists the platform's agents on your own plane, and `cernanto config cernanto/assistant default` shows the default coding assistant. Check `cernanto config cernanto/llm assistant` for an override. The question at the start works without Cernanto too: before you put your work on a framework, find the code its makers run every day, and check whether it's written with the framework.

## Where to go next

- [Inside a compile](INSIDE-A-COMPILE.md), for the steps a platform source takes as yours does, with a recorded compile and its triage.
- [Contracts](CONTRACTS.md), for the cascade a breaking change takes, which a platform contract takes too unless the compiler or the plane's API calls it.
- [The built-in agents](../WRITING-AGENTS.md#the-built-in-agents), the platform agents your source grants by path.
- [Running a plane on your own servers](../RUNNING-A-PLANE.md), for the install that pulls the platform packages that fit each server and the upgrade that lands a release by its own rules.
- [The compiler's source](../../cernanto/compile.cern.md) and [the controller's](../../cernanto/controller.cern.md), the fronts of the two families.
- [The cli's commands](../run/CLI.md), for every option of the commands above.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
