# Watching and debugging: what an agent costs, and why it answered as it did

[Documentation](../README.md) · [Project README](../../README.md)

Use `cernanto ls` to check what an agent costs, `cernanto calls` to find a request and `cernanto trace` to see how the agent answered it. The web UI shows the same information in its tabs. Picture a surf school whose agent tells students each evening whether to paddle out the next day. This morning an instructor forwards you last night's answer: a yes, with waves up to three metres, sent to a class of beginners. The agent is a model in a loop with a forecast tool, so you open last night's transcript: a tool call with the beach's coordinates, the forecast that came back for today and tomorrow, and the model's yes. Why those waves passed isn't in it. Did the model weigh the word "beginners"? Did it read tomorrow's numbers or today's? You replay the run with the tool stubbed to give back last night's forecast, and the model takes another path: it asks for the forecast twice and says the sea is too big. You've paid for more turns and still can't say which of the two paths is your agent. Running it again shows you what the model does this time, and the instructor asked about last night.

A careful transcript is a real record, with every message the model read and every tool call it made, and when the model is the program, it's all there is to read. For open-ended work, where nobody can list the steps before the model has seen the case, a model choosing them is the right shape, and Cernanto has [a loop agent](../write/LOOP-AGENTS.md) for it. But each step here was chosen inside the model on that run, the way the comparison example's [hand-written loop](../../agents/examples/comparison/loop/refund-loop.ts) runs whatever tools its model's last reply asked for, and the next run chooses again. A cause is easier to find among steps that run the same way on the next call.

The [surf check](../write/JUDGMENTS.md#one-source-four-compiles) illustrates what to look for. Its answer was yes for a beach with waves up to 3.26 metres. The excerpts below follow that decision through the agent listing, recent calls and detailed trace. Use your own agent and namespace to repeat the steps.

The plane kept enough information to answer both questions. First, which day did the agent read? The compiled code asks for two days of forecast in the beach’s time zone (`forecast_days: 2`, `timezone: 'auto'`). This line from the package’s `code/index.ts`, also shown in Judgments, selects the second day.

```ts
const date = forecast.daily?.time?.[1];
```

Open the decision with `--details`. The example has two minimums, a wave height of about 0.7 metres and a period of about 7 seconds. It has no upper limit and no mention of beginners. The trace explains why large waves passed without asking the model again.

## Recorded: what one call used

Run `cernanto ls` in the namespace where you deployed the task. Look for `surf-both` in this example. The agent took one call and made three. It read the decision binding, asked for a decision and requested a written explanation. The CPU and RAM columns describe the agent's processes. SNAPSHOT and JOURNAL show recovery data.

The model usage is attributed to the requesting agent even when `cernanto/decision/llm` and `cernanto/llm` make the provider requests. Use `cernanto ls surf-both` to see when the totals started and how individual functions contributed.

## Find the call that said yes

`cernanto calls surf-both` lists recent calls, newest first. Each row includes the function, inputs, result or error, start, duration, outgoing calls and ID. In the UI use **Calls → All**. A successful call with an incorrect result will be absent from **Failed**.

Copy the call's whole id, from the CALL column or from **Copy the call's ID** on the call's menu. The runtime assigns the ID before it chooses a copy. It stays with the call across a handoff. `cernanto trace <call-id> --details` reads that call however many come in after it. Given the agent's id instead, `trace` reads the latest call stored, and in our recording that was this one. If the agent's traces are off now, that's the latest one stored before they went off. In the web UI, open the call from the Calls tab and press **Details** on the decision's message.

## Recorded: the call, read back

Run `cernanto trace surf-both --details`. The following excerpt summarizes the inputs and result. The ID is abbreviated.

```text
Surf Both · Surf check   ok   <namespace>/surf-both:c-…
          ← API
            Surf check
            Latitude:  21.66
            Longitude: -158.05
          · Open-Meteo marine forecast
          → Decision
            Decide if
            Context:
              Highest wave height: 3.26 metres
              Longest wave period: 10.65 seconds
              Criteria:
                At least about 0.7 metres
                At least about 7 seconds
            Settings:
              Certainty: 0.5
          ← Decision   cernanto/decision/llm:c-…
            true
```

The trace starts with the incoming API call, then shows the Open-Meteo operation. The forecast supplied the date and measurements. The agent supplied the decision prompt and thresholds. Compare them with [the version that failed its first live test](../write/JUDGMENTS.md#the-live-tests-caught-a-decision-with-no-standard). To inspect the underlying model turns, use `cernanto trace <call-id> --details` with the decision's ID.

The compiler set two minimums and no maximum. It took those rules from the sentence "Tomorrow is good when the waves are big enough to ride and come in long enough to carry a surfer." The decision returns `true` or `false` to the next line of code, or fails as inconclusive. It can’t fetch another forecast or call a tool. On every call to this version, it judges the day the code selected. It could still say yes to 3.26 metres, because the source set only lower bounds and the code enforces no ceiling. If you want the code to enforce a maximum, put that rule in the source. See [Where it stops](../write/JUDGMENTS.md#where-it-stops) in Judgments.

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

In a workspace containing the examples, run `cernanto call examples/basics/formal greet name=Ada` after deploying the greeters. The first call starts a standalone copy. The CLI also prints a command to remove that copy.

```text
{"greeting":"Good day, Ada."}
```

Then `cernanto call examples/basics/formal greet name=Ada --in examples/basics/usher` ran it inside `examples/basics/usher`, a task that links it, in the usher's own copy. It answered the same `{"greeting":"Good day, Ada."}`. The listing then showed `examples/basics/formal` as a `module`, `linked`, with no CPU, memory or journal of its own, and `examples/basics/formal-standalone` beside it as a `service`, `ready`. `--in` names a task, a service or a job that links the module. A worker can link one too, but it takes no call. In the web UI, a module's send box has **In** before the function: `by itself`, or one of the tasks, services and jobs that use it. The standalone agent parks when idle and comes back with its memory ([A module and its user](../WRITING-AGENTS.md#a-module-and-its-user)).

## Start over, or stop

Use `cernanto crash <agent> -n <namespace>` to test recovery in a disposable namespace. It ends one process immediately, including any work in progress. The agent must have exactly one ready copy. A new process can replay recorded work on the same version. A job loses its live call, and an unrecorded external write can happen again. The command refuses platform agents. If it cannot confirm recovery within 45 seconds after the process ends, check `cernanto ls` and the trace before repeating the command.

`cernanto restart <agent>` requests a new version of the same code with fresh memory for a service, worker or job. Choose **Restart** in the agent menu, or **Run** for a worker. A task has no restart operation. A module's standalone service can be deleted and then started by calling the module again.

Use `cernanto cancel <call-id>` or **Cancel** on a running call. If the CLI reports that cancellation was unconfirmed, inspect the trace. The call may have finished or its copy may be unavailable. A confirmed cancellation stops waits and new durable work. JavaScript can continue between runtime operations, and an already committed child request can still reach its destination. Cancelling a linked module call cancels the call that contains it.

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

- **AGENT and TYPE** show the agent's ID and its type. The CLI distinguishes `loop` from `task` even though both use the task lifecycle. Other types are `service`, `job`, `worker`, `module` and `interface`.
- **STATUS** describes the agent's current state. Tasks, loops, services and jobs can show the following values.
  - `ready` when its ready copies reach the number it wants.
  - `degraded` while some are ready but fewer than that.
  - `starting` while none is ready and no copy has said why.
  - `failed` when none is ready and a copy says why.
  - `closing` when the desired copy count is zero and a running copy is finishing work.
  - `parked` when the desired count is zero and no copy is running.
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

The usher's trace shows its greeting made of the module's answer and the counter's number, as you can see in the [greeting notebook](../../agents/examples/notebooks/greeting.md). `cernanto ls` lists `examples/basics/formal-standalone` beside the module's own line until a delete ends it. With a coding assistant configured, ask an example for two decisions and read what each was handed and how it reasoned:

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
