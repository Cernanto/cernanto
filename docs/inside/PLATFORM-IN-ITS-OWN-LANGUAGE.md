<a id="the-platform-in-its-own-language-the-compiler-and-the-controller-are-agents-you-can-read"></a>

# How Cernanto runs its own compiler and controller as agents

[Documentation](../README.md) · [Project README](../../README.md)

You can inspect the programs that compile your agent, decide where it runs and serve its API. Start with `cernanto ls -n cernanto`. Each named agent has an English source and a compiled package. The installed set varies with your release and store.

## Which parts are agents

The [compiler](../../cernanto/compile.cern.md) runs as a job. Its [modules](../../cernanto/compile/) handle steps such as planning, generating code, checking contracts and running tests. The [controller](../../cernanto/controller.cern.md) runs as a task. Its [placement module](../../cernanto/controller/placement.cern.md) selects hosts for copies. The [plane's API](../../cernanto/api.cern.md) implements `openapi:./api/openapi.yaml`. The [host job](../../cernanto/host.cern.md) starts the assigned copies on each host.

The compiler source opens like this, with its dependency list shortened.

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

<a id="the-proof-one-platform-agent-read-whole"></a>

## Read the source of a platform agent

Open [`cernanto/llm.cern.md`](../../cernanto/llm.cern.md). This is the agent a dispatch workflow can ask to read an invoice total or extract a tracking number. The first line after the title tells you what it needs.

```md
Uses: cernanto/assistant, cernanto/config, file:llm/prompts/
```

The agent reads its instructions from the [prompt files](../../cernanto/llm/prompts/). It reads its assistant, model and effort from configuration. The source says to bind the coding assistant once per judgment, by name when configured and by the plane's default otherwise. You can see that choice in `code/index.ts` inside [its package](../../cernanto/.cern/llm.cern).

```ts
const client =
  assistant === undefined ? await cernantoAssistant() : await cernantoAssistant(assistant);
```

The agent calls `oneShot` twice on the same client. The first takes the prompt and any attachments. The second takes a prompt that includes the analysis and asks for a typed answer under a JSON schema. The calling workflow receives the value, for example a number from `llmNumber`. Each assistant records its own one-shot so recovery can reuse a completed result without asking the model again.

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

Follow a source through [the grammar module](../../cernanto/compile/grammar.cern.md) to see how it reads `Uses:`. Then open [the trace view](../../cernanto/trace/view.cern.md) to see how the plane renders the conversation shown by `cernanto trace`. To find the model and verification time for a particular package, inspect its `provenance`.

## The model decided once, here too

The coding assistant wrote each platform agent’s code at compile time. The package records which model wrote it. When the controller places a copy, the code runs without a model call. None of the dependencies in the placement procedure calls a model. The placement module's source asks that "every answer is data, the same for the same input". It ranks the hosts that may take a copy by a rule you can read: a host holding no copy of the version first, then the lowest pressure, then the fewest copies held, then the host's name. And it says what happens when no host may:

```md
When no host may take a slot, the
slot is UNPLACED with the first reason met in the order above, in the
execution module's words: `no host` when no live host stands; ...
```

Its first reason became this line of the code in `cernanto/controller/.cern/placement.cern`:

```ts
if (liveList.length === 0) return { reason: 'no host', message: 'no host' };
```

If no host can take your dispatch agent's copy, the scheduler reports why the copy is unplaced and tries again on the next pass. A model wrote that line once and the tests held it to the source. Since then every pass answers the same input the same way, as a scheduler written by hand would.

A later compile can reuse the code when its inputs have not changed. The running scheduler follows the same placement rules on each pass. Where an agent requests a fresh judgment, the model can answer differently. A replay uses the recorded answer.

## From a source in the tree to a process on the plane

1. **The repository is a workspace.** Its root holds a one-line `cernanto.json`, `{ "version": 1, "folders": ["cernanto"] }`, so a platform agent's id is its path. The source `cernanto/llm.cern.md` is the agent `cernanto/llm`, and its package is committed beside it and kept as source too.
2. **A plane lands the packages and boots from them.** A plane started with this repository's own cli lands the tree's packages the way it lands an author's. An installed release takes its platform from the registry instead. npmjs carries the cli and the runtime, and the install pulls the platform's packages that fit your machine, by the record the runtime carries. Either way, each process starts from its package as yours does, composed with the modules it links ([`platform.ts`](../../runtime/materialize/src/layout/platform.ts)).
3. **Each version has its own package.** A platform change can roll an agent through the same deployment machinery as an application change. The host job moves with the host's installed release.
4. **An upgrade lands a release by its own rules.** On a plane of several servers, once every host runs the new release, the controller lands the release's packages. When those packages bring a new controller, that controller lands them once more, "so a release is always landed by its own rules" ([Upgrading](../RUNNING-A-PLANE.md#upgrading)).

## What's written by hand

```text
written by hand                                  compiled from English sources

runtime/lib          the language runtime        cernanto/compile      the compiler, a job
runtime/materialize  cernanto-agent              cernanto/controller   the controller, a task
format               the package-format kit      cernanto/api          the plane's API, a task
cli                  the command-line client     cernanto/host         each host's work, a job
ui                   the web UI                  ... and the rest of the platform
```

The [runtime's platform declarations](../../runtime/lib/src/kernel/seam.ts) name the agents the runtime calls directly, including the controller, host job, configuration, packages and auth agents. They also describe the loop module, API forwarding and store providers. The [launcher](../../runtime/materialize/bin/cernanto-host) starts the host job from the installed release.

<a id="recorded-the-plane-lists-its-own"></a>

## List the platform agents on your machine

Run the listing on your own plane.

```sh
cernanto ls -n cernanto
```

Look for `cernanto/compile` and `cernanto/host` under jobs and `cernanto/controller` and `cernanto/api` under tasks. Use the status and active-call columns to distinguish a running copy from one that is parked. The number of entries includes agents that have no process of their own.

The listing also includes modules marked `linked` and interfaces marked `contract`. A module runs inside the agent that links it. An interface's line sums the figures of its implementors. Each call is served by the selected implementor.

The CLI obtains this listing through the plane's API. The controller's [status module](../../cernanto/controller/status.cern.md) combines version, copy and resource information for each agent.

<a id="what-living-under-its-own-rules-costs"></a>

## What if a change affects the compiler itself?

A platform contract can have callers that are already running, including the compiler itself. A breaking change can therefore affect the very tools needed to deploy a fix. Keep the CLI, runtime and platform packages at matching versions. Follow [the release upgrade procedure](../RUNNING-A-PLANE.md#upgrading) and keep the prior runtime available to versions that still use it.

You can inspect the same dependency relationships in your own workspace. [Contracts](CONTRACTS.md#what-a-breaking-change-recompiles) explains which consumers a deploy can recompile and when to coordinate changes across workspaces.

## Try it

With nothing running, you can read the package the proof came from. In a clone, from the repository's root:

```sh
tar -tf cernanto/.cern/llm.cern
tar -xOf cernanto/.cern/llm.cern cernanto.json
cernanto compiled cernanto/.cern/llm.cern
cernanto tests cernanto/.cern/llm.cern
```

The first command lists the package files. The second prints the manifest, including `provenance`. The last two read the code and tests directly from the package without contacting a plane. Give them `cernanto/.cern/compile.cern` or `cernanto/.cern/controller.cern` and they print the compiler's or the controller's the same way. Then read the scheduler against its code: open `cernanto/controller/placement.cern.md` beside `cernanto compiled cernanto/controller/.cern/placement.cern`, and find where it answers `no host`.

With `cernanto dev` running, use `cernanto ls -n cernanto` to list the platform agents on your plane. Run `cernanto config cernanto/assistant default` to see the default coding assistant. To check for an override, run `cernanto config cernanto/llm assistant`.

You can ask the same question about any framework. Before you adopt one, look at the code its makers run every day. Do they use their own framework to write it?

## Where to go next

- [Inside a compile](INSIDE-A-COMPILE.md), for the steps a platform source takes as yours does, with a recorded compile and its triage.
- [Contracts](CONTRACTS.md), for the cascade a breaking change takes, which a platform contract takes too unless the compiler or the plane's API calls it.
- [The built-in agents](../WRITING-AGENTS.md#the-built-in-agents), the platform agents your source grants by path.
- [Running a plane on your own servers](../RUNNING-A-PLANE.md), for the install that pulls the platform packages that fit each server and the upgrade that lands a release by its own rules.
- [The compiler's source](../../cernanto/compile.cern.md) and [the controller's](../../cernanto/controller.cern.md), the fronts of the two families.
- [CLI reference](../run/CLI.md), for every option of the commands above.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
