# Same invoice, two ways to run it

A supplier bills €31 a bag for 60 bags of coffee. The order says €28.50. One line uses a different name for the coffee. Can we flag the €150 difference without sending the model the whole invoice?

A **loop** is a familiar kind of AI agent. At each call the model reads the instructions, chooses its tools and decides what to do next. A **task** runs code Cernanto writes and tests at deployment. That code can still ask a model for help.

Use a fresh examples namespace with a loop-capable assistant connected in [Settings](#/settings/assistant). Press **Shift+Enter** to run the cells. The records are fictional and read-only. The two review calls use your model account.

## 1. Read the work once

```
$ cernanto deploy examples/workflows/invoice-review examples/workflows/invoice-review-loop
$ cernanto source examples/workflows/invoice-review
```

Compare the loop and the compiled task. They use the same instructions, records, tools and return type. Only the agent type changes.

```diff
- Type: loop
+ Type: task
```

A task is the default. Its source can omit the `Type` line.

## 2. Check the same 50 lines

First let the model choose the steps.

```
$ cernanto call examples/workflows/invoice-review-loop reviewInvoice invoiceId=INV-050
```

Watch the updates under the running cell. The trace below lets you revisit the assistant's messages and any reasoning summaries the provider shared. Which records did it read before checking the price?

```
$ cernanto trace examples/workflows/invoice-review-loop
```

Now run the compiled task.

```
$ cernanto call examples/workflows/invoice-review reviewInvoice invoiceId=INV-050
```

Look for `review` and check that the agent inspected all 50 lines. It should flag line 1 with `differenceCents` of 15000. The descriptions refer to the same goods. The **price** is wrong. Neither agent can pay the invoice.

A task can compare amounts in code and reserve judgment for names that differ.

```ts
const diffCents = line.quantity * line.unitCents - line.quantity * ordered.unitCents;
```

[See the surrounding TypeScript](#/agents/examples/workflows/invoice-review?tab=code&file=code/index.ts&line=110)

---

Compare the token counts and cost for these agents. The totals include earlier reviews in this namespace. Use the traces below to see what each model received.

```
$ cernanto ls examples/workflows/invoice-review/ examples/workflows/invoice-review-loop/
```

## 3. What did the model need to see?

```
$ cernanto trace examples/workflows/invoice-review --details
```

Find the two judgments in the task's trace.

- **Do the goods match?** `cernanto/decision` gets the two descriptions with the catalogue’s matching and unit rules. If it can’t tell, the buyer gets a line to check. The price check still runs.
- **What should we tell the buyer?** `cernanto/llm` gets the invoice number, the flagged line numbers and the price difference.

Code checked the other 49 descriptions, quantities and prices. The loop gets the tools' results as it works. Open [the loop trace](#/agents/examples/workflows/invoice-review-loop?tab=trace) to compare.

## 4. What did it cost?

These measurements predate the explicit catalogue and fallback rules. Each cell reports one call on 21 December 2026 with Claude Code and `claude-sonnet-5-5`. Both forms found the same discrepancy at all three sizes.

| Invoice              | Loop model cost | Task model cost | Loop input tokens | Task input tokens |
| -------------------- | --------------: | --------------: | ----------------: | ----------------: |
| 5 lines              |         $0.1203 |         $0.0140 |           103,917 |            10,302 |
| 50 lines             |         $0.0713 |         $0.0143 |           112,437 |            10,316 |
| 200 lines            |         $0.1198 |         $0.0195 |           140,280 |            13,316 |
| 5 lines, exact match |         $0.0542 |              $0 |           103,669 |                 0 |

At 50 lines the loop used about **five times the model spend**. The task sent the same two small pieces of business context at every size. Total tokens include model instructions and cache traffic. Cache prices and model behavior vary, so a larger invoice can cost less. These are provider-reported prices for the runs shown. They exclude compilation and hosting.

Want a control? This invoice matches in every respect. The task can finish without asking a model anything.

```
$ cernanto call examples/workflows/invoice-review reviewInvoice invoiceId=INV-OK
```

> The input size tells you how much context the model received. The task still pays for the judgments it needs.

---

**[Check the €6,000 invoice](invoice-intake.md)** · [All examples](index.md)
