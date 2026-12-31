<a id="inside-a-compile-tests-that-never-saw-the-code-run-live-before-it-ships"></a>

# How Cernanto compiles and tests an agent

[Documentation](../README.md) · [Project README](../../README.md)

When you raise the cap on a late fee from 10% to 15%, the first seven days are still free. In the example below, the coding assistant changed two lines of TypeScript. Cernanto ran the original test for day seven alongside a new test for the higher cap.

Run `cernanto deploy late-fee` the first time and after each edit to `late-fee.cern.md`. Cernanto decides whether to reuse the package, [update the existing code](#incremental-compilation) or write new code from the source. You don't have to classify the edit as major or minor.

The first version of `late-fee.cern.md` sets the cap at 10%.

```md
# Late fee

Given an invoice's amount in euros and how many days late it is paid,
answer the late fee in euros. The first 7 days late cost nothing; from
the eighth day on, each started week costs 2 percent of the amount,
and the fee is at most 10 percent of the amount.
```

At compile time, the coding assistant translated "each started week" into `Math.ceil((days - 7) / 7)`. A separate session wrote the tests without seeing that line. They ran on the plane and confirmed that a payment seven days late incurs no fee. Every run of that version computes the same fee for the same invoice.

<a id="the-steps-and-the-module-behind-each"></a>

## Which module handles each step?

The [compiler](../../cernanto/compile.cern.md) runs as a platform job and delegates work to [compiler modules](../../cernanto/compile/). The table follows the ordinary path for a compiled task. The [configured assistant](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services) supplies the code and test sessions.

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

## The first compile

Run `cernanto deploy late-fee` in a fresh workspace with your coding assistant configured. The plan reads the labels and reports `reads a task` because this source has no `Type:` line. The prepare step creates the workspace. An agent dependency would appear there as a declaration file containing its contract. This rule needs none.

The [code session](../../cernanto/compile/sessions/doctrine/session-code.md) writes the function. The compiler runs the checks. Here is the calculation from `code/index.ts` in the example package.

```ts
const startedWeeks = days > 7 ? Math.ceil((days - 7) / 7) : 0;
const percent = Math.min(startedWeeks * 2, 10);
const fee = (euros * percent) / 100;
```

The compiler then runs a series of checks, called gates, in the order set by [`gates.cern.md`](../../cernanto/compile/gates.cern.md). These checks run without a model. If one fails, the same session receives the exact report. It gets at most five attempts.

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

An interface goes through just two gates. The shape check accepts declarations and rejects anything with a body. The type check runs next. The error messages are in [`gate-words.json`](../../cernanto/compile/gates/assets/gate-words.json). An ungranted import, for example, reads `import of "{{specifier}}" is not granted`, with a hint to add the package to the `Uses:` line or remove the import. `late-fee` passed its four gates on the first attempt.

The test session receives the source and the emitted contract, including its doc comments. It has no access to the implementation. See [the tester instructions](../../cernanto/compile/sessions/doctrine/session-tester.md). The example's three cases check the grace period, the rate and the cap. The first two tests cover the boundary at the end of the first week.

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

- `assistant` identifies the tool, model and effort.
- `attempts` and `triageCount` describe code checks and repairs.
- `tools` identifies the tools that produced the package.
- `verified.at` records when the live tests passed.

[Try it](#try-it) shows how to inspect a packaged example and compile this rule yourself.

Compile time depends on the assistant, the size of the inputs and the services the tests contact. Use your compile report to distinguish time spent writing code from time spent running tests.

## Incremental compilation

Suppose the first deploy of your agent took eight minutes. A test failed, [triage](#when-a-test-fails-the-triage) traced the failure to the code, and the assistant fixed it. The [package](THE-PACKAGE.md#what-the-package-holds) contains both the corrected TypeScript and the test that caught the bug. When you edit another rule, a new assistant session can start with the fix already in place.

For example, when you edit `late-fee.cern.md` and run `cernanto deploy late-fee` again, the compiler uses the previous package to decide what work to do.

1. The compiler compares your file with `agent.cern.md` inside `.cern/late-fee.cern`. It produces a diff that shows which paragraphs changed. It compares dependencies, granted files and the `## Tests` section separately. If there is no local package, the compiler can use the deployed package. See [`prepare.cern.md`](../../cernanto/compile/prepare.cern.md) and [`change.cern.md`](../../cernanto/compile/change.cern.md).
2. When the wording changes, the compiler opens a [read-only session to plan the edit](../../cernanto/compile/judge/doctrine/judge-change.md). The planner reads both versions of the instructions, the diff and the previous TypeScript. Its plan names the files and functions that need edits and says whether the contract or tests must change.
3. If the plan calls for a code change, the compiler copies the previous TypeScript into the coding assistant's workspace. The [edit request](../../cernanto/compile/sessions/doctrine/prompt-code.md#amend-opening) includes the full current instructions, the diff and the plan. It asks the assistant to change only what the new rule requires and to preserve unrelated functions, names and behavior.
4. The compiler runs the gates on the revised code. If the tests need changes, a separate session [updates them in place](../write/TESTING.md#what-passed-is-kept) without seeing the implementation. By default, the deploy runs the whole suite against the revised agent. If a test fails, the compiler investigates and handles repairs as it did on the first deploy.

Reusing the code can save the time it took to write and debug it. Even a small edit can take time to test if the agent waits for an external service.

## Three more deploys, and what each one kept

On the second deploy, “The first 7 days late cost nothing” became “Nothing is charged for the first 7 days late”. The planning session found no change in meaning. The compiler saved the new source with a different hash and kept the contract, code, tests and verification stamp. It did not run the tests again.

On the third deploy, “at most 10 percent” became “at most 15 percent”. The code session changed the comment and the cap in `code/index.ts`. The formula for counting weeks stayed the same.

```diff
- * and the fee never exceeds 10 percent of the amount.
+ * and the fee never exceeds 15 percent of the amount.
...
-  const percent = Math.min(startedWeeks * 2, 10);
+  const percent = Math.min(startedWeeks * 2, 15);
```

The plan called for a test update and left the choice of cases to the test session. That session received the previous tests, the edited source and both versions of the contract. It saw neither the TypeScript implementation nor the changes to it. Its [instructions](../../cernanto/compile/sessions/doctrine/session-tester.md) say "Update them in place, do not rewrite them."

The test session kept the first two cases unchanged. It renamed the third case `keeps charging 2 percent per week beyond the old 10 percent limit`. That case still expected a fee of 10% at 36 days, the same under either cap. It now also covered 12% at 43 days and 14% at 56 days. A fourth case tested the new cap.

```ts
it('never exceeds 15 percent of the amount', async () => {
  const amount = 250;
  close(await lateFee(amount, 57), amount * 0.15, '57 days');
  close(await lateFee(amount, 400), amount * 0.15, '400 days');
});
```

Day 57 is the first day the new cap limits the fee. Eight started weeks would cost 16 percent without the cap. The amended suite checked the original grace period and weekly rate, the fees between the two caps and the new maximum. All four cases passed. The [contract change](CONTRACTS.md) was compatible because only its documentation changed.

The four recorded results, with times and run identifiers omitted, show which boundaries the suite covered.

```text
✔ costs nothing for the first 7 days late or when on time
✔ charges 2 percent per started week from the eighth day on
✔ keeps charging 2 percent per week beyond the old 10 percent limit
✔ never exceeds 15 percent of the amount
```

On the fourth deploy, the source and dependencies were unchanged. The CLI deployed the same verified package again without asking a model to write or test it. Look for this summary in the output.

```text
landed 1 package; nothing to compile
```

On a 250-euro invoice paid 400 days late, the fee is 25 euros under the first cap and 37.50 euros under the new one. Each version of `late-fee` gives the same answer every time because the TypeScript calculates the fee without a model. If an agent asks a model for a judgment at run time, the answer can vary within the choices the code allows. See [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits).

<a id="when-the-code-is-written-again"></a>

## When the compiler rewrites code

Even a large edit can be incremental if the existing code can support the new rules. Cernanto writes fresh TypeScript on the first compile or when it cannot read a usable previous version. It also starts over if you change the agent type from a task to a service, if the new rules require a different program or if the planner cannot work out how to adapt the code.

For a task with a verified package, the next deploy depends on what changed.

| What changed                                                                          | What the compiler does                                                                                                        |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Nothing                                                                               | It reuses the package as it is.                                                                                               |
| Only capitalization, line wrapping, extra blank lines or trailing spaces in the prose | It updates the saved source without asking a model or running the tests again.                                                |
| You reworded a rule                                                                   | If the planner finds no change in meaning, the compiler updates the saved source and keeps the verification stamp.            |
| You changed what the agent must do                                                    | The assistant edits the existing code where possible. The compiler runs the tests, including any updated cases.               |
| Only the `## Tests` section                                                           | The compiler runs the gates on the existing code, then updates and runs the tests. A failure can still lead to a code repair. |
| You added a grant on the `Uses:` line                                                 | The planner identifies where the code needs the new dependency.                                                               |
| You only removed a grant                                                              | The gates catch any use of the removed dependency.                                                                            |
| Wording in a pinned contract, API document or tool listing                            | The planner can request a code change even if the types still match.                                                          |
| Only a dependency's types or an npm version                                           | The compiler runs the gates on the existing code and asks for an edit if a gate fails.                                        |
| A change breaks a pinned contract                                                     | The same deploy recompiles the callers in the workspace that are already deployed or named in the command.                    |

In the [recorded contract change](CONTRACTS.md), the compiler updated the caller's pin and kept every line of its code. It reported `reusing the deployed tests (1 file): the contract was kept and the Tests section is unchanged`. Even when both stay the same, the test session updates the tests if the plan calls for new cases or if the mocks or their contracts change. It writes a new suite only when no previous tests are available.

If the package lacks a verification stamp, a normal deploy can run the live tests and add the stamp even when the source is unchanged.

To request fresh TypeScript yourself, run `cernanto deploy late-fee --recompile`. If you recompile unchanged source, the compiler keeps the contract. The message says `source unchanged since the deployed compile; preserving its contract`. Callers need no changes. The tests that passed before run against the new code.

<a id="when-a-test-fails-the-triage"></a>

## How the compiler investigates a failed test

The tests for `late-fee` passed on the first attempt both times. To see how triage works, consider two possible failures on a 250-euro invoice paid 400 days late. If the code still caps the fee at 25 euros, the code needs a fix. If the code returns 37.50 euros but the test expects 25, the test needs a fix.

When a test fails, a read-only session of the coding assistant investigates using the same model that compiled the agent ([`judge.cern.md`](../../cernanto/compile/judge.cern.md)). The session can read the source, code and tests on disk. It also receives the failure report, the contracts used on the failing path, the call traces and the evidence from previous rounds.

The session returns one line of JSON. It gives its reasoning in at most 250 words and a separate yes or no for each possible cause. The fault could lie in the code, the tests, both, the platform or an interface the agent implements. The session compares both the code and the tests with the source because the two were written independently. The trace shows what the agent did ([`judge-triage.md`](../../cernanto/compile/judge/doctrine/judge-triage.md)).

For example, the [DeepWiki agent](../../agents/examples/connections/deepwiki.cern.md) must handle a repository for which DeepWiki has no documentation. A past test exposed an attempt to split a missing value. Triage identified an implementation error and sent it to the code session. A new round ran both tests against the repaired agent before it shipped. See [the example sequence](../HOW-IT-WORKS.md#testing-and-when-it-is-wrong).

The compiler sends an error in the implementation to the code session and an error in a test to the test session. If both need repair, the code session goes first. After the repairs, the compiler runs the suite again. See [`repairs.cern.md`](../../cernanto/compile/repairs.cern.md).

The log shows a code repair as `fix code`. For a test repair, look under `write tests` for `attempt 1, fixing the tests` ([`test-phase.cern.md`](../../cernanto/compile/test-phase.cern.md)). The instructions in [`prompt-fix.md`](../../cernanto/compile/sessions/doctrine/prompt-fix.md) forbid relaxing a requirement to fit one account or one answer. A test repair "keeps every case the Tests section names and makes none conditional".

If triage identifies a platform problem, the compiler runs the tests again without edits. A second such verdict stops the compile. If an interface leaves the requirement unclear, the compiler stops and reports "Fix the interface's source and recompile the family."

By default, the compiler allows three repairs after the first run. If the fourth run fails, it reports `the tester still fails after <cycles> cycles:`.

The compiler handles two problems before triage. If a test needs a missing setting, the compiler waits and prints the `cernanto config` command that sets it. If a provider never accepted a login, the compiler forgets it after the first failed round and asks the operator to sign in again. It retries without editing the code or tests. If the provider still refuses the login, triage receives the message `the account <agent> <name> was given twice and its provider never accepted it`.

<a id="where-the-proof-stops"></a>

## What passing tests can miss

If a person must supply a setting or account for a test and it's missing, invalid or rejected, the compiler's instructions say to report a platform problem and leave the code alone. The repair instructions also forbid weakening a test. A model interprets those instructions, and no program enforces them. If the trace omits the cause, such as a missing permission at the provider, the model might change correct code or weaken a valid test to make it pass. Read the tests alongside the source before relying on the verification stamp.

The tests also prove only the cases they run. If a sentence can be read two ways and both sessions take the same wrong reading, the tests pass. That shows in the trace of a real call. The cure is a sharper sentence, with the case pinned under `## Tests` ([When the source itself was ambiguous](../HOW-IT-WORKS.md#when-the-source-itself-was-ambiguous-and-tests-that-must-not-act)).

## Try it

The CLI can inspect a package without a running plane. Run these commands from `agents/` in your checkout.

```sh
tar -xOf examples/workflows/.cern/helpdesk.cern cernanto.json
cernanto tests examples/workflows/.cern/helpdesk.cern
```

The first command prints the helpdesk's manifest, `provenance` and all. The second prints the tests the second session wrote. Read them against `examples/workflows/helpdesk.cern.md`, the way the 7-day line reads against late-fee's two sentences.

To repeat our experiment, start `cernanto dev` with a coding assistant configured ([Coding assistants, model access and local services](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services)). In an empty folder outside the clone, save the source above as `late-fee.cern.md`, then run:

```sh
cernanto deploy late-fee
cernanto compiled late-fee
cernanto tests late-fee
```

The deploy ends on a card whose last line, `call it:`, is the call with a placeholder for each argument (ours read `amount=0 daysLate=0`). Run it with 1000 as the amount and 7 as the days late, and the answer is 0.

Reword the grace period as in the [recorded example](#three-more-deploys-and-what-each-one-kept) and deploy again. Then change the cap to 15 percent in `late-fee.cern.md`. Before you deploy that edit, run `cernanto source .cern/late-fee.cern`. The package still says 10 percent. These are the two versions the compiler compares.

Run the three commands above again. In the deploy log, `attempt 1, amending` means the assistant started with the existing code. Compare the TypeScript and tests with the first output. Look for the new cap and the original test for day seven. Your assistant can choose different names and lines.

Run `cernanto deploy late-fee` once more without editing the file. Look for `nothing to compile` in the output.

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
