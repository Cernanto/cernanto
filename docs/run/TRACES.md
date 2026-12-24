# Traces: a call reads back as the program the compile wrote

[Documentation](../README.md) · [Project README](../../README.md)

The DeepWiki agent took 10.3 seconds to answer what React's `useEffect` hook does, and its trace says where the time went: 1.3 seconds reading the wiki's table of contents, 9.1 seconds asking the wiki the question, and the code's own debug lines between the steps. Now imagine an agent made the usual way for the same job, in your team's chat: a model with a prompt and two tools, one that reads a repository's table of contents and one that asks its wiki a question. A developer asks what `useEffect` does, and the agent tells her the documentation doesn't cover it. She finds the wiki's page on hooks in a minute. You open the run in the tracing service you wired around each tool by hand. It shows her question, the contents tool's call and its page list, one line of summarized reasoning, and the answer. The question tool was never called. Did the titles alone decide it, and will they decide it again tomorrow? That choice was made inside the model, and the next run makes it again.

That record is honest. When the model is the program, what it was sent and what it sent back is all there is to read. And for open-ended work, where nobody can list the steps before the model has seen the case, a model choosing the steps is the right shape, and Cernanto has [a loop agent](../write/LOOP-AGENTS.md) for it. But I'd take the line of code that took a step over a guess at a model's reasons.

In Cernanto, a new programming language with plain-English sources, a compile has your coding assistant write an agent's procedure in TypeScript, once, and live tests prove it before it ships. The plane, Cernanto's runtime on your laptop or your servers, then traces every call by itself, with nothing in the source asking. In Cernanto's DeepWiki example, the choice the scene's model made is a line of the compiled code. Here `toc` holds the entries the code parsed from DeepWiki's table of contents, and `none` is the agent's answer that DeepWiki holds no documentation for the repository. The question goes out whenever `toc` holds one entry or more (`code/index.ts` in its package, [`deepwiki.cern`](../../agents/examples/connections/.cern/deepwiki.cern)):

```ts
if (toc.length === 0) return none;

const reply = await askWikiQuestion({ repoName, question: q });
```

We recorded a call with the scene's question, and its trace shows that step in its place, after the contents. Between these two lines of the trace we cut two things: the contents themselves, which a debug line of the code printed, and an `Auth` exchange. Both appear in the longer excerpt below.

```text
11:43:15  · mcp deepwiki/read_wiki_structure  1.3s
...
11:43:16  · mcp deepwiki/ask_wiki_question  9.1s
```

## Who writes each line

The example's source, with its title and license left out ([`deepwiki.cern.md`](../../agents/examples/connections/deepwiki.cern.md)):

```md
Uses: mcp:https://mcp.deepwiki.com/mcp

Given a public repository, as owner and name, and a question about it,
answer the question from the repository's documentation as DeepWiki
reads it, which needs no account, and name the pages the answer rests
on: the pages DeepWiki cites for it, or whose titles its answer
names. When the documentation does not answer it, say so: when DeepWiki
has no wiki for the repository, or its answer says the question is not
covered.
```

Its compiled function, with some lines left out: zod's import, its types and doc comment, two helpers, its input checks and the `none` answer (`code/index.ts` in [`deepwiki.cern`](../../agents/examples/connections/.cern/deepwiki.cern)):

```ts
import { debuglog, inspect } from 'node:util';
...
import { askWikiQuestion, readWikiStructure } from './mcp/deepwiki.js';

const debug = debuglog('agent');
...
export async function ask(owner: string, name: string, question: string): Promise<AskResult> {
  ...
  debug('ask arguments: %s', inspect({ o, n, q }, { depth: null }));
  const repoName = `${o}/${n}`;
  ...
  let toc: TocEntry[];
  try {
    const structure = await readWikiStructure({ repoName });
    debug('structure result: %s', inspect(structure, { depth: null }));
    toc = parseStructure(structure.result);
  } catch (error) {
    debug('structure failed: %s', inspect(error, { depth: null }));
    return none;
  }
  if (toc.length === 0) return none;

  const reply = await askWikiQuestion({ repoName, question: q });
  debug('answer result: %s', inspect(reply, { depth: null }));
  const answer = reply.result;
  return { answered: true, answer, pages: citedPages(o, n, answer, toc) };
}
```

The code decides the path. Each of its two returns of `none` comes after a debug line that shows what came back. When it does answer, the answer is DeepWiki's text plus the pages the code matched in it. The coding session wrote those debug lines because the compiler's doctrine tells it to. The doctrine is the guidance every session reads before it writes: "at every operation, log the full data ... the arguments before each library or api call, its result after it, and each decision the code takes" ([`session-code.md`](../../cernanto/compile/sessions/doctrine/session-code.md)). A gate checks the part a program can check. If the agent's own module reaches a dependency and declares no debug section, the gate refuses it with "the module reaches a dependency or a package and declares no debug section". Its hint ends "these lines are the evidence when a test fails" (CE234 in [`gates.cern.md`](../../cernanto/compile/gates.cern.md)). A section other than `agent` is refused too (CE232). So the gate checks that the section is declared. A line at each operation is what the session is taught, and no gate counts the lines.

The runtime writes the rest, and no line of this code asks it to. It records the call's arguments, each call the code made with what went out and what came back, each OpenAPI or MCP operation with its time, a timer it waited on, each line it printed with `console`, and its answer or its failure. Beside those it keeps running totals of calls, tokens and cost. Each process writes those records under the agent whose code it ran. The trace agent, `cernanto/trace`, reads them back whether the agent still runs or not ([`trace.cern.md`](../../cernanto/trace.cern.md)). Its view module renders a call "as the conversation it was" ([`view.cern.md`](../../cernanto/trace/view.cern.md)). The calls, the operations and the debug lines come in order, each one a step the code took, named by its agent or its operation. Calls made at the same time appear in the order they finished.

## From the compile to the trace

```text
the compile    debug(...) at each operation, as the doctrine asks; CE234 checks the section
     |
the launch     NODE_DEBUG=agent for a compile's test run and for an agent set to debug
     |
the call       recorded as it runs, each debug line under the call that wrote it
     |
the store      each record kept until the expiry it was written with
     |
the reading    cernanto trace, the web UI, and the triage of a failed test round
```

Node's `debuglog` writes only when `NODE_DEBUG` names its section, and Node reads that variable when a process starts. The launcher names the section for a copy of a compile's test run and for a copy of an agent set to debug, and for no other copy ([`launch.ts`](../../runtime/process/src/agent/launch.ts)). So at `on`, Node discards the debug lines, and changing the setting starts the agent again. A compile's test run is "always traced in debug" ([`install.cern.md`](../../cernanto/controller/install.cern.md)). When a test fails, the triage reads the round's conversation with the agent, debug lines included, as its evidence. A round that passes hands no trace on ([`live-cycle.cern.md`](../../cernanto/compile/live-cycle.cern.md)). An earlier compile of this example, under its former id, failed a test on a repository DeepWiki has no wiki for. The triage blamed the code, the code's own session fixed it, and a fresh round passed both tests ([When a test fails: the triage](../inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)). Once an agent runs, `cernanto trace <agent> -f` follows its calls live from its copy.

## Recorded: one call at debug, then one at off

On 5 December 2026 we landed the DeepWiki example's package as the tree holds it, in its own namespace, `docs-demo`, on our development plane, and deleted it afterwards. The package was current and verified, so the deploy landed it with no compile ([The package](../inside/THE-PACKAGE.md#the-same-bytes-from-the-laptop-to-the-servers)). Its traces stood at `on`, where your agents start, and we set them to debug:

```text
$ cernanto traces examples/connections/deepwiki debug -n docs-demo
namespace docs-demo
examples/connections/deepwiki: traces debug. It starts again as a new version.
```

Then we asked it the scene's question, `ask` with `owner=facebook name=react "question=What does the useEffect hook do?"`, and read the call back. Each `...` marks a cut: the rest of the call's id, the line naming its caller, most of the contents and of DeepWiki's answer, and the answer's body after its first line.

```text
$ cernanto trace examples/connections/deepwiki --debug -n docs-demo
Deepwiki · Ask  ok  10.3s  docs-demo/examples/connections/deepwiki:20226:...
...

11:43:15  ← API
            Ask
            Owner:    facebook
            Name:     react
            Question: What does the useEffect hook do?

11:43:15  debug ask arguments: { o: 'facebook', n: 'react', q: 'What does the useEffect hook do?' }

11:43:15  → Auth
            Read
11:43:15  ← Auth  5ms
            Done

11:43:15  · mcp deepwiki/read_wiki_structure  1.3s
11:43:16  debug structure result: {
              result: 'Available pages for facebook/react:\n' +
                ...
                '  - 2.2 Hooks Implementation\n' +
                ...
            }

11:43:16  → Auth
            Read
11:43:16  ← Auth  4ms
            Done

11:43:16  · mcp deepwiki/ask_wiki_question  9.1s
11:43:25  debug answer result: {
              result: '## Answer\n' +
                ...
            }

11:43:25  → API  10.3s
            Answered: true
            ...
```

Each `debug` line is one of the code's own `debug(...)` calls, at the point where it ran. The code's fourth, `structure failed`, sits on a path this call didn't take. The hooks page is in the contents, `2.2 Hooks Implementation`, and the answer named it among three pages. The code picked those pages itself: it matched the pages DeepWiki's answer links, `#2.1`, `#2.2` and `#4.1`, against the contents it had read. The rest is the runtime's. `→ API  10.3s` is the answer going back to the plane's API, and 10.3 seconds is the whole call. Each `· mcp` line is one operation and how long it took. That line is all the runtime keeps of an operation in a trace: its name, its time and a failure the call to the server raised; a tool's reply marked as an error is recorded before the code turns it into one, so its step can show no failure ([`record.ts`](../../runtime/lib/src/lanes/record.ts)). So in this trace, the contents DeepWiki sent back appear only in the debug line. What the code passed on appears in its answer. In a task like this one, the journal holds each operation's answer for a replay ([The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md#what-the-journal-holds-and-nothing-else)).

The two `Auth` exchanges come from the module the compiler writes for the MCP grant, which reads the stored sign-in before each operation. DeepWiki needs none, and each read took a few milliseconds. The auth agent's contract marks what `read` answers as a secret, `{ value: Secret<string | null> }` (`contract.d.ts` in [`auth.cern`](../../cernanto/.cern/auth.cern)). So the trace shows the read and how it ended, `Done`, and no value.

Then off:

```text
$ cernanto traces examples/connections/deepwiki off -n docs-demo
namespace docs-demo
examples/connections/deepwiki: traces off. It starts again as a new version.
```

A second call, about React's Fiber, answered as the first had: `{"answered":true,"answer":"## Answer\n\nIn React, a **Fiber** is ...`. `cernanto ls -n docs-demo` still counted both calls: `2` under CALLS IN, and `4` under CALLS OUT, the two `Auth` reads of each call. The agent's call list showed only the `useEffect` call, under this line (the table below it is cut):

```text
$ cernanto calls examples/connections/deepwiki -n docs-demo
the traces of examples/connections/deepwiki are off: what is shown was stored before, and nothing of its calls since is; turn them on with: cernanto traces -n docs-demo examples/connections/deepwiki on
...
```

## What a judgment's trace shows

The DeepWiki example asks no model of ours: its answer is DeepWiki's own. When compiled code does ask a model, the question is a judgment, and it's a call like any other, to `cernanto/llm` or a decision agent. The plane starts those agents at `on`. In the run recorded for [OpenAPI and MCP as typed functions](../write/OPENAPI-AND-MCP.md#where-each-value-comes-from), an agent asked `cernanto/llm` on which day a guest arrives. The caller's trace showed the judgment as one step, `← LLM  6.7s · $0.01 · claude-sonnet-5-5`, with the id of the judgment's own call after it, and then its answer, `2026-12-08`. Copy that id and give it to `cernanto trace` with `--details`, and you read the judgment itself. Its first lines showed what the code had handed the model (here the prompt is cut after its question):

```text
            Context:
              Message:         Hi, we are driving down on Tuesday and should reach the house by four. Anything we need to bring?
              Sent On:         2026-12-05
              Sent On Weekday: Saturday
            Prompt:  On which calendar day does the guest arrive, per the message? ...
```

The guest wrote Tuesday and no date. The code worked out that the message was sent on a Saturday and handed that over, so you can check the day the model counted from before you change the prompt. The rest of the judgment's trace shows the whole prompt sent to the model in each of the judgment's two turns, what each turn answered, and the tokens and cost the provider reported. In the caller's own trace, `--details` shows the same context beside the prompt and adds the reasoning the model wrote in its first turn. A decision among named options lists the options the code allowed among its arguments. With a decision model such as Jev, the probabilities behind each answer are debug lines of the agent that asks it. They're kept only while `cernanto/decision/model` stands at debug, and it starts at on (`code/index.ts` in [`model.cern`](../../cernanto/decision/.cern/model.cern)).

## The model decided once

Every step in the DeepWiki trace was settled before the call arrived. The package records what wrote the code, Claude Code with `claude-sonnet-5-5` at medium effort, and when its tests passed live, 2026-11-30 (`provenance` in its `cernanto.json`). That session decided once, at the compile, which operation comes first and when the question isn't asked. A second session wrote two tests from the source without seeing the code, and the tester on the plane ran them against the real server. If one had failed, a triage would have judged which side was at fault, the code or the tests, and sent that side a fix before the round ran again, as happened in the earlier compile. The package holds what passed, and a later compile changes only what moved ([Changing a deployed agent](../WRITING-AGENTS.md#changing-a-deployed-agent)). So for the same answers from DeepWiki, every call takes the same path, and its trace reads as the program the compile wrote. Where a judgment picks a branch, every call still takes one of the paths the code wrote, and the judgment's own trace shows what it was handed.

A loop chooses its path again on every turn. The comparison example's hand-written agent sends its model the system prompt, the tools and the conversation so far. It runs whatever tools the reply asks for, and stops when a reply asks for none ([`refund-loop.ts`](../../agents/examples/comparison/loop/refund-loop.ts)):

```ts
const uses = response.content.filter((block) => block.type === 'tool_use');
if (uses.length === 0) break;
```

Put that `if` beside DeepWiki's. In the loop, the model's reply decides on every turn whether another step comes. In the compiled code, `toc.length` decides, in a line written once and tested.

## Follow an investigation

With tracing on, run `cernanto trace examples/workflows/incident-investigation -f` in another terminal or open the agent's **Trace** tab. The running notebook cell shows the updates too. A `said` line is an assistant message. A `thought` line shows what the provider shared, sometimes only a notice that it withheld the text. Compare those lines with the tool calls and the records they returned.

Open a call under **Calls** or run `cernanto trace <call-id>` to read it again. When the IT desk calls the investigator, follow the child call for its lookups and return to the desk's trace for the outcome. [Try the IT desk](../write/LOOP-AGENTS.md#try-the-it-desk).

## On, debug or off

An agent's traces stand at one of three settings. You set them with `cernanto traces <agent> on|debug|off`, or under Traces in the agent's Settings tab in the web UI. `cernanto traces` on its own lists the setting of every agent in the namespace.

- `on` stores each call with its details and the lines the code printed. Your agents start here.
- `debug` adds the debug lines, which `--debug` on `cernanto trace` and on `cernanto call` prints.
- `off` stores nothing of the agent's calls.

The totals and the active calls in `cernanto ls` are counted under all three settings. A change starts the agent again as a new version: a service's memory starts over, and a worker's program runs again. Until the new version serves, the old one keeps storing as before. A deploy keeps the setting. A delete forgets it, and the agent's traces and journal go with it. A module stands at on or off. Its debug lines are stored with an agent that links it while that agent stands at debug and the module itself is on. Changing a module's setting starts the agents that link it. An interface runs no code and keeps no traces. The host job keeps none either, because its log is its record ([`install.cern.md`](../../cernanto/controller/install.cern.md)). The web UI's Trace and Calls tabs show an agent's debug lines while it stands at debug. Once you set it back, `cernanto trace <agent> --debug` still prints the ones already stored.

The platform's agents, the ones a release installs, stand at off unless you set them, so your trace ends at the call your agent made to one of them. The compiler (`cernanto/compile`), the language-model agent (`cernanto/llm`) and the decision agents (under `cernanto/decision/`) start at on. The plane reads their records back, a judgment's model and cost among them.

By default a trace is kept for a day. The trace agent's `retention-minutes` setting changes that, up to seven days, with `cernanto config cernanto/trace retention-minutes=<minutes>`. Each record is written with its expiry, taken from the setting its process read when it started ([`trace-facts.ts`](../../runtime/lib/src/kernel/trace-facts.ts)). So raising the retention doesn't keep records that are already stored any longer. A process queues its records and writes them about once a second. If more than 5,000 are waiting, it drops the oldest and counts the drops, because "agent execution comes before observability" ([`sink.ts`](../../runtime/lib/src/traces/sink.ts)). If you must keep a record, copy it out, for example as `cernanto trace <call> -o json` prints it.

## When to turn traces off, and what stays recorded

Turn traces off for an agent whose arguments or answers nobody should be able to read back from the trace store, such as personal data or a document's whole text. Turn them off too for an agent called so often that its stored calls cost more space, on your disk or your store's bill, than they're worth. Set debug while you look for a cause, and set on again afterwards.

Off affects the agent's own trace and nothing else:

- **Callers keep their side.** A caller whose traces are on stores what it sent the agent and what came back.
- **The `Secret<T>` mark works at both ends.** The coding assistant writes this mark into the contract where a source calls a value a secret. It keeps a call's arguments and answer out of the traces at both ends, whatever setting either agent has. The call itself and how it ended still show, as the `Auth` reads did.
- **Settings are secret, but debug lines print what they're handed.** Every call to the configuration carries the mark, so no trace shows what a read of a setting answered ([`config.cern.md`](../../cernanto/config.cern.md)). But a debug line prints whatever the code passes it. The one that asks a decision model prints its provider, its model, its address and its certainty as it read them, and leaves the key out.
- **The journal keeps what a replay needs at every setting.** The journal is the log each copy keeps of its calls, the one a replay reads. In a task, a service or a worker, it holds the arguments and answers of the agent's calls and the answer of each operation. It's cut below a mark, and where a snapshot is taken, the snapshot holds the process as it was at that mark. Neither hides a value the contract marks secret ([The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md#seven-kinds-of-record)). A job's body records nothing, but its copy's journal still holds each request it took and its answer.

## Where it stops

A trace shows what a model was handed and what it answered, including the reasoning it wrote. How it got from one to the other stays inside the model, and a fresh judgment can read the same message differently. A wrong answer looks as plain in a trace as a right one. DeepWiki's answer is "an AI-powered answer", in the words of the tool listing the package pins, and the code passes it on as it came. The code's path can also end where the scene's did. If the contents read fails, or the parser finds no entry in the contents, the agent answers that DeepWiki holds no documentation for the repository. A read that failed can show its error on the operation's line; a parsed list with no entry leaves nothing but the debug line to tell the two apart.

`cernanto traces` tells you what's set on the agent's entry, and a version takes that setting only when it starts. So a call that was taken by a version that stores traces and finished by a newer one with traces off shows as still running, with a beginning and no end, until its retention runs out. And a call replayed after its copy was killed shows the replayed run's own time. In the recording in [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md#recorded-a-desk-killed-eight-seconds-after-its-call-began), that was `8ms` for a call that took forty seconds. [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits) has the whole list.

## Try it

The [DeepWiki notebook](../../agents/examples/notebooks/deepwiki.md) lets you compare the time taken by two MCP operations in one call. It needs internet access and no account.

From the `agents/` folder of the [Quickstart](../../README.md#quickstart)'s clone, with no plane running, `cernanto compiled examples/connections/.cern/deepwiki.cern` prints the whole of the code. On the plane that `cernanto dev` starts, DeepWiki needs no account and no model sign-in, and its package lands with no compile. Make a namespace for it, land it there and set its traces to debug:

```sh
cernanto namespace create docs-demo
cernanto deploy examples/connections/deepwiki -n docs-demo
cernanto traces examples/connections/deepwiki debug -n docs-demo
```

The agent starts again as a new version, and a call made right away may still go to the old one, which keeps no debug lines. Wait until `cernanto ls -n docs-demo` shows it `ready`, then call it and read the call back:

```sh
cernanto call examples/connections/deepwiki ask owner=facebook name=react "question=What does the useEffect hook do?" -n docs-demo
cernanto trace examples/connections/deepwiki --debug -n docs-demo
```

Then ask about a repository DeepWiki has no wiki for, as the package's second test does, with the owner `no-such-owner-zq81xv` and the name `no-such-repository-zq81xv`. Read which line answered: `structure failed`, or a `structure result` the parser found no entry in. When you're done, `cernanto namespace delete docs-demo` removes it all.

## Where to go next

- [Traces: on, debug or off](../WRITING-AGENTS.md#traces-on-debug-or-off), the author's rules in Writing agents.
- [An agent's tabs](../UI.md#an-agents-tabs), the web UI's Trace, Calls and Settings tabs.
- [Watching the plane](../RUNTIME-AND-GUARANTEES.md#watching-the-plane), `cernanto ls` column by column.
- [Testing](../write/TESTING.md#where-the-tests-come-from-and-where-they-run), the test round a compile runs, and [Inside a compile](../inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage), the triage that reads its trace.
- [Judgments](../write/JUDGMENTS.md#how-a-judgment-runs), what the code hands a model and how the answer comes back.
- [The journal and snapshots](../inside/JOURNAL-AND-SNAPSHOTS.md#what-the-journal-holds-and-nothing-else), what stays recorded whatever the traces are set to.
- [The cli's commands](CLI.md#cernanto-trace), every option of `trace`, `calls` and `traces`.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
