# Watching and debugging: what an agent costs, and why it answered as it did

[Documentation](../README.md) · [Project README](../../README.md)

Three commands, `cernanto ls`, `cernanto calls` and `cernanto trace`, tell you what an agent costs and why it answered as it did, and the web UI shows the same in its tabs. Here's the question they answer. Picture the agent that tells a surf school's students each evening whether tomorrow is a day to paddle out. This morning an instructor forwards you last night's answer: a yes, with waves up to three metres, sent to a class of beginners. The agent is a model in a loop with a forecast tool, so you open last night's transcript: a tool call with the beach's coordinates, the forecast that came back for today and tomorrow, and the model's yes. Why those waves passed isn't in it. Did the model weigh the word "beginners"? Did it read tomorrow's numbers or today's? You replay the run with the tool stubbed to give back last night's forecast, and the model takes another path: it asks for the forecast twice and says the sea is too big. You've paid for more turns and still can't say which of the two paths is your agent. Running it again shows you what the model does this time, and the instructor asked about last night.

A careful transcript is a real record, with every message the model read and every tool call it made, and when the model is the program, it's all there is to read. For open-ended work, where nobody can list the steps before the model has seen the case, a model choosing them is the right shape, and Cernanto has [a loop agent](../write/LOOP-AGENTS.md) for it. But each step here was chosen inside the model on that run, the way the comparison example's [hand-written loop](../../agents/examples/comparison/loop/refund-loop.ts) runs whatever tools its model's last reply asked for, and the next run chooses again. A cause is easier to find among steps that run the same way on the next call.

Cernanto is a new programming language whose sources you write in plain English. Your coding assistant writes an agent's TypeScript once, at the compile, and by default live tests run that code against the real services before it ships. Then the plane, Cernanto's runtime on your laptop or your servers, traces the agent's calls and counts what it uses, with nothing in the source asking. For this guide we landed `surf-both`, the surf check compiled for [Judgments](../write/JUDGMENTS.md), as it stood, in a namespace of its own, `docs-demo`, on our development plane, and deleted it afterwards. We called it once, on 5 December, for a beach at latitude 21.66 and longitude -158.05, and it said tomorrow was a good day, with waves up to 3.26 metres.

Both of the scene's questions have an answer in what the plane kept. Which day the agent reads is decided by its compiled code, which asks for two days of forecast in the beach's own time zone (`forecast_days: 2`, `timezone: 'auto'`) and takes the second, in this line (its package's `code/index.ts`, as Judgments prints it):

```ts
const date = forecast.daily?.time?.[1];
```

Read with `--details`, the call's trace shows what the code handed the decision: the date that line gave, `Tomorrow: 2026-12-06`, and a standard with "at least" in it twice, "at least about 0.7 metres" and "at least about 7 seconds". Nothing the model was handed mentions beginners, since the source never did, and its reasoning says why the big waves passed: "The context sets no upper limit on wave height, so the large waves don't count against the statement under the stated criteria." Nothing ran again to find that, and `cernanto ls` said what the call had cost: 11.0K tokens and $0.0225.

## Recorded: what one call used

`cernanto ls -n docs-demo`, four seconds after the call answered:

```text
local plane   namespace docs-demo   1 agent   12:10:34

AGENT      TYPE  STATUS  CPU  RAM    SNAPSHOT  JOURNAL  CALLS IN  ACTIVE IN  CALLS OUT  ACTIVE OUT  AI TOKENS  AI COST
surf-both  task  ready   5m   228Mi  -         5Ki      1         0          3          0           11.0K      $0.0225
```

Read across from `surf-both`: a task, ready for its next call. Its copy used five thousandths of a core over its last look and 228 mebibytes of memory, and its journal held 5 KiB. Our plane is a laptop, which takes no snapshot. It took one call and made three: the `Config` read in which the runtime asks which decision engine the plane binds ([Judgments](../write/JUDGMENTS.md#the-same-beach-asked-four-times)), the decision, and the text judgment that wrote the reason. The 11.0K tokens are those two judgments' input and output summed, each judgment two turns of the model, and $0.0225 adds the costs the provider reported for them. Both land on `surf-both`'s line, though the requests went out through `cernanto/decision/llm` and `cernanto/llm`: a model's tokens and cost count for the agent that asked. Nine seconds later, `cernanto ls surf-both -n docs-demo` added `Call totals for surf-both since 2026-12-05T10:10:16.178Z.`, the moment its totals count from, in UTC, and its one function, `surfCheck`. The web UI's Overview is the same table, and [What each column says](#what-each-column-says) has every column.

## Find the call that said yes

Our yes to 3.26 metres is one call among the agent's recent ones. `cernanto calls surf-both -n docs-demo` lists them newest first, twenty by default. Each comes with its function, its input and its answer on one line, when it began, how long it took and how many calls it made, and, last, its id. A failed call reads `error:` and its words where the answer stands, but this one ended `ok`, so look among all of them. In the web UI's Calls tab it's under **All**, and **Failed** would hide it. The tab asks for the 200 newest calls and narrows them to one function or one caller. Where an agent's traces are off, `calls` says so, and what it shows was stored before. [Versions side by side](../inside/VERSIONS-SIDE-BY-SIDE.md) has a listing recorded in the terminal.

Copy the call's whole id, from the CALL column or from **Copy the call's ID** on the call's menu. Ours began `docs-demo/surf-both:20228:`: the agent with its namespace, then the number of the version that ran the call, which every copy of that version shares. `cernanto trace <call-id> --details` reads that call however many come in after it. Given the agent's id instead, `trace` reads the latest call stored, and in our recording that was this one. If the agent's traces are off now, that's the latest one stored before they went off. In the web UI, open the call from the Calls tab and press **Details** on the decision's message.

## Recorded: the call, read back

`cernanto trace surf-both --details -n docs-demo`. Cut from it: the head's second line (when the call came and from where), a 4 ms `Config` exchange, the text judgment that wrote the reason, the answer, the ends of the ids, and the verdict that closes the analysis:

```text
Surf Both · Surf check  ok  15.1s  docs-demo/surf-both:20228:...

12:10:15  ← API
            Surf check
            Latitude:  21.66
            Longitude: -158.05

12:10:15  · openapi raw/getV1Marine  297ms

12:10:15  → Decision
            Decide if
            Prompt:                      Tomorrow is a good day to surf: the waves are big enough to ride and come in long enough in period to carry a surfer.
            Tomorrow:                    2026-12-06
            Highest Wave Height Metres:  3.26
            Longest Wave Period Seconds: 10.65
            Rideable Wave Criteria:
              Big Enough To Ride:           the highest wave height is at least about 0.7 metres
              Long Enough To Carry ASurfer: the longest wave period is at least about 7 seconds
            Settings:
              Certainty: 0.5
12:10:23  ← Decision  7.4s · $0.01 · claude-sonnet-5-5  cernanto/decision/llm:20164:...
            true
            Analysis: |
              The context gives criteria for a good surf day: a highest wave height of at least about 0.7 metres, and a longest wave period of at least about 7 seconds.

              For tomorrow (2026-12-06), the highest wave height is 3.26 m, well above 0.7 m. The longest wave period is 10.65 s, above the 7 s threshold. Both conditions are met.

              The context sets no upper limit on wave height, so the large waves don't count against the statement under the stated criteria.
```

Read top down, it's the program in the order it ran, and the first line says the call ended `ok` after 15.1 seconds. `← API` is our call arriving with its two arguments. The forecast was one operation of the Open-Meteo document the source grants, and `297ms` is how long it took. Then the code asked the decision one question, and `--details` shows everything it handed over. The prompt and the certainty are the two literals of the code's `decideIf` call, which [Judgments](../write/JUDGMENTS.md) prints. The day and the two numbers came from the forecast. The criteria are the standard the compile's repair wrote after [the first live tests failed without one](../write/JUDGMENTS.md#the-live-tests-caught-a-decision-with-no-standard). `7.4s` is how long that call took, `$0.01` the cost the provider reported, to the cent, and `claude-sonnet-5-5` the model. The id after them is the judgment's own call. `cernanto trace` reads it with `--details`, down to the prompt of each of its two turns ([Traces](TRACES.md#what-a-judgments-trace-shows)).

So the yes came from a standard with two floors and no ceiling, which the compile wrote for a source that says "Tomorrow is good when the waves are big enough to ride and come in long enough to carry a surfer." The decision answers `true` or `false` into the code's next line, or fails as inconclusive. It couldn't fetch a second forecast or call a tool, so on each call of this version the day it judges is the one that line read. It could still say yes to 3.26 metres, because the source set only lower bounds and the code enforces no ceiling. A ceiling is a rule, and a rule goes in the source, where the code computes it: [Where it stops](../write/JUDGMENTS.md#where-it-stops), in Judgments, shows one kept as code.

## The model decided once

At the compile, the coding assistant, a model too, decided which day of the forecast the surf check reads, where each judgment sits, and what each one is handed and asked. A second session wrote the tests from the source and the contract without seeing the code, and the tester on the plane ran them against the real forecast. The first round failed, and a triage found the code at fault and sent the failure back to the code session, whose repair wrote the standard above. The package holds what passed, and a later compile changes only what moved ([Changing a deployed agent](../WRITING-AGENTS.md#changing-a-deployed-agent)). So the trace you just read shows the steps of a program written once, at the compile.

Call `surfCheck` again with the same coordinates while that version serves, and it runs the same code. It asks for the forecast the same way and reads the day with the same line, then asks the same question with the same standard. What can differ is the world's answer, a new day's forecast, and the judgment's reading of it, which is typed and lands on one of the paths the code wrote. After a deploy, the same call reaches the new version's code ([Versions side by side](../inside/VERSIONS-SIDE-BY-SIDE.md)). A replay after a crash is the call that was cut short. In a task, a service or a worker it reads its recorded judgments back from the journal and asks none of them again, and a job's body records nothing ([The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md#what-the-journal-holds-and-nothing-else)). A call you make by hand is a new call. Its judgments are asked again and use tokens again. On a subscription, the cost beside them is the provider's price for those tokens, which you aren't charged.

## Give someone else the failing call

Save the smallest input that still gives the wrong answer in a [notebook](../write/NOTEBOOKS.md#debug-an-answer). Include the record that must exist beforehand, the result you expected and a second input that works. Replace customer data with invented values. For a call that sends or pays, reproduce it against a simulation. Each press makes a new call.

## Turn on debug, then call it again

A trace at `on` keeps the calls, the operations and what the code printed. The code a compile writes is also taught to note each operation with its data in debug lines, and those are kept only while the agent's traces stand at `debug`. Set that under Traces in the agent's Settings tab, or with `cernanto traces <agent> debug`. The agent starts again as a new version, and the calls that version takes carry the lines. Once `cernanto ls` shows it ready, read the next call with `cernanto trace <call-id> --debug`, or in the Trace and Calls tabs. The call you came for gains no debug lines, since a process writes them only when its launch named their section. [Traces](TRACES.md#from-the-compile-to-the-trace) has the mechanism, and a call recorded at debug.

Then ask again. A call's menu in the Trace tab has **Load in send box**, which sends nothing: it fills the box at the foot of the conversation with the call's function and its arguments, here `surfCheck` with the beach's latitude and longitude. In the Calls tab it's on the menu of a call you opened, for an agent you can call, and the menu on a line of the list doesn't have it. **Copy as cernanto call** copies the same call as a `cernanto call` line. Typed by hand, the call is `cernanto call <agent> <function>` with the arguments as `name=value`, each read by its declared type. On an interactive terminal the cli tells the call as it runs and then gives its answer. In a pipe it prints the answer alone. Behind both roads are the two operations of the plane's API that call any function of any agent, `callAgent` and `callAgentStream`, which the plane keeps as a person's tool to debug, test and trace an agent. With `cernanto trace <agent> -f --debug` open in another terminal, the new call's lines arrive while it runs.

## Recorded: a module's function, by itself or inside an agent that links it

A module is code linked into the agents that use it, so a call of its function runs inside one of them, or in the module by itself. `examples/basics/formal` is a module whose source says what it does in one sentence, `Greet formally: "Good day, <name>."`. Its package holds this function, with its import, its type and its doc comment cut (`code/index.ts` in [`formal.cern`](../../agents/examples/basics/.cern/formal.cern)):

```ts
export async function greet(name: string): Promise<Greeting> {
  const person = z.string().parse(name);
  return { greeting: `Good day, ${person}.` };
}
```

In the same namespace, `cernanto call examples/basics/formal greet name=Ada -n docs-demo` called it by itself:

```text
started by itself as examples/basics/formal-standalone; it parks when idle, and this ends it: cernanto delete -n docs-demo examples/basics/formal-standalone
{"greeting":"Good day, Ada."}
```

Then `cernanto call examples/basics/formal greet name=Ada --in examples/basics/usher -n docs-demo` ran it inside `examples/basics/usher`, a task that links it, in the usher's own copy. It answered the same `{"greeting":"Good day, Ada."}`. The listing then showed `examples/basics/formal` as a `module`, `linked`, with no CPU, memory or journal of its own, and `examples/basics/formal-standalone` beside it as a `service`, `ready`. `--in` names a task, a service or a job that links the module. A worker can link one too, but it takes no call. In the web UI, a module's send box has **In** before the function: `by itself`, or one of the tasks, services and jobs that use it. The standalone agent parks when idle and comes back with its memory ([A module and its user](../WRITING-AGENTS.md#a-module-and-its-user)).

## Start over, or stop

Use `cernanto crash <agent> -n <namespace>` to test recovery in a disposable namespace. It ends one process immediately, including any work in progress. The agent must have exactly one ready copy. A new process can replay recorded work on the same version. A job loses its live call, and an unrecorded external write can happen again. The command refuses platform agents. If it cannot confirm recovery within 45 seconds after the process ends, check `cernanto ls` and the trace before repeating the command.

`cernanto restart <agent>` runs a service's, a worker's or a job's program again from the top, as a new version of the same code with an empty memory. What the old process held, a socket or a lock, goes with it. The agent's menu has **Restart** for a service or a job and **Run** for a worker. A task, like the surf check, keeps nothing between calls, so it has nothing to restart. A copy that crashed comes back another way, from its journal and, where one was taken, its snapshot (a server with CRIU takes them, and never for a job) ([The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md)). A module's standalone agent isn't restarted either. `cernanto restart` refuses it, and the delete its first call printed ends it, so the next call by itself starts it anew. `cernanto cancel <call-id>` ends one call, the agent stopping it at its next step, and a running call's menu has **Cancel**. Cancelling the id of a module's call made inside an agent cancels the agent's call it runs inside.

To stop an agent itself, delete it. `cernanto delete <agent>` removes it from the plane with its memory and the records of its calls, and the agent's menu has **Delete**. The agents that depend on it block the delete unless you force it. There is no hold: nothing pauses an agent and keeps it deployed. A deleted agent comes back with a deploy of its package, and it starts empty.

## The web UI, beside the commands

`cernanto ui` opens the plane's web UI. Its **Overview** is the table `cernanto ls` prints, sorted by any column, with the input and output tokens shown apart and a RESTARTS column the cli's table leaves out. Above it stand the plane's AI cost, the calls active now and what needs a person, such as a login an agent waits for or an agent that failed. Choose an agent, and each of its six tabs stands beside the command that does the same ([An agent's tabs](../UI.md#an-agents-tabs)):

| Tab      | What you do there                                                  | The command                                           |
| -------- | ------------------------------------------------------------------ | ----------------------------------------------------- |
| Trace    | Follow the agent's calls as a conversation, and call a function    | `cernanto trace`, `cernanto call`                     |
| Calls    | Find a recent call and open it                                     | `cernanto calls`                                      |
| Source   | Read or edit the source the agent was compiled from, and deploy it | `cernanto source`, `cernanto deploy`                  |
| Settings | Set its config and its traces, and answer a login it waits for     | `cernanto config`, `cernanto auth`, `cernanto traces` |
| Contract | See what each function takes and answers                           | `cernanto contract`                                   |
| Compiled | Read the code and the tests the compile wrote                      | `cernanto compiled`, `cernanto tests`                 |

![The counter's Trace tab: the six tabs, two calls of next read as a conversation, and the send box under them](../pictures/cernanto-ui-first-reply-light.webp)

A call opened in the Calls tab reads as a conversation or as a timeline of where its time went, with the calls it caused listed under it. On a failed call, a message's **Details** adds the error's stack when one was recorded. Each line of the stack in the agent's own code leads to that line in the Compiled tab, in the version that ran the call, for as long as that version is listed.

The **Map** shows the calls of a whole namespace at once. Every agent is a block and every use a line: a line streams while a call runs on it, a block that holds a call carries the count of its calls, and a line whose newest call failed is red. A call you open, in a list of calls or in a conversation, lights its route there, each line it ran on with its place in the order and its time. [The Map](../write/THE-MAP.md) has the screen.

## What each column says

- **AGENT and TYPE** are the agent's id, as its namespace writes it, and its kind: `task`, `service`, `job`, `worker`, `module` or `interface`.
- **STATUS** is the plane's word for how the agent stands. A task, a service or a job reads one of six words:
  - `ready` when its ready copies reach the number it wants.
  - `degraded` while some are ready but fewer than that.
  - `starting` while none is ready and no copy has said why.
  - `failed` when none is ready and a copy says why.
  - `parked` when it wants no copy.
  - `unknown` when its copies couldn't be read.

  A worker reads `waiting`, `running` or `finished` by its run, or `failed` or `unknown`. `waiting for login` says a call waits for an account. `linked` marks a module, and `contract` an interface, with the count of its stale implementors when it has any.

- **CPU and RAM** are what the agent's copies use in their own processes, summed. Each copy measures itself with Node's own counters, the same on every system. It writes the figures down at every change of its calls and every ten seconds while it works. `5m` is five thousandths of a core over the copy's last look, and `228Mi` is mebibytes. Both stay `-` until every copy has measured itself.
- **SNAPSHOT and JOURNAL** are the snapshot the plane holds of the agent and the journal written since, which a copy coming back after a crash loads and replays. A laptop keeps the journal alone, and a module's line has neither.
- **CALLS IN and CALLS OUT** are the calls the agent took and the calls it made, counted from its first call across all its versions, a replay counted once. A call into a module counts as a call in on the module's line and a call out on the line of the agent whose code made it.
- **ACTIVE IN and ACTIVE OUT** are the calls the agent's copies hold now and the calls they wait on, asked of each copy when the listing is served. A copy that hasn't answered within 300 milliseconds is left out, and a `+` after the count says so: the count is then a floor. `?` says no copy answered. A module's line counts the calls into it running in the copies that link it.
- **AI TOKENS and AI COST** are the input and output tokens of the model requests made for the agent, summed, and their price where the provider reports one. Claude Code reports a price, Grok Build reports one when its server reported a whole cost, a hosted model API has one where the model's price is known, and Codex, Antigravity, a local model and a server of your own report the tokens alone. They count for the agent that asked, whichever of the platform's agents made the request. On a subscription, the cost is the provider's price for those tokens, which you aren't charged.

`cernanto ls -w` prints the table again whenever it changes, and `-o json` gives the exact figures. `cernanto ls <agent>` adds when the agent's totals began and its functions, the agents a module runs inside, and an interface's implementors. The totals and the active calls are counted whatever the agent's traces stand at. No column names the host a copy runs on. [Running on several servers](SEVERAL-SERVERS.md) shows each host's pressure, and how to ask the controller where a version's copies are.

## Where it stops

The listing is a reading of now beside running totals. It keeps no earlier sample, and there's no export of an agent's figures to Prometheus or OpenTelemetry. The plane's `/metrics`, in Prometheus's text format, counts only the requests its router answered, by method and status. CPU and RAM are each copy's own process. What a copy started, such as a coding tool's session or a local MCP server, is in no count. On macOS the memory figure is Node's, lower than `ps` prints for the same process.

`cernanto traces` and the Settings tab say what an agent's traces are set to. A version takes that setting when it starts, so until the new version serves, the old one stores as it did. And a trace shows what a model was handed and the reasoning it wrote. How it got from one to the other stays inside the model, and a fresh judgment can read the same context another way. [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits) has the whole list.

## Try it

After the [Quickstart](../../README.md#quickstart), the basics run on your plane, and these ask no model:

```sh
cernanto call examples/basics/formal greet name=Ada
cernanto call examples/basics/formal greet name=Ada --in examples/basics/usher
cernanto call examples/basics/usher greet name=Ada
cernanto trace examples/basics/usher
cernanto ls
```

The usher's trace shows its greeting made of the module's answer and the counter's number, as the [basics tour's](../../agents/examples/basics/README.md#greeting-formal-usher-welcome-an-interface-and-its-implementors) recorded trace does. `cernanto ls` lists `examples/basics/formal-standalone` beside the module's own line until a delete ends it. With Claude Code, Codex, Antigravity or Grok Build signed in, ask an example for two decisions and read what each was handed and how it reasoned:

```sh
cernanto call examples/basics/severity assessIncident report="The settings page heading has a typo, seen by one customer so far."
cernanto trace examples/basics/severity --details
```

`cernanto ui` shows the same calls in the Trace and Calls tabs. For the agent you run today, take an input it got wrong and stub its tools to give back what they gave that time. Run it five times and write down each run's tool calls. If the runs differ, the bad run's transcript speaks for that run alone.

## Where to go next

- [Follow a loop investigation](TRACES.md#follow-an-investigation) from an IT ticket to the cited evidence. Check the report against the records in the [IT desk notebook](../../agents/examples/notebooks/loop-finds-out.md).

- [Traces](TRACES.md), for what `on`, `debug` and `off` store and how long a trace is kept.
- [Judgments](../write/JUDGMENTS.md), for the surf check's four compiles and how a judgment runs.
- [The web UI](../UI.md#an-agents-tabs), for each tab, and [A module's function](../UI.md#a-modules-function) for the send box's **In**.
- [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md), for what the JOURNAL and SNAPSHOT columns hold and what a replay reads back.
- [Running on several servers](SEVERAL-SERVERS.md), for each host's pressure and where a version's copies run.
- [The cli's commands](CLI.md), for every option of `ls`, `calls`, `trace`, `call`, `restart` and `cancel`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
