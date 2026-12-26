# Choosing an agent type: one line decides what a crash or a deploy does to your agent

[Documentation](../README.md) · [Project README](../../README.md)

Say you look after the systems of a city library with twelve branches, and you're putting agents to work: one answers patrons' questions from the staff handbook, one gives each hold on a new bestseller the next place in its queue, one pings a branch's router when asked, and one wakes at 7:00 on weekdays to ping all twelve before they open. Your agent framework gives all four the same shape, a model in a loop calling tools, and leaves the rest to you, differently each time: where each one keeps its state, what wakes it, what a crash does to it and how it scales. Say your answers hold 999 days in 1,000. On the thousandth, the holds agent's process dies after the queue answered 41 and before the loop saved that answer. The rerun resumes from the last save, asks the queue again and gets 42, so place 41 belongs to nobody, and when the book comes back, the branch sets it aside for a patron who doesn't exist.

The library can check a due date with a rule. If a patron says a book they returned still shows as overdue, the next useful check could depend on a transfer receipt from another branch. [When to use a loop agent](LOOP-AGENTS.md) explains when to let a model investigate. Choose the lifetime of the surrounding program separately.

Write a Cernanto agent in plain English in `<id>.cern.md`. Without a `Type:` line it is a task. The compiler writes and tests its code. Choose another type when the work needs a different lifetime or execution strategy. For the library's queue, one count for everyone who asks, use a service like the [counter](../../agents/examples/basics/counter.cern.md). Here is its source without the license lines.

```md
# Counter

Type: service

Hand out queue numbers from one count this agent keeps for everyone
who calls it. Each call gets the next number: 1, then 2,
then 3, and so on. Never hand out the same number twice, even when
calls arrive together.
```

The agent that takes a place for each hold is a task, like the desk we wrote for [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md#recorded-a-desk-killed-eight-seconds-after-its-call-began). The desk takes the counter's next number, waits thirty seconds and answers. We killed its process with `kill -9` eight seconds into a call for Ada, after it had taken her number. A new process answered `{"number":5,"name":"Ada"}`. The counter gave us 4 just before the call and 6 after it. The desk's journal handed back the 5, so the counter was asked once.

## The six kinds, side by side

| `Type:`        | Copies                                                                                                 | Its journal records                                                                                                                                        | A crash mid-call                                                                      | A deploy                                                                                                                                                                                                                      | It remembers                                       |
| -------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| task (no line) | as many as its measured load needs, up to the plane's copy limit, and none when nobody uses it         | each request and its answer, its calls to other agents, its granted OpenAPI and MCP operations, its own timers and random draws, until a mark cuts the log | runs the call again from its first line, the recorded steps answered from the journal | overlap: the new version takes the new calls, and the old one finishes those it holds                                                                                                                                         | nothing past the call                              |
| service        | one, kept up unless the operator lets services park                                                    | the same, for every call its copy takes, kept for the life of the version or until a snapshot                                                              | its memory and the calls it holds come back from its journal                          | replaced, the old version's copy closed first, with fresh memory: a call that waited only on the old memory starts again in the new one, and one with an armed timer or a call to another agent in flight finishes on the old | its module variables, for the life of the version  |
| job            | one, always up                                                                                         | each request its copy takes and the answer, nothing of its body                                                                                            | ends the call, failed, and nothing runs it again                                      | overlap, as a task                                                                                                                                                                                                            | its process's memory, for the life of the process  |
| worker         | one, running one program per version; nobody calls it                                                  | its program's steps, kept for the life of the version or until a snapshot                                                                                  | replays its run from the journal, timers and variables included                       | replaced: its run ends, and the new version starts its own                                                                                                                                                                    | its module variables, for the life of the version  |
| module         | inside each agent that links it, or by itself as `<module>-standalone`, a service that parks when idle | nothing of its own: its steps are that agent's                                                                                                             | as that agent                                                                         | each agent that links it gets a new version, by its own kind's rule                                                                                                                                                           | nothing shared: each agent's process holds its own |
| interface      | none: an implementor serves each call                                                                  | nothing                                                                                                                                                    | nothing runs                                                                          | a change to its contract, even a compatible one, recompiles its implementors and consumers that the deploy names or that are deployed                                                                                         | nothing                                            |

The table covers the six lifecycles. **`Type: loop` uses the task lifecycle.** It can scale out, park and recover like a task. What changes is who chooses the next step. For a task the compiler generates the procedure in TypeScript. For a loop it generates the contract and a coding assistant chooses tools at runtime. Recorded moves survive a restart. A fresh session can make a different choice about what to do next. [When to use a loop agent](LOOP-AGENTS.md)

The copy limit is the number of live hosts times the setting `copies-per-host`, which is 4 when unset, so four copies on a laptop ([`execution.cern.md`](../../cernanto/controller/execution.cern.md)). An agent that implements an OpenAPI document is scaled like any other agent of its type, with one difference: it's never without a copy, since a request by its document starts none. So a task with a document rests at one copy where a plain task rests at none. A plain task starts at none too: a deploy starts no copy of it, `cernanto ls` reads `parked`, and its first call starts one. The platform's own agents follow the same rules by their kinds, but the handful of the plane's bring-up set, which run one copy on every host ([`autoscaler.cern.md`](../../cernanto/controller/autoscaler.cern.md)). A copy of a task or a job takes every call it's sent and starts it at once, with no limit of calls at a time. For a task, the plane adds a copy when the copies' measured load has stayed above its target for a few minutes, and closes one when it has stayed low for longer ([Running on several servers](../run/SEVERAL-SERVERS.md#more-copies-of-the-desk-one-copy-of-the-crm)). A job is one process, always up. Its live body lives in that process, a tool, a session or a connection, with whatever its code keeps there, so every call has to find the same process: the plane adds no second copy and never parks the one. A service's one copy takes up to 1,024 calls and serves them side by side. Each call takes its turn at an `await`, so a call that waits holds nobody up. That's how the basics' [approval](../../agents/examples/basics/README.md#approval-a-call-that-parks-ask-a-person-and-wait) service holds a request in one call while another call, the person's decision, wakes it.

What a journal doesn't hold runs again on a replay: a bare `fetch`, an http client, a database driver, a command line. The agent's own timers (`setTimeout`, `setInterval`, `setImmediate`, `AbortSignal.timeout`) and clock reads are recorded, so on a replay a timer waits only what was left of it and a clock read gets the value it read the first time ([What the journal holds](../inside/JOURNAL-AND-SNAPSHOTS.md#what-the-journal-holds-and-nothing-else)). Commands follow the same split, each run with Node's own modules. A task runs one for deterministic files-in, files-out work, which a replay runs again. A job runs the live ones: the basics' `ping`, and an AI session whose answers steer the work, like the coding assistant behind the web UI, `cernanto/ui/vibe`. A service and a worker run none, and call a task or a job that does. The interface row needs a reason: a compatible change to an interface still recompiles its implementors and consumers, because an implementor lands only at its interface's exact hash ([What a breaking change recompiles](../inside/CONTRACTS.md#what-a-breaking-change-recompiles)).

## What each journal keeps, and for how long

A journal is the log each copy keeps of what it did, the one a replay reads after a crash ([The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md)). What goes into it, and how long it stays, is what each kind's guarantee rests on:

- **A task** records each call it takes: the request when it arrives and the answer when the call ends, and between them every call it makes to another agent, every granted OpenAPI or MCP operation, its timers, its clock reads and its random draws. A bare `fetch`, a database query or a command runs again on a replay. After a crash, a new process runs the call again from its first line and the journal answers each recorded step, so every agent it called is asked once, as the recorded desk below shows. A call that ended needs nothing more from the log, so on a laptop, once a task's journal reaches a bound with none of its calls running, the task writes a mark and cuts the log there; on a server with CRIU, a snapshot cuts it as it cuts a service's ([`snapshot.ts`](../../runtime/lib/src/kernel/snapshot.ts)).
- **A service** records the same for every call, and keeps it. Its memory is what those calls did to its variables, so a restart replays the journal to bring the memory back. On a laptop the whole journal stays for the life of the version, and the counter's count comes back after a kill by that replay. On a server with CRIU, the host job takes a snapshot of the copy's process once its journal reaches the bound, and the journal is cut below that mark, so a restart loads the snapshot and replays only what came after it. A new version starts with fresh memory and a journal of its own.
- **A worker** records its program's steps as a service does, and keeps its journal the same way, so a crash brings back its run with its timers and variables.
- **A job** records the requests its copy takes and their answers, and nothing of its body. A request is answered once, and a caller that sends it again gets the same answer rather than a second run. Its steps run live, so a process that dies in the middle of a call ends that call, failed, in words that end "a job's call is not run again" ([`log.ts`](../../runtime/lib/src/kernel/log.ts)), and a failure ends the call too. Its journal is cut at a mark whenever it reaches the bound.
- **A module** keeps no journal of its own. Its calls, operations and judgments are recorded in the journal of the agent it runs in, as that agent's steps.
- **An interface** runs nothing and records nothing. The kind of the implementor that serves a call decides what is kept.

## How to choose

Ask what the work needs, and stop at the first yes:

- Nobody calls it, and it keeps its own time ("every weekday at 18:00")? A **worker**. If another agent needs it, it's a service.
- A capability several providers will offer, so callers needn't know which? An **interface**, and each implementor picks its own kind.
- A how-to several agents would each describe ("price a quote"), called often, reading the world at most, with no write of its own that must happen once? A **module**, which runs inside each of them ([A module or a task](#a-module-or-a-task)).
- It remembers between calls, or holds a wait another call wakes, like a person's approval? A **service**.
- It runs a live tool, or an AI session, whose answers change from run to run? A **job**.
- Can you name the procedure and the question that needs judgment? Keep the procedure in code and [ask just that question](JUDGMENTS.md).
- Does each clue determine what to investigate next? Consider a **loop** with read-only tools. A compiled caller can check the findings and decide whether to act. [Compare the four approaches](LOOP-AGENTS.md#choose-how-much-work-to-give-the-model)
- Anything else is a **task**, and you write no line. A wait alone doesn't make a service: a task waits on a moment or a provider's push inside its own call, as the basics' `triage` waits its minutes ([Which kind holds a wait](WAITING.md#which-kind-holds-a-wait)).

Sorted this way, the library's handbook question is a task, like the basics' `team-notes`, and the ping on request is a job, like the basics' `ping`. The holds split in two, as above. The count that remembers between calls is a service, and the agent that takes a place for each hold is a task, which runs on as many copies as the morning's holds need. The 7:00 check is a worker: the plane starts it with its version, and its code keeps its own time and calls the ping job.

Changing the line changes how the agent lives. The next deploy writes the code again from the source, in the new kind's shape, and says why: `the agent's type changed from <the entry's> to <the source's>: writing from the source`. For a deployed agent turned into an interface, it says `an interface compiles to a contract alone` instead ([`change.cern.md`](../../cernanto/compile/change.cern.md)). A kind written anywhere else states nothing. A sentence such as "A service." is prose, and a type word in the file's name makes an id with a dot, which the compile refuses ([How the agent lives](../WRITING-AGENTS.md#how-the-agent-lives)).

## A module or a task

Both can hold a how-to that several agents need. They differ in where the code runs.

**A module runs inside each agent that links it.** It's loaded into that agent's process and called there, with no process of its own and no hop over the wire. That saves a process per agent: each copy of an agent is a Node process of its own (in the platform's listing recorded below, the controller's copy used 232Mi and the compiler's 360Mi), while a linked module shows no CPU, memory or journal of its own, as the recorded listing of `formal` below does. Its module-scope variables live in its host's process and last as the host's own memory does, so each agent that links it keeps a copy of its own and nothing is shared between them: keep them to a cache or a fixed lookup, never a count every caller must see. A module also shares its host's fate. A fault or a leak in it is the host's, and its calls, operations and judgments are recorded as the host's steps ([`shape-module.md`](../../cernanto/compile/sessions/doctrine/shape-module.md)).

**A task runs in copies of its own.** It's called over the wire, each call recorded at both ends, and it gets copies by its own measured load and goes to zero when nobody uses it. Its memory, its failures and its load are its own, so a fault in it, or a flood of calls to it, stays in its own processes rather than its callers'. A write that must happen once, a send or a charge, belongs to a task: what a module reaches through an npm package or a bare `fetch` runs again whenever its host's call is replayed.

**Values cross either one as data.** The compiler has every exported function parse its parameters with zod as its first statement, a module's too, since a module's function can also be called from outside its host, by itself or with `--in`, over the wire ([`language.md`](../../cernanto/compile/sessions/doctrine/language.md): "The wire delivers json"). The parse hands the module a copy, so a change its caller makes afterwards never reaches it, and a function passed as a parameter fails where it's used ([`glue.ts`](../../runtime/process/src/materialize/glue.ts)). What a module can do is keep a live object of its own in its module scope, such as a parser, an in-memory index or an SDK client, in each host's process, and answer data computed from it.

So choose a module for a how-to that is called often from inside other agents' calls and reads at most, where a process and a hop per call would cost more than they give. Choose a task when the work should scale or fail on its own, holds a write that must happen once, or is worth calling and testing by itself.

## What the line decides, in the order it happens

1. **The compile reads it and says so.** For the counter it prints `reads a service, from the Type: label`. The recorded first deploy of `late-fee`, a source with no `Type:` line, printed `10:26:31  late-fee  plan         reads a task` ([Inside a compile](../inside/INSIDE-A-COMPILE.md#the-first-compile-26-seconds)). In the grammar's words, "The Type line is the one home of the kind: nothing else in the source, and nothing in its file's name, states it" ([`grammar.cern.md`](../../cernanto/compile/grammar.cern.md)).
2. **The coding assistant writes in that kind's shape.** Its code session gets the guidance for that kind, from one file per kind ([`sessions.cern.md`](../../cernanto/compile/sessions.cern.md)). A task "serves isolated calls" and "nothing crosses between calls" ([`shape-task.md`](../../cernanto/compile/sessions/doctrine/shape-task.md)). A service "serves its calls side by side, as a Node.js server serves its requests: one thread, every call taking its turn at each `await`", and its "module variables persist across calls, crashes and restarts of the same deployed version" ([`shape-service.md`](../../cernanto/compile/sessions/doctrine/shape-service.md)). So the counter's count is one variable. `next` raises it and reads it with no `await` between, so two calls that arrive together can't get the same number. Here it is from `code/index.ts` in [`counter.cern`](../../agents/examples/basics/.cern/counter.cern), without its debug lines and the function's doc comment:

   ```ts
   /** The one count this service keeps for every caller. */
   let issued = 0;

   export async function next(): Promise<number> {
     issued += 1;
     const number = issued;
     return number;
   }
   ```

   One of the package's two tests asks for five numbers at once and checks that they're distinct and consecutive. `cernanto tests examples/basics/counter` prints both.

3. **The gates hold the code to the kind** ([`gates.cern.md`](../../cernanto/compile/gates.cern.md)). In a task, the task gate would refuse that variable with `a task keeps no state across calls: the module variable "<name>" is memory`. The message goes on to name the way out: say in the source that the agent keeps it between calls, as a service or a job, or keep it in an agent that owns storage. A worker exports exactly one function and an interface carries no body, while a service's or a worker's code can't import `node:child_process`. Once the type-check passes, the compiled code of every kind but an interface is loaded, and it must define the kind its source states. Otherwise the gate says `the source says <expected type> but the compiled code defines <kind>`. An interface passes its shape gate and the type-check, and nothing of it is loaded.
4. **The plane runs it by the kind.** The counter's manifest records `"type": "service"`. When the controller plans a version, its rollout module reads the type (`code/index.ts` in [`rollout.cern`](../../cernanto/controller/.cern/rollout.cern)):

   ```ts
   const overlap = type === 'task' || type === 'job';
   if (!overlap) working = drain(working, (v) => v.agentId === agentId && ofLife(v, entryLife));
   ```

   A task's or a job's new version starts beside the old one. For a service or a worker, the older versions are marked draining before the new one is added, and the new one replaces them. A few lines on, the same `overlap` leaves a task's or a job's copy with no limit of calls at a time and gives a service's or a worker's its one: `...(overlap ? {} : { slots: 1 })`.

So you decide the kind, in a line. A task compiles to code once. With `Type: loop`, a coding assistant chooses the steps again at each call. The counter's package records `claude-sonnet-5-5` at medium effort through Claude Code, one attempt, and tests that passed on 2026-11-11. A second session that never saw the code writes the tests from the source and the contract, and the tester on the plane runs them live. A failure caused by the code or the tests goes back to that side for another round ([When a test fails](../inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)). Workers, interfaces and compiles handed their code run no live tests. The package keeps what passed, and the rollout's two lines ask no model when they run, so every agent of a kind meets a crash or a deploy by the same rules. A model still answers at run time where the code asks it to. The compiled `team-notes` asks the decision engine typed questions: `decideFilter` for the notes that bear on a question, and `decideIf` for whether they hold the answer. Then it has the language model write the answer from them (`code/index.ts` in [`team-notes.cern`](../../agents/examples/basics/.cern/team-notes.cern)). A fresh answer there can still be wrong inside what the code allows, and a replay hands back the recorded one instead of asking again ([Judgments](JUDGMENTS.md#the-model-decided-once)).

## Recorded: the kinds at work

**A task and a service.** Here's the log of the desk's run from the top of this guide:

```text
counter before: 4
call started 10:50:02
killing pid 88533 at 10:50:10
call answered 10:50:42
counter after: 6
```

The new process ran the desk's function again from its first line. Its journal answered the call to the counter with the 5 it had recorded, so nothing was posted to the counter. The counter, a service, kept one count for every caller: our 4, the desk's 5, our 6. In the basics tour, the counter's own process was killed between two calls, after it answered 3. Its next call answered 4, the count replayed from its journal ([counter, a service](../../agents/examples/basics/README.md#counter-a-service-is-the-install-working)).

**A module.** For [Watching and debugging](../run/WATCHING-AND-DEBUGGING.md#recorded-a-modules-function-by-itself-or-inside-an-agent-that-links-it), `cernanto call examples/basics/formal greet name=Ada -n docs-demo` started the module by itself:

```text
started by itself as examples/basics/formal-standalone; it parks when idle, and this ends it: cernanto delete -n docs-demo examples/basics/formal-standalone
{"greeting":"Good day, Ada."}
```

Then `cernanto call examples/basics/formal greet name=Ada --in examples/basics/usher -n docs-demo` ran it inside the usher's own copy, and it answered the same. The listing showed `formal` as a `module`, `linked`, with no CPU, memory or journal of its own. The usher, a task, calls the module and the counter in one line, `await Promise.all([greetFormally(who), next()])` (`code/index.ts` in [`usher.cern`](../../agents/examples/basics/.cern/usher.cern)). Its manifest pins the first as `"type": "module"`, which runs in the usher's process. It pins the second as `"type": "service"`, a call over the wire that the usher's journal records ([A call is a function call](../inside/A-CALL-IS-A-FUNCTION-CALL.md#the-road-between-two-copies)).

**An interface.** `examples/basics/greeting` is a contract alone, which the listing shows as `contract`. `welcome` grants it, and its running code names no implementor. These two lines bind the greeter the caller names and call it (`code/index.ts` in [`welcome.cern`](../../agents/examples/basics/.cern/welcome.cern)):

```ts
const client = await examplesBasicsGreeting(greeter);
const result = await client.greet(who);
```

In the [basics tour](../../agents/examples/basics/README.md#greeting-formal-usher-welcome-an-interface-and-its-implementors), two calls changed only `greeterId`:

```text
$ cernanto call examples/basics/welcome welcome name=Ada greeterId=examples/basics/formal
"Good day, Ada."
$ cernanto call examples/basics/welcome welcome name=Ada greeterId=examples/basics/usher
"Good day, Ada. You are number 102."
```

`formal`, a module, answered inside welcome's own process. The usher answered over the wire, with a number from the counter. Welcome's Tests section grants the usher, and its tests greet through both.

**A worker.** The basics' `clock` says "Five seconds after it starts, and every five seconds after that, announce the time. After thirty seconds, finish." Nobody calls it: its deploy starts its one exported function, and its code keeps its own time with a plain `setTimeout`. Here's the end of its recorded trace, from the [basics tour](../../agents/examples/basics/README.md#clock-a-worker-a-program-on-its-own-schedule):

```text
10:11:13  · slept 5.0s
10:11:13  The time is 2026-09-27T10:11:13.085Z
10:11:18  · slept 5.0s

10:11:18  → reply  30.0s
            Done
```

`→ reply  30.0s` is the run's answer, thirty seconds after the plane started it. The library's 7:00 check has the same shape. It calls the ping job where the clock announces the time, and it loops without returning where the clock finishes.

**Jobs.** The plane's compiler is a job. The controller, whose rollout module the lines above come from, is a task. Recorded on our dev plane with `cernanto ls -n cernanto`, here are their lines, cut after the journal column ([the platform's listing](../inside/PLATFORM-IN-ITS-OWN-LANGUAGE.md#recorded-the-plane-lists-its-own)):

```text
AGENT                           TYPE       STATUS    CPU  RAM    SNAPSHOT  JOURNAL
cernanto/compile                job        ready     0m   360Mi  -         24Ki
cernanto/controller             task       ready     0m   232Mi  -         15Ki
```

Of the fifteen platform agents running there, ten were tasks, four were jobs and one was a service. The compiler's `24Ki` is its copy's journal, which holds the requests it took and their answers and nothing of a compile's body.

**Two versions of a task.** For [Versions side by side](../inside/VERSIONS-SIDE-BY-SIDE.md#recorded-a-five-minute-quote-across-a-deploy), we started a five-minute call to `quote`, a task written for [Contracts](../inside/CONTRACTS.md), four seconds before a deploy. The old version, `20183`, answered it at the price it had read before the deploy. The next call went to `20195`, the version the deploy had started beside it.

## Where it stops

A service's memory belongs to its version. A deploy starts the new version with fresh memory, so the counter starts over at 1. A call that waited only on the old memory starts again in the new version from its first line. A call with recorded work outstanding finishes on the old version instead, while that process lives, but whatever would wake it can arrive at the new one. The approval service arms a timer for each request, so a request pending at a deploy stays on the old version. An `approve` sent after the deploy reaches the new version, which holds no request of that name and ignores it. The old request answers `expired` when its time runs out ([What a deploy does to a wait](WAITING.md#what-a-deploy-does-to-a-wait)).

That's where the library outgrows the counter. Its holds must outlive every deploy, so their queue belongs in an agent that owns storage, such as a database's own agent ([Reaching the outside world](../WRITING-AGENTS.md#reaching-the-outside-world)). A service should keep only what can start over with its version. A service also runs one copy, so its scale is one process's, and work that must scale out is a task's.

A job records nothing of its body. If its process dies in the middle of a call, the call ends with a failure whose words end "a job's call is not run again", and a failure the code throws ends the call too. Nothing runs a job's body twice, but a caller can ask again in a new call, so a job's source says what must not happen twice. The source of the web UI's coding assistant says "A TURN RUNS ONCE". Its compiled code marks each turn with `writeFileSync(join(turnsFolder, turnId), '', { flag: 'wx' })`, a write that fails when the file is already there. So a turn asked again answers that it "was cut short and is not run a second time" (`code/index.ts` in [`vibe.cern`](../../cernanto/ui/.cern/vibe.cern)). [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits) has the whole list.

## Try it

With the examples deployed on your dev plane ([Local setup](../RUNTIME-AND-GUARANTEES.md#local-setup)), work from `agents/` in a clone. Each command uses `-n default` so the calls and the crash reach the same counter. No model is needed.

```sh
cernanto call -n default examples/basics/counter next
cernanto crash -n default examples/basics/counter
cernanto call -n default examples/basics/counter next
cernanto restart -n default examples/basics/counter
cernanto call -n default examples/basics/counter next
cernanto calls -n default examples/basics/counter
cernanto call -n default examples/basics/formal greet name=Ada --in examples/basics/usher
cernanto ls -n default
```

After `cernanto crash`, the count continues from the service's journal. `cernanto restart` asks for a new version of the same code. It answers as soon as the plane queues the change, so a call made right away can still reach the old copy and go on counting. Once the new version serves, its first call answers 1 from fresh memory. `cernanto calls` shows which version answered each call, the number in the middle of the call's id. The `ready` count in `cernanto ls` includes copies of every version. The module's call runs inside the usher's copy, and the listing shows the module as `linked`, with no CPU, memory or journal of its own.

For each agent you run today, fill in the table above. A cell you can fill only by reading its code is a rule you keep by hand.

## Where to go next

- [How the agent lives](../WRITING-AGENTS.md#how-the-agent-lives), the author's short version, with the rules the compile holds each kind to.
- [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md), for the replay, and the snapshot that shortens it on a server with CRIU.
- [Versions side by side](../inside/VERSIONS-SIDE-BY-SIDE.md), for a deploy over calls in flight.
- [Waiting for people, events and time](WAITING.md), for which kind holds a wait.
- [Running on several servers](../run/SEVERAL-SERVERS.md), for copies across servers.
- [The cli's commands](../run/CLI.md), for every option of `cernanto call`, `cernanto restart` and `cernanto ls`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
