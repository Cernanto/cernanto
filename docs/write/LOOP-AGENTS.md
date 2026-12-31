# When to use a loop agent

[Documentation](../README.md) · [Choosing an agent type](AGENT-TYPES.md)

**For your first loop, choose an internal investigation.** An engineer gets a ticket about uploads failing at two offices. The same file works from home. The usual checks passed. What should the engineer look at next?

**Use a compiled agent by default.** Cernanto turns the procedure you describe into tested code. A loop agent lets a model choose tools at runtime. Give it a question, a few read-only tools and a person who can check the findings. The extra calls are most useful when each answer changes what you need to ask next.

[Run the IT investigation notebook](../../agents/examples/notebooks/loop-finds-out.md) · [See the terminal commands](#try-the-it-desk)

## Two tickets at the same IT desk

### “I need access to the reports folder”

Use a **compiled task**. Identify the requester, look up the folder owner, ask for approval, apply the access policy and record the outcome. The folder and approver change with each request. The procedure stays the same.

A model can help classify a loosely worded ticket. Give it the permitted categories and handle an uncertain answer by asking for clarification or routing to a person. Code decides whether the request is authorized.

### “Since Tuesday, people in two offices can open tickets but can't attach screenshots”

Use a **read-only loop** for the unfamiliar part of this incident. Imagine the standard checks have passed. The application is up, accounts are active and the team cannot reproduce the problem at headquarters.

An engineer might start with a permissions problem. Follow how the evidence changes the investigation.

| What the investigation uncovers                                                            | What to check next                                                             |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| The same employee can attach a screenshot from home.                                       | Compare failed and successful requests from the same account.                  |
| Small files work in both offices. Larger files fail before the application logs a request. | Find which service handled the upload before it reached the application.       |
| The two affected offices share a gateway. Headquarters uses another.                       | Compare the gateways' upload limits and recent changes.                        |
| The shared gateway’s limit changed on Tuesday.                                             | Check whether the rejected file sizes and the first failure match that change. |

Another ticket with the same opening complaint might lead to a particular browser version or a storage quota. The reason to use a loop is the range of plausible explanations and the need to choose useful checks as evidence arrives.

**Where the loop stops.** Ask for a proposed cause, the records supporting it, any contradictory evidence and a check the engineer can run. If it can't establish a cause, it should say what is missing. The engineer reviews the report. A compiled change procedure handles approval, rollout and verification.

In [Microsoft's incident study, section 7.4](https://arxiv.org/html/2403.04123v1), an agent adapted a diagnostic query after it failed. In another case an engineer had to intervene. A [study of production agents](https://arxiv.org/html/2512.04123v4) describes a read-only incident agent that prepared reports for engineers. Sixteen of the twenty case studies used structured workflows. These figures describe production choices. Measure the outcomes on your own cases.

## How to design the desk

Keep the customer or employee conversation in a compiled agent. Define which subjects the desk handles, what it can ask, when it must escalate and what it may disclose. A free-form message or a long conversation can still follow a well-defined procedure.

1. **Route the request in code.** A model can select a topic from a fixed list. Include an unknown case. Access requests, password resets and routine status questions each have their own flow.
2. **Run the standard checks first.** If a known rule resolves the issue, finish there. If it doesn't, open an internal investigation with the ticket ID and the remaining question.
3. **Give the loop a narrow job.** Expose only authorized diagnostic reads. Limit the records each tool can return to that ticket's scope. Keep credentials, customer replies and changes to production outside the investigation.
4. **Return evidence to the caller.** Require record references, uncertainty and a proposed next check. Have a person review unfamiliar cases. Use code to enforce the conditions for any action.

The [IT desk notebook](../../agents/examples/notebooks/loop-finds-out.md) uses fictional records. The compiled desk checks the upload size. When that doesn't explain the failure, it sends an engineer a report from the investigator. The investigator's tools can't change settings or send replies. In a real system, enforce the engineer's access to each ticket in the evidence service.

**When the investigation becomes routine, compile it.** If the gateway limit keeps causing failures, compare the limit and the file size in code on every new upload ticket. Add a test for a file just over the limit. Let the loop handle the cases the new check still cannot explain.

## Other good first uses

| Internal assignment                               | Why a loop helps                                                                                                                                                            | What stays in code                                                                |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Research whether a supplier still supports a part | A parts list gives a model number. A notice names a new owner. Its bulletin narrows support to a range of serial numbers. Ask for dated sources and unresolved gaps.        | Checking inventory against a known end-of-support table and authorizing purchases |
| Investigate why yesterday's import now fails      | A failed test suggests a smaller input. The failure occurs only with quoted fields. A dependency change suggests another test. Ask for a reproducible example in a sandbox. | Running the regression suite, approving changes and releasing software            |

[Research on multi-step questions at ACL](https://aclanthology.org/2023.acl-long.557/) found that using intermediate findings to retrieve more evidence improved answers over a single retrieval pass. [The SWE-agent study](https://arxiv.org/abs/2405.15793) describes how software investigations often begin by reproducing a problem or locating its source.

## How to tell whether a loop is worth it

**Can you write the procedure?** If you can list the cases and the check for each, compile them. Hundreds of branches, variable input sizes and long waits are all ordinary work for code.

**What can you check?** A good investigation ends with something another person or program can verify, such as a signed receipt, a diagnostic result or a reproducible failure. Set a time limit and decide who receives inconclusive cases.

**What can a wrong turn cost?** Start where the agent can investigate without making a payment, changing access or sending a message. Internal tools can expose sensitive data too. Limit the tools and the data they return.

## Choose how much work to give the model

Use the first approach that handles your cases.

| What the work requires                                    | What to write                                                     | Example                                                                                     |
| --------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Rules, arithmetic and known branches                      | A compiled agent with no runtime model calls                      | [Check a €6,000 invoice](../../agents/examples/notebooks/invoice-intake.md)                 |
| A known procedure with a few questions that need judgment | A compiled agent that asks a model at those steps                 | [Compare two descriptions on an invoice](../../agents/examples/notebooks/invoice-review.md) |
| An investigation inside a procedure                       | A compiled desk that calls a read-only loop for findings          | [Triage IT tickets](../../agents/examples/notebooks/loop-finds-out.md)                      |
| An investigation whose findings are the deliverable       | A loop with a narrow set of tools and a way to check its findings | [Diagnose an unfamiliar upload failure](#try-the-it-desk)                                   |

A review at your company may sort AI by its autonomy, as [Deloitte's 2026 State of AI report](https://www.deloitte.com/content/dam/assets-shared/docs/about/2026/the-state-of-ai-in-the-enterprise.pdf) does: it informs a decision, it recommends an action, it executes within defined limits, or it acts more autonomously. The rows above map onto those levels. A read-only loop informs and recommends: the investigator reports findings and the engineer decides. A compiled agent executes within the limits its source states. A loop that holds a tool that writes or pays acts as far as that tool allows, which is why a first loop is read-only.

For a known question, use `cernanto/decision` to choose among alternatives, `cernanto/llm` to extract or write text, or `cernanto/search` to research a question on the web. Code can handle a failed judgment, check an amount, or ask a person. [Choosing a judgment](JUDGMENTS.md)

## Compare model costs

In the invoice notebook the task checks quantities and prices in code. Of 50 descriptions, 49 match exactly. The task sends just the differing pair to `cernanto/decision`. It gives `cernanto/llm` the invoice number, flagged lines and price difference for a buyer's note.

Both forms caught the same €150 discrepancy. In this 50-line case, the loop's model calls cost about five times as much as the task's. On an exact match the task made **zero** model calls. The loop still had to choose its steps.

The [invoice notebook](../../agents/examples/notebooks/invoice-review.md) and [recorded inputs and results](../../agents/examples/comparison/results/invoice.json) give the model, token counts and provider prices for those runs. The figures include cache effects and exclude compilation and hosting. Measure your own mix of ordinary inputs and exceptions. Compare accuracy and model cost on the same cases, and include compilation when estimating total cost.

## Try the IT desk

In a fresh namespace with the [example workspace](../../agents/README.md), connect a coding assistant and open **Notebooks → Why did the uploads fail?** Press **Shift+Enter** to run the cells. The first ticket needs no model at runtime. The other three use your model account.

From the terminal, run these commands from the workspace's `agents` folder.

```sh
cernanto deploy examples/workflows/it-desk
cernanto call examples/workflows/it-desk triage ticketId=IT-41
cernanto trace examples/workflows/it-desk
```

The recording exceeds the published limit. Check that the trace ends without an investigation. Here is the investigator's source for tickets that pass the size check.

```markdown
# Incident investigation

Type: loop
Uses: examples/workflows/incident-records

Given an IT ticket ID, investigate the reported failure for the engineer
on duty. Follow the evidence, compare affected and unaffected cases
and test competing explanations. Check whether a recorded change
explains the timing before reporting a cause.

Return the likely cause or null if the records cannot establish one,
the IDs of the records supporting the conclusion, including an
inconclusive one, what remains unknown and the next check for an engineer.

A ticket that does not exist fails with status 404.
```

The evidence agent offers three reads. Get a ticket, search its evidence, or open one record. The example uses public test data. Knowing a ticket ID is enough to request its records here. Require the caller's authorization for each read in production. Inspect the investigator's contract and call it directly.

```sh
cernanto contract examples/workflows/incident-investigation
cernanto call examples/workflows/incident-investigation investigate ticketId=IT-42
cernanto trace examples/workflows/incident-investigation
```

Did the investigator find the change that explains Tuesday's failures? Compare its citations with the traffic in `U12` and the configuration history in `C18`. A model can correctly suspect the gateway and still miss the change that confirms it.

## Call a loop from code

A loop exposes one or more named functions. The compiler derives their typed contracts from the English. Here is the function the IT desk calls.

```typescript
export interface Investigation {
  cause: string | null;
  evidenceIds: string[];
  unknowns: string[];
  nextCheck: string;
}

export declare function investigate(ticketId: string): Promise<Investigation>;
```

Cernanto checks the arguments **before asking the model**. It then checks the answer against the declared return type. If the answer doesn't fit, the call fails. The desk decides how to handle the result or failure. Other agents, the CLI, HTTP clients and MCP clients can call the same function.

Try the compiled caller on two more tickets.

```sh
cernanto call examples/workflows/it-desk triage ticketId=IT-43
cernanto call examples/workflows/it-desk triage ticketId=IT-44
```

IT-43 has the same symptom but the upload reached storage. Follow the rejection code to the project quota. IT-44 has no surviving logs for the failed upload. Here, a useful report leaves the cause unknown and suggests what to check next. An invented explanation can also fit the return type, so the engineer still needs to check the evidence.

## Enforce a refund rule

For customer support, start with [a compiled desk with defined topics](../../agents/examples/notebooks/case-answers.md). Suppose the policy allows returns for 30 days. Keep the payment tool with the compiled desk. Have the desk read the delivery date, check the deadline, check for a previous refund and enforce the amount limit even when the model recommends paying.

In [the scripted refund experiment](../../agents/examples/comparison/README.md#recorded-policy-checks), the order was 40 days old. The script deliberately favored a refund in both forms. The loop with payment access requested €74. The compiled desk checked the date and made no payment. The experiment shows the consequence of one forced mistake. It says nothing about how often a model makes that mistake.

**Grant the smallest useful set of tools.** An agent grant exposes its callable functions. A server can read files or contact systems outside the assistant's sandbox. Give the loop an agent exposing just the reads it needs. Review what data can reach the model and the trace. Treat messages, attachments and web pages as untrusted.

## Switch between a loop and a task

Before switching between a loop and a task, check that their grants are compatible. A loop cannot directly use `npm:` or `openapi:` dependencies. Put those behind a compiled agent.

In a writable workspace, open `examples/workflows/invoice-intake` and change one line.

```diff
- Type: loop
+ Type: task
```

Deploy again. Cernanto generates code and tests against the existing contract. In the [invoice notebook](../../agents/examples/notebooks/invoice-intake.md), run the same bills again. Find the bank account comparison before the call that posts a bill.

To go back, restore `Type: loop` and redeploy. For a compatible source the agent keeps its name, contract and callers. The implementation, cost and answers can change. A loop keeps the author's Tests section but currently has no generated test suite or verification stamp.

A service’s memory, a worker’s ongoing run and a job’s retry behavior are separate [lifecycle choices](AGENT-TYPES.md).

## Follow a call and recover from a crash

- **Watch the work.** With tracing on, the running notebook cell, the agent's Trace tab and `cernanto trace <agent> -f` show progress. Look for `said` and any `thought` summaries the provider exposes. Some providers withhold the text. Open the call under Calls or run `cernanto trace <call-id>` to revisit the evidence. Check usage in `cernanto ls`. [Reading traces](../run/TRACES.md)
- **Know what survives.** Recovery reuses recorded moves and completed calls. A new assistant session may choose a different next action. Granted MCP reads marked read-only can retry. If a write has a recorded intent but no conclusive outcome, recovery reports uncertainty and leaves it alone. Check the provider before submitting another request. Protect against duplicate submissions with a business key. The assistant's shell actions and temporary files have no replay guarantee. [Recovery guarantees](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits)
- **Plan capacity.** Loop agents use task copies, can scale across hosts and can park when idle. Each copy starts a session of the coding assistant for every call it takes, with no limit of its own. More copies consume more memory and share provider quotas. Recovery on another host needs a compatible host with the assistant available and the same durable store. [Running on several servers](../run/SEVERAL-SERVERS.md)
- **Choose tools and limits.** A loop starts each call with an empty session. Keep any exchange that needs its earlier messages in one call. Reopening a session can incur more model usage. Check the assistant's file and shell capabilities, credentials, `turn-minutes` and `wait-seconds` in the [language reference](../WRITING-AGENTS.md#a-loop-agent).
