# The platform in its own language: the compiler and the controller are agents you can read

[Documentation](../README.md) · [Project README](../../README.md)

On our dev plane, `cernanto ls -n cernanto` lists 67 agents, the platform's compiler, controller, gateway and host job among them. Imagine choosing a framework for agents without a list like that. You lead the team that keeps a freight company's dispatch running, and you're choosing the agent framework the dispatch will move to. The docs make a good case: typed tools, retries, a graph of steps, a screen for every trace. Then you open its repository to see how its makers use it. The scheduler that would run your agents is ordinary Python, and so is the server behind the API; neither one is an agent of the framework. The rules you'd put your dispatch under have never carried the makers' own work, so the first hard case those rules meet may be one of yours, at night, with a truck at the dock.

That's a reasonable way to write a framework. Its makers keep direct control of their code and the debuggers they already trust, and a scheduler written by hand gives the same answer for the same input. Still, rules for agents earn my trust only once their makers have had to live under them. The agents that compile yours and run the plane, one machine or many, are written in Cernanto itself, a new programming language whose sources are plain English. Its compiler, its controller, its gateway and its host job are English sources, compiled by the same compiler through the same gates and live tests as yours. This guide reads the shortest platform agent whole, from its source to its live tests, and then tells what living under its own rules costs.

## Which parts are agents

The compiler, `cernanto/compile`, is a job over the twenty modules under [`cernanto/compile/`](../../cernanto/compile/), ten of them named on its own `Uses:` line. The controller, `cernanto/controller`, is a task whose `Uses:` line names five modules under [`cernanto/controller/`](../../cernanto/controller/), and those five use the other seven. One of the seven, the placement module, decides where each copy of your agents runs: the scheduler's work in that other repository. The gateway, `cernanto/gateway`, is the plane's API, what your cli and the web UI talk to, and its source declares it in one line, `Implements: openapi:./gateway/openapi.yaml`. The host job, `cernanto/host`, runs on every host "as the host's own process" and starts the copies the plane placed there. They and 63 more are English sources under [`cernanto/`](../../cernanto/), each with its compiled package beside it in a `.cern/` folder. Here's how the compiler's source opens, with its `Uses:` list cut:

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

The shortest platform source is [`cernanto/llm-prompt/assistant.cern.md`](../../cernanto/llm-prompt/assistant.cern.md), 152 words with its license lines. It's a module that implements the prompt interface `cernanto/llm-prompt` over the coding assistant the plane binds. It's also the prompt engine every judgment on the dev plane goes through: the dev plane binds `cernanto/llm-prompt/default` to it, as `cernanto config cernanto/llm-prompt` shows. Here it is without its license lines:

```md
# LLM Prompt Assistant

Type: module

Implements: cernanto/llm-prompt
Uses: cernanto/assistant

The prompt sent through the coding assistant the plane binds: bind
cernanto/assistant with no name, so the coding assistant `cernanto/assistant/default`
names answers, and delegate the one-shot whole, the prompt, every
setting and the attachments handed through as given, the answer as the
coding assistant gives it. A one-shot that names no model or effort runs on the
coding assistant's own one-shot defaults. This agent reads no setting itself, so
one binding, the coding assistant's, moves compiles, values and decisions
together.

## Tests

Uses: npm:jimp

The coding assistant the plane binds must run. The picture the tests carry is
drawn by the tests themselves: a PNG of a few hundred pixels showing
the digits 42 in a large font on white. Every live one-shot of the
tests names `model` "sonnet" at `effort` "low".
```

`cernanto/assistant` on its `Uses:` line is the coding assistant. It's an interface the plane binds to Claude Code, Codex, Antigravity, Grok Build or OpenCode, and the compiler's sessions use the same binding. That's what the last sentence means: one binding decides who answers the next prompt and who writes the next compile's code.

Its package, `cernanto/llm-prompt/.cern/assistant.cern`, is a tar file of six files: the manifest `cernanto.json`, a byte-for-byte copy of the source as `agent.cern.md`, the contract `contract.d.ts`, the code `code/index.ts`, and the tests with their npm lock. The contract is a byte-for-byte copy of the interface's. It gives a caller `oneShot(prompt: string, settings?: PromptSettings)`, with the pictures among the settings. The coding assistant's contract takes the pictures as a separate argument, so "delegate the one-shot whole" became these lines of `code/index.ts`:

```ts
const client = await cernantoAssistant();
const result = await client.oneShot(
  text,
  attachments.length === 0 ? undefined : attachments,
  Object.keys(engineSettings).length === 0 ? undefined : engineSettings,
);
```

`cernantoAssistant()` reaches `cernanto/assistant` through a module made from the interface's contract. Called with nothing in its parentheses, it binds the implementor the plane names as `cernanto/assistant/default`, a setting the runtime reads from `cernanto/config`. That's "bind cernanto/assistant with no name". The file runs to 127 lines, and most of the rest declares the contract's types and checks the prompt and the settings with zod. The manifest records who wrote that code and when its tests passed. Here's its `provenance` with five fields cut, the tools' versions among them:

```json
"provenance": {
  "assistant": {
    "cli": "2.1.333",
    "effort": "medium",
    "model": "claude-sonnet-5-5",
    "name": "cernanto/assistant/claude-code"
  },
  "attempts": 1,
  ...
  "triageCount": 0,
  "verified": {
    "at": "2026-12-03T20:41:20.796Z"
  }
}
```

`claude-sonnet-5-5` at `medium` is the model that wrote the code, in one attempt, and `triageCount` 0 says no failed type-check needed a triage. If a live test had failed, the triage would have judged which side was at fault and sent the failure back to that side for another round before the stamp ([When a test fails](INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)). The `sonnet` at `low` in the source's Tests section means something else: it's what the tests ask of the coding assistant when they run.

The tests come from the second session, written from the source and the contract. The test phase's own source says the test prompt "reads the contract and nothing of the agent's code". The tester on the plane ran them with the real coding assistant answering and no mock. Here's the second of the two, whole. The tests draw its PNG themselves, byte by byte, from a five-by-seven font of the two digits:

```ts
it('reads the number shown by a PNG attachment', async () => {
  const reply = await oneShot('What number does the attached picture show?', {
    attachments: [{ contentType: 'image/png', bytes: drawPng42(), label: 'number.png' }],
    responseJsonSchema: schema,
    model: 'sonnet',
    effort: 'low',
  });
  const raw = JSON.stringify(reply);
  const s = reply.structured as { number?: unknown } | undefined;
  assert.ok(s && typeof s === 'object', `structured missing: ${raw}`);
  assert.equal(s.number, 42, `expected 42: ${raw}`);
});
```

A reply that says 42 in plain text still fails this test. The caller asked for the number in `structured`, under a schema with one number field, and the last two assertions hold the reply to that. The interface itself runs no tests. Its Tests section asks that "every implementor is proven live on its own engine", and each implementor carries those tests in its own package, as this one does.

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

A later compile changes only what moved, and a check on our own tree holds the platform to that. The check isn't in the public repository you'd clone. It compiles the whole platform workspace again with every agent's contract handed back, except the gateway's, whose contract is its OpenAPI document. It fails unless every package comes back byte for byte with no coding session opened. At run time a model is still asked where a source says so, as through the prompt engine above, and that answer is still a model's. A fresh case can read differently on two runs, and a wrong answer can do only what the caller's code lets it do. A judgment the journal recorded is reused on a replay and never asked again.

## From a source in the tree to a process on the plane

1. **The repository is a workspace.** Its root holds a one-line `cernanto.json`, `{ "version": 1, "folders": ["cernanto"] }`, so a platform agent's id is its path. The source `cernanto/llm-prompt/assistant.cern.md` is the agent `cernanto/llm-prompt/assistant`, and its package is committed beside it and kept as source too.
2. **A plane lands the packages and boots from them.** A plane started with this repository's own cli lands the tree's packages the way it lands an author's. An installed release takes its platform from the registry instead. npmjs carries the cli and the runtime, and the install pulls the platform's packages that fit your machine, by the record the runtime carries. Either way, each process starts from its package as yours does, composed with the modules it links ([`platform.ts`](../../runtime/process/src/materialize/platform.ts)).
3. **A change is a deploy.** `cernanto deploy cernanto/<name>` amends the package beside the source, lands it and rolls the agent's version, through the compile that [Inside a compile](INSIDE-A-COMPILE.md) walks through. The host job is the exception, by its own source: a deploy of it lands its package for the next release, and the host's upgrade moves the copy that serves.
4. **An upgrade lands a release by its own rules.** On a plane of several servers, once every host runs the new release, the controller lands the release's packages. When those packages bring a new controller, that controller lands them once more, "so a release is always landed by its own rules" ([Upgrading](../RUNNING-A-PLANE.md#upgrading)).

## What's written by hand

```text
written by hand                              compiled from English sources

runtime/lib      the language runtime        cernanto/compile      the compiler, a job
runtime/process  cernanto-agent              cernanto/controller   the controller, a task
format           the package-format kit      cernanto/gateway      the plane's API, a task
cli              the command-line client     cernanto/host         each host's work, a job
ui               the web UI                  ... and 63 more
```

The runtime keeps what it knows of the platform in one file, [`runtime/lib/src/kernel/seam.ts`](../../runtime/lib/src/kernel/seam.ts). It names the five platform agents the runtime reaches: `cernanto/controller`, `cernanto/host`, `cernanto/config`, `cernanto/packages` and `cernanto/auth`. For each it lists the functions the runtime calls, what it sends and what it reads of the answer. The same file names the store's implementors a machine fits. Its opening comment says why the line falls there: "The platform's agents are compiled from their own sources and move by their own deploys; the runtime is written by hand and moves with a release." Outside the runtime library, the host's launcher, [`runtime/process/bin/cernanto-host`](../../runtime/process/bin/cernanto-host), names `cernanto/host` to start it. A check in our own repository compiles the seam's types against the contracts the tree's packages carry. It turns red the day a contract moves in what the runtime sends or reads. A parameter that only changes places moves nothing, since the runtime sends every call by name.

The scripts that pack and publish a release are written by hand too, and they stay in our own repository. For scale, counted on 2026-12-04: the 67 sources hold 174,019 words of English, compiled into 61,365 lines of TypeScript, the tests not counted. The hand-written side is about 61,000 lines: the runtime library 30,059, the process package 8,792, the format kit 4,365 and the cli 18,107, the web UI not counted.

## Recorded: the plane lists its own

The plane lists its own agents just as it lists yours. Recorded on our dev plane on 2026-12-05 with `cernanto ls -n cernanto`, here's the top of its answer and six of its 67 lines. Each line of the table is cut after the calls-out column, which leaves off the last three columns: the active calls out, the AI tokens and the AI cost.

```text
local plane   namespace cernanto   67 agents   10:31:00

AGENT                           TYPE       STATUS    CPU  RAM    SNAPSHOT  JOURNAL  CALLS IN  ACTIVE IN  CALLS OUT
cernanto/compile                job        ready     0m   360Mi  -         24Ki     4048      0          6482
cernanto/controller             task       ready     0m   232Mi  -         15Ki     7153      0          6208
cernanto/gateway                task       ready     0m   201Mi  -         10Ki     8511      0          10.6K
cernanto/host                   job        ready     1m   105Mi  -         127Ki    0         0          0
cernanto/llm-prompt             interface  contract  -    -      -         -        264       0          528
cernanto/llm-prompt/assistant   module     linked    -    -      -         -        264       0          528
```

The 67 are of three kinds. Fifteen are agents running, `ready`: ten tasks, four jobs and one service. Forty-six are modules, `linked`, which run inside the agents that link them; the prompt engine read above is one, with 264 calls in. Six are interfaces, `contract`, which nothing runs. A call through an interface is served by its implementor, and an interface's line sums its implementors' figures, so the prompt interface shows the same 264.

The `task` on the gateway's line answered the cli that printed this list, since every request the cli makes of the plane goes through the gateway. The controller's status module made the list, and it holds itself to it: its Tests section asks that `ls` "lists the controller as a ready line". On your own plane, the `job` on the compiler's line compiles any source of yours that a `cernanto deploy` finds changed. A plane started with this repository's own cli lists all 67, since it lands the tree's packages. An installed release's plane lists fewer, since it holds only the store implementors that fit your machine.

## What living under its own rules costs

When a change to one of your agents breaks its contract, the deploy recompiles, in the same run, the agents of your workspace that pin it and are deployed or named in the deploy, and the live verify proves each one ([What a breaking change recompiles](CONTRACTS.md#what-a-breaking-change-recompiles)). A breaking change of a contract the compiler or the gateway calls can't take that road. The verified candidate would become the newest version while every caller still speaks the old shape. For a contract the compiler calls, the running compiler is one of those callers and the plane wedges mid-compile. For one only the gateway calls, the gateway's callers stall, your cli among them. Three more changes take the same road:

- a compiler module whose contract moves
- the coding assistant `cernanto/assistant` with its implementors, which the compiler binds
- `cernanto/machine`, which the compiler's own modules and the coding assistants link

Such a change goes as one `cernanto compile` with the whole platform as its targets, which writes the packages and ships nothing. Then `cernanto dev reset` stops the local plane at once and removes its data, including your deployed agents, and keeps the plane's settings and logins. It then starts the plane fresh on the new packages. Then a `cernanto deploy` runs the verify, and your own agents each need a deploy of their own after the reset. If the change moves what the runtime sends or reads, `seam.ts` changes with it in the same change. That road is slower than your cascade. A compatible change of a platform contract goes by a plain deploy, as yours does.

The other cost is in the reading. The 67 sources average about 2,600 words, because a platform source states the exact wire rules, the refusals and their words, where yours is a few lines. The compiler's source spells out its refusal of a request that doesn't fit its contract, down to the separator: `the <compile|compile-progress> request does not fit its contract: <path>: <message>`, "one entry per field that does not fit joined by `; `". The trace view's source says it of itself: "Every rule below is exact to the character." The host job's source runs to 11,187 words, the longest of the 67, and the 152 words above are the shortest.

## Try it

With nothing running, you can read the package the proof came from. In a clone, from the repository's root:

```sh
tar -tf cernanto/llm-prompt/.cern/assistant.cern
cernanto contract cernanto/llm-prompt/.cern/assistant.cern -o json
cernanto compiled cernanto/llm-prompt/.cern/assistant.cern
cernanto tests cernanto/llm-prompt/.cern/assistant.cern
```

The first lists the six files and the second prints the manifest, `provenance` and all. The last two print the code and the tests from the package file without asking a plane. Give them `cernanto/.cern/compile.cern` or `cernanto/.cern/controller.cern` and they print the compiler's or the controller's the same way. Then read the scheduler against its code: open `cernanto/controller/placement.cern.md` beside `cernanto compiled cernanto/controller/.cern/placement.cern`, and find where it answers `no host`.

With `cernanto dev` running, `cernanto ls -n cernanto` lists the platform's agents on your own plane, and `cernanto config cernanto/llm-prompt` shows which prompt engine it binds. The question at the start works without Cernanto too: before you put your work on a framework, find the code its makers run every day, and check whether it's written with the framework.

## Where to go next

- [Inside a compile](INSIDE-A-COMPILE.md), for the steps a platform source takes as yours does, with a recorded compile and its triage.
- [Contracts](CONTRACTS.md), for the cascade a breaking change takes, which a platform contract takes too unless the compiler or the gateway calls it.
- [The built-in agents](../WRITING-AGENTS.md#the-built-in-agents), the platform agents your source grants by path.
- [Running a plane on your own servers](../RUNNING-A-PLANE.md), for the install that pulls the platform packages that fit each server and the upgrade that lands a release by its own rules.
- [The compiler's source](../../cernanto/compile.cern.md) and [the controller's](../../cernanto/controller.cern.md), the fronts of the two families.
- [The cli's commands](../run/CLI.md), for every option of the commands above.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
