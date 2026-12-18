# Inside a compile: tests that never saw the code, run live before it ships

[Documentation](../README.md) · [Project README](../../README.md)

Our first compile of a late-fee rule took 26 seconds. In that time two English sentences became code, a second session that never saw the code wrote three tests from the sentences, and all three passed live on the plane, `costs nothing for the first 7 days late or when on time` among them. That second session is the point. Suppose you write the billing for a company that rents stage lighting to theaters, whose invoices give a late payer a week's grace, then charge 2 percent of the amount for each started week, up to 10 percent. You ask your coding assistant for the function and its tests, and a minute later both are written and green. They also share a misreading: the code charges from the seventh day, and the test from the same session checks that the seventh day costs 2 percent. You try a few invoices by hand, 3 days late and 40, and the fees are right. Then an invoice is paid on the seventh day, by a theater with your terms in writing, and the bill carries a fee those terms say it doesn't owe. Your suite had run that very case and called the fee correct.

Tests written by the code's author are good at keeping working code from breaking later. What they can't catch is a misreading they share with the code, and a trial by hand covers only the cases you thought of. I don't count a test as evidence when it comes from the session that wrote the code it grades.

The compiler of Cernanto, a new programming language whose sources are plain English, keeps the code and its tests in separate sessions. One session of your coding assistant writes the code, which has to pass the compiler's gates. A second session writes the tests from the source and the contract without ever seeing the code. The tests then run on the plane, where your agents run, against a temporary deployment of the agent, before it ships. A failure goes back to the side at fault for another round, with three repairs at most by default. For this guide we wrote that billing rule as an agent, `late-fee`, and deployed it in a namespace of its own on the dev plane. We changed it twice, deployed it once more as it stood, and deleted it after. Every log below is recorded. Here's the source, without its license lines:

```md
# Late fee

Given an invoice's amount in euros and how many days late it is paid,
answer the late fee in euros. The first 7 days late cost nothing; from
the eighth day on, each started week costs 2 percent of the amount,
and the fee is at most 10 percent of the amount.
```

The compiler uses a model too, the coding assistant, and it decides once, at the compile. It turned "each started week" into `Math.ceil((days - 7) / 7)`. Tests that never saw that line checked it on the plane, the seventh day at zero among them. From then on, every run of that version computes the same fee for the same invoice.

## The steps, and the module behind each

The compiler is a platform agent, `cernanto/compile`, compiled from English sources like any agent. It's a front over modules in [`cernanto/compile/`](../../cernanto/compile/), each a source you can open, and its coding assistant is the plane's binding of [`cernanto/assistant`](../../cernanto/assistant.cern.md), Claude Code, Codex, Antigravity or Grok Build. Every line of a deploy's log names its step, and each step is the work of the modules beside it:

```text
step         what happens                                           modules
plan         the order: what an agent pins compiles first           plan
prepare      the previous package compared; the session's folder    prepare, change, workspace
write code   a session of the coding assistant writes the code      code-phase, sessions
check code   the gates, over the code                               gates
write tests  a second session writes the tests, or repairs them     test-phase, sessions
check tests  the same gates, over the tests                         gates
deploy       a fresh pair on the plane: the agent and a tester      live-cycle
verify       the tester runs the tests against the agent            live-cycle, verify
triage       after a failure, a judgment: which side is at fault    repairs, judge
fix code     the code's own session repairs it                      repairs, code-phase
store        the package, written and kept                          package
done         the agent's last line, then the compile's              target, the front
cascade      a contract broke: the agents that pin it compile next  the front
```

## The first compile: 26 seconds

Here's the first deploy's log in order. We cut the tester's calls in and out, the source's license lines and a few lines that only open or close a step:

```text
late-fee: no package in the tree; compiling it
10:26:31  compile   plan         ok 1 agent: late-fee
10:26:31  late-fee  plan         reads a task
10:26:32  late-fee  prepare      ok workspace ready  0s
10:26:32  late-fee  write code   attempt 1
10:26:42  late-fee  write code   ok attempt 1  10s
10:26:42  late-fee  check code   ok entry, tsc, determinism, type-verify  0s
10:26:42  late-fee  write tests  attempt 1
10:26:51  late-fee  write tests  ok attempt 1  9s
10:26:51  late-fee  check tests  ok entry, tsc, determinism, type-verify  0s
10:26:51  late-fee  deploy       ok round 1  0s
10:26:54  late-fee  verify       late-fee-tester-compile-5b90461032ad1ce1-r1 late-fee-under-test-compile-5b90461032ad1ce1-r1
10:26:54  late-fee  verify       tester  ✔ costs nothing for the first 7 days late or when on time  28ms
10:26:54  late-fee  verify       tester  ✔ charges 2 percent per started week from the eighth day on  8ms
10:26:54  late-fee  verify       tester  ✔ never exceeds 10 percent of the amount  4ms
10:26:54  late-fee  verify       ok 3 tests passed  0s
10:26:54  late-fee  store        ok stored
10:26:54  late-fee  done         verified live  23s
done   1 agent verified live   26s
```

The plan reads the source's labels back. This one is a task, since it names no other kind. Then `prepare` laid out the folder the code session works in. Each agent the source uses would be a declaration file there, holding that agent's contract alone; `late-fee` uses none. The session's shell takes read-only commands such as `ls` and `grep`. Its doctrine, the compiler's instructions to the session, says: "You cannot run the compiler or the tests here" ([`session-code.md`](../../cernanto/compile/sessions/doctrine/session-code.md)). It wrote the function in 10 seconds. Here's the heart of it, from `code/index.ts` in the package, where it sits between two `debug` lines:

```ts
const startedWeeks = days > 7 ? Math.ceil((days - 7) / 7) : 0;
const percent = Math.min(startedWeeks * 2, 10);
const fee = (euros * percent) / 100;
```

Then come the gates, programs with no model in them, in the order [`gates.cern.md`](../../cernanto/compile/gates.cern.md) fixes. A refusal goes back to the same session with the exact report, and the session gets five attempts at most:

- `entry`: the session writes plain exported functions, and the compile writes the entry that wires them, which the session never sees. A workspace whose `src/index.ts` exports no function stops here, and no gate after this one runs.
- `tsc`: the task gate runs first. It refuses a module variable that would hold memory in a task, since a task keeps nothing between calls. Then TypeScript checks the code under strict settings and emits the contract.
- `determinism`: a scan of the syntax tree that runs whatever the type-check found, "so a session hears every refusal at once". It refuses:
  - an import the source doesn't grant, beyond `zod` and a few of Node's own modules any agent may use (late-fee's code imports `zod` with no grant)
  - any property of `process`, except `pid` and `kill` in a job
  - `require`
  - a call to a dependency outside every function
  - a granted API's url written into a string, which reaches the API without going through its module
  - an exported function declaration in `src/index.ts` with no doc comment
- `type-verify`: only once the type-check passed, the compiled code is loaded in a throwaway process, and it must define the kind the source states.

Four more gates follow where they apply, each only when every gate before it passed:

- `implements` holds the contract to every interface the agent implements.
- `surface` refuses a function that's still exported after it left a document or an interface the agent implements.
- `mocks` holds each mock the tests carry to the contract of the agent it stands for.
- `contract` holds the emitted contract to one the compile was told to keep.

An interface runs two gates alone: the shape gate, which takes declarations and nothing with a body, and the type-check. The words of the scan's refusals are in the gates' catalog, [`gate-words.json`](../../cernanto/compile/gates/assets/gate-words.json). An ungranted import, for example, reads `import of "{{specifier}}" is not granted`, with a hint to add the package to the `Uses:` line or remove the import. `late-fee` passed its four gates on the first attempt.

The test session starts from what any caller of `late-fee` would have: the source, and the contract the compile just emitted, with its doc comments. That's why a missing doc comment is a refusal. As the code session's doctrine puts it, the contract "carries these docs to every consumer and to the tests written from it, which see nothing else of your code". The tester's own doctrine says "you do not have the agent's code and must not reconstruct it" ([`session-tester.md`](../../cernanto/compile/sessions/doctrine/session-tester.md)). The session has three attempts to get its tests through the same gates, and it needed one. In 9 seconds it wrote three cases, now `tests/late-fee.test.ts` in the package. The first two pin the end of the grace from both sides (the rest of the second case is cut):

```ts
it('costs nothing for the first 7 days late or when on time', async () => {
  close(await lateFee(1000, 7), 0, '7 days');
  close(await lateFee(1000, 1), 0, '1 day');
  close(await lateFee(1000, 0), 0, '0 days');
  close(await lateFee(1000, -3), 0, '-3 days');
});

it('charges 2 percent per started week from the eighth day on', async () => {
  const amount = 1000;
  close(await lateFee(amount, 8), amount * 0.02, '8 days');
  ...
});
```

Code that charged from the seventh day would have failed on the first line. Code that read "started" as "completed" would have failed on the eighth day's line. The third case holds the cap at 36 days and at 400.

Then comes the live round ([`live-cycle.cern.md`](../../cernanto/compile/live-cycle.cern.md)). Every round deploys a fresh pair under the compile's id: the agent in its test form and a temporary tester. Here they're the two names on the first `verify` line. The tester runs the tests against the agent on the plane, with every dependency real unless the Tests section names a mock. The pair is fresh even when nothing changed since the round before, so every round starts with fresh memory. It leaves once the agent ships, or once a failed round's evidence is read. Not every agent gets this round: "Workers, interfaces and given-code compiles have no live cycle" ([`target.cern.md`](../../cernanto/compile/target.cern.md)). A worker's run is its own proof, and the agents that implement an interface carry its tests.

The package was written beside the source as `.cern/late-fee.cern`. It holds five files: the manifest `cernanto.json`, the source as `agent.cern.md`, the contract, the code and the tests. Under `provenance`, the manifest records who made the decisions and how:

- `claude-sonnet-5-5` at `medium`, through Claude Code
- `attempts` 1 and `triageCount` 0
- the tools' versions
- a `verified` stamp with the moment the tests passed

We deleted the agent after the recording, so its package is in no folder of the repository. [Try it](#try-it) opens a package that is.

Of the agent's 23 seconds, the two sessions took 19 and the live round 3. That's the time of a small agent that reaches nothing. In [OpenAPI and MCP as typed functions](../write/OPENAPI-AND-MCP.md), an agent with a judgment and an OpenAPI call was verified live in 1 minute 6 seconds. In [Contracts](CONTRACTS.md), a first deploy of two agents took 53 seconds.

## Three more deploys, and what each one kept

A later compile starts from the previous package, the one beside the source when the tree holds it. The prepare module reads it and hands its texts and lists to the change module ([`prepare.cern.md`](../../cernanto/compile/prepare.cern.md), [`change.cern.md`](../../cernanto/compile/change.cern.md)). The change module reads no package. It compares what it's handed with what this compile holds: the source, the grants, the contracts the agent pins, its API documents and tool listings, its npm versions and its granted files. Prose is compared folded, so a reflowed paragraph, an added blank line, a trailing space or a capital letter is no change. A verified package with only such changes is refreshed with its new source, and no judgment is asked.

First we reworded one clause: "The first 7 days late cost nothing" became "Nothing is charged for the first 7 days late". The words had moved, so one judgment ran: a read-only session of the coding assistant. It read the source's diff beside the previous code and answered that the meaning hadn't moved. No session wrote code or tests, and nothing was gated or run live:

```text
late-fee: its source moved since the package was compiled; compiling it
10:27:05  late-fee  prepare      late-fee: the package in the tree (0941ab0bd5)
10:27:10  late-fee  done         no change in meaning: The change only rewords the first sentence: 'The first 7 days late cost nothing' becomes 'Nothing is charged for the first 7 days late'; refreshing the package's source  5s
```

The package came back with the new source, its hash moved from `0114fd0f…` to `789d3015…`. The first compile's contract (`a585d38d…`), code, tests and `verified` stamp came back unchanged.

Then we moved one number: "at most 10 percent" became "at most 15 percent". Done the usual way, that's one more request to the assistant, which edits the function and the tests that grade it in the same turn. Or it's a quick edit that nobody tests. An untested change that reaches production is where the one bad answer in a thousand comes from.

Here, the judgment that read the change answered with a plan: what the change forces in the code and where, whether the contract moves, and whether the tests must change. A session amended the previous code along that plan in 11 seconds, with the previous compile linked read-only beside its folder. The diff of `code/index.ts` is two lines, the doc comment and the cap:

```diff
- * and the fee never exceeds 10 percent of the amount.
+ * and the fee never exceeds 15 percent of the amount.
...
-  const percent = Math.min(startedWeeks * 2, 10);
+  const percent = Math.min(startedWeeks * 2, 15);
```

The test session got its deployed tests back, with the source as it now reads and the contract before and after; the plan decided only that the tests must change. It never saw the code, or the code's diff. Its doctrine says of tests that already exist: "Update them in place, do not rewrite them." So it kept the first two cases as they were. It renamed the cap's case `keeps charging 2 percent per week beyond the old 10 percent limit`. That case kept its 36 days at 10 percent, which is the same fee under either cap, and gained 43 days at 12 percent and 56 days at 14. Then the session added a case at the new cap:

```ts
it('never exceeds 15 percent of the amount', async () => {
  const amount = 250;
  close(await lateFee(amount, 57), amount * 0.15, '57 days');
  close(await lateFee(amount, 400), amount * 0.15, '400 days');
});
```

Day 57 is the first day the new cap holds back: eight started weeks, or 16 percent without the cap. The first two cases ran again as first written, so the seventh and eighth days were checked again on a change to the cap. All four cases passed live. Here's the log, with the checks of the tests and the round's deploy cut:

```text
10:27:22  late-fee  prepare      late-fee: the package in the tree (483b6d5f97)
10:27:32  late-fee  write code   attempt 1, amending
10:27:44  late-fee  write code   ok attempt 1  11s
10:27:44  late-fee  check code   ok entry, tsc, determinism, type-verify  0s
10:27:44  late-fee  write tests  updating the deployed tests: the contract changed, the plan asks for new tests
10:28:02  late-fee  write tests  ok attempt 1  18s
10:28:05  late-fee  verify       tester  ✔ costs nothing for the first 7 days late or when on time  29ms
10:28:05  late-fee  verify       tester  ✔ charges 2 percent per started week from the eighth day on  7ms
10:28:05  late-fee  verify       tester  ✔ keeps charging 2 percent per week beyond the old 10 percent limit  5ms
10:28:05  late-fee  verify       tester  ✔ never exceeds 15 percent of the amount  3ms
10:28:05  late-fee  done         verified live  43s
```

The judgment ran in the ten seconds after the compile read the package and before the session opened. Of the rest, 11 seconds went to the code and 18 to the tests. The contract moved with its doc comment, from `a585d38d…` to `2277fc0a…`. That's a compatible change by the rule [Contracts](CONTRACTS.md) uses to decide what reaches the agents that use a contract.

Last, we deployed with nothing changed. The deploy found the package current for its source and landed it as it stood, under the digest the third deploy had written:

```text
landed late-fee 0.0.0 (sha256:5f0d2777a976...)
landed 1 package; nothing to compile
```

So every run computes the arithmetic the coding assistant chose at the first compile, and the code moved by two lines, only where the source did. Every run of a version computes the same fee for the same invoice. A 250-euro invoice paid 400 days late costs 25 euros under the first cap and 37.50 under the new one, however often it's asked. An agent that asks its model for the fee on every run asks it to decide again each time, and the model may decide otherwise. `late-fee` asks no model when it runs. Where an agent's code does ask for a judgment, the answer is still a model's, typed and kept to the branches the code allows ([Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits)).

## When the code is written again

Those deploys took three of the roads a later compile can take. Here are all of them, with the ones you watched in a line each:

- **Nothing moved:** the package lands as it stands, as the fourth deploy did.
- **The words moved and the meaning didn't:** one judgment, then a refresh, as the second deploy did.
- **The prose moved, or a grant was added:** one judgment plans the change, a session amends the previous code along it, and the tests are updated where the plan says, as the third deploy did. A grant removed with nothing else needs no judgment. The code goes back through the gates, which find any use of what's no longer granted.
- **What the agent uses moved:** if the words of a contract it pins, an API document or a tool listing moved, they go to the same judgment as prose. That judgment can ask for a code change where no call site broke. A move of shape alone, or of an npm version, is checked by programs. The previous code goes back through the gates, and a session opens only where a gate refuses it.
- **A contract the agent pins broke:** the deploy that broke the contract compiles the agents of the same workspace that pin it, in the same run. A session amends each one's code, which may come back the same, line for line. In the recorded cascade in [Contracts](CONTRACTS.md), the consumer's code came back the same, with its pin moved and its tests reused.
- **Written from the source:** this happens on a first compile and on a recompile you ask for. It also happens when the agent's type changed, when the previous package can't be read, and when the judgment finds that the previous code can't take the change, or can't plan the change at all. A recompile of a source that didn't change keeps the agent's contract, `source unchanged since the deployed compile; preserving its contract`, so the agents that use it need nothing, and the tests that passed before run against the new code.

The tests follow their own rule. They're reused as they stand when the contract and the Tests section didn't move, as in that cascade: `reusing the deployed tests (1 file): the contract was kept and the Tests section is unchanged`. They're updated in place when either one moved or the plan asks for new tests, and written whole only when there are none. Short of a recompile, a package comes back byte for byte unless one of these moved: its source, a contract it pins, a document or file it's granted, its npm grants, or its Tests section. The only other change is the package getting its first verified stamp.

## When a test fails: the triage

`late-fee`'s tests passed on the first round both times they ran. When a test fails, a judgment reads the failure: a read-only session of the coding assistant, on the compile's model, under the compiler's doctrine ([`judge.cern.md`](../../cernanto/compile/judge.cern.md)). It writes nothing. It's handed the source, the code and the tests on its disk, along with the failure, the contracts the failing path called, the traces of the calls and the earlier rounds' evidence. It answers in one line of JSON: its reasoning in at most 250 words, then a yes or a no for each side that could be at fault. The sides are the code, the tests (as well, or alone), the platform, and an implemented interface when there is one. Its doctrine has it judge both sides against the source, since each side was written from the source without the other. The trace is its record of what the agent did ([`judge-triage.md`](../../cernanto/compile/judge/doctrine/judge-triage.md)).

Our recorded triage comes from an earlier compile of the [DeepWiki example](../../agents/examples/connections/deepwiki.cern.md), under its former id ([Testing, and when it is wrong](../HOW-IT-WORKS.md#testing-and-when-it-is-wrong)). Its source asks it to say so when DeepWiki has no wiki for a repository. A test asked the real server about such a repository, and the code had assumed there would be text to split:

```text
05:40:05  connectors/deepwiki  verify       FAIL says the documentation does not answer when DeepWiki holds none for the repository: Cannot read properties of undefined (reading 'split')  16s
05:40:05  connectors/deepwiki  triage       who is at fault
05:40:27  connectors/deepwiki  triage       ok the code  22s
05:40:27  connectors/deepwiki  fix code     the live tests fail
05:40:37  connectors/deepwiki  fix code     fixed the live tests fail  10s
05:40:38  connectors/deepwiki  check code   ok entry, tsc, determinism, type-verify  1s
05:40:58  connectors/deepwiki  verify       ok 2 tests passed  16s
```

The triage blamed the code in 22 seconds, and the code's own session fixed it in 10. The gates passed in 1 second, and a fresh pair passed both tests in 16. The crash happened on the temporary pair during the compile, before any caller met it.

A code fix shows in the log as `fix code`. A test fix shows under `write tests`, as `attempt 1, fixing the tests` ([`test-phase.cern.md`](../../cernanto/compile/test-phase.cern.md)). Under the fix doctrine, a code fix loosens nothing the source states to fit one account or one answer. A test fix "keeps every case the Tests section names and makes none conditional" ([`prompt-fix.md`](../../cernanto/compile/sessions/doctrine/prompt-fix.md)). After the verdict, the next step depends on whom the triage blamed ([`repairs.cern.md`](../../cernanto/compile/repairs.cern.md)):

- **Both sides:** the code is repaired first, then the tests, before one more run.
- **The platform:** a first verdict runs the tests again with no edit, and a second fails the agent.
- **An implemented interface:** the compile stops, since no fix on either side can settle what the interface's own words left open. Its message says: "Fix the interface's source and recompile the family."

The default cap is three repairs, so four runs. After that, the agent fails with `the tester still fails after <cycles> cycles:`.

Programs settle two causes before any triage. A setting nobody set never reaches one: a test that reads such a setting ends the round waiting, with the `cernanto config` line that sets it. A login the operator gave but its provider never accepted is handled the same way. The first failing round forgets the login, asks for it once more, and runs again with no triage and no edit. If the login is given twice and still refused, it reaches the triage with the words `the account <agent> <name> was given twice and its provider never accepted it`.

## Where the proof stops

The triage's doctrine sends a setting or an account the Tests section says a person provides to the platform when it's missing, refused or of the wrong kind, and no edit is made. The fix doctrine tells a repair to loosen nothing. But those are words a model reads, and no program holds a fix to them. A cause outside the code that the trace doesn't show, such as a setting of the wrong kind or a permission missing at the provider, can still fail a true test. When that happens, the triage can bend the code or the test to fit. So read a package's tests against its source before you trust its stamp.

The tests also prove only the cases they run. If a sentence can be read two ways and both sessions take the same wrong reading, the tests pass. That shows in the trace of a real call. The cure is a sharper sentence, with the case pinned under `## Tests` ([When the source itself was ambiguous](../HOW-IT-WORKS.md#when-the-source-itself-was-ambiguous-and-tests-that-must-not-act)).

## Try it

From a clone, with the cli installed and nothing running, you can read what a compile left in a package. From `agents/`:

```sh
cernanto contract examples/workflows/.cern/helpdesk.cern -o json
cernanto tests examples/workflows/.cern/helpdesk.cern
```

The first command prints the helpdesk's manifest, `provenance` and all. The second prints the tests the second session wrote. Read them against `examples/workflows/helpdesk.cern.md`, the way the 7-day line reads against late-fee's two sentences.

To repeat our experiment, start `cernanto dev` with Claude Code, Codex, Antigravity or Grok Build signed in ([Coding assistants, model access and local services](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services)). In an empty folder outside the clone, save the source above as `late-fee.cern.md`, then run:

```sh
cernanto deploy late-fee
cernanto compiled late-fee
cernanto tests late-fee
```

The deploy ends on a card whose last line, `call it:`, is the call with a placeholder for each argument (ours read `amount=0 daysLate=0`). Run it with 1000 as the amount and 7 as the days late, and the answer is 0. Then make our two edits, deploying after each, and deploy once more with nothing changed. Your coding assistant writes its own code and tests, so your names and lines will differ. Watch which deploys open a session and which don't.

You can use the same habit without Cernanto. When a coding assistant writes a rule like this one, ask a fresh session for the tests. Give it the written rule and the function's signature, and keep the code out of its sight.

## Where to go next

- [Contracts](CONTRACTS.md), for how a contract that moved reaches the agents that use it, with the recorded cascade.
- [Tests](../WRITING-AGENTS.md#tests) and [Mocks](../WRITING-AGENTS.md#mocks-when-a-dependency-must-not-act-or-must-answer-on-cue) in Writing agents, for what a source says to its tests, the tester account and the mocks.
- [Changing a deployed agent](../WRITING-AGENTS.md#changing-a-deployed-agent), the author's short version of the roads above.
- [OpenAPI and MCP as typed functions](../write/OPENAPI-AND-MCP.md), for a granted API held to the same gates, with a recorded refusal by the type-check.
- [The compiler's source](../../cernanto/compile.cern.md) and its modules in [`cernanto/compile/`](../../cernanto/compile/).
- `cernanto deploy --help` and `cernanto compile --help`, for every option of the two commands.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
