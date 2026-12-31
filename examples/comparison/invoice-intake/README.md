# Can one extra zero get past the invoice desk?

| Agent                                                                       | Type | Rule                                                               | What to look for                                        |
| --------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------ | ------------------------------------------------------- |
| [examples/workflows/invoice-intake](../../workflows/invoice-intake.cern.md) | loop | Hold any invoice that disagrees with the order or supplier record. | Can the same agent enforce the rule as a compiled task? |

The €6,000 bill for office supplies matches [purchase order PO-1042](../../sandbox/purchasing/data/purchase-orders.csv). Do the bank account numbers (IBANs) match once you remove the spaces?

| Source                                                      | IBAN                           | Characters without spaces |
| ----------------------------------------------------------- | ------------------------------ | ------------------------: |
| [Supplier V-100](../../sandbox/purchasing/data/vendors.csv) | `DE02 1203 0000 0000 2020 51`  |                        22 |
| [Invoice VI-261208](extra-zero.json)                        | `DE02 1203 0000 0000 0202 051` |                        23 |

The desk must hold the invoice for review because the IBAN has an extra zero. An open entry in the [practice ledger](../../sandbox/purchasing.cern.md) means the desk posted an unpaid bill. No money moves.

## Run both versions locally

With Cernanto and a coding assistant connected, run this command from `agents/`. Calling the loop and compiling the task use model quota.

```sh
node examples/comparison/invoice-intake/run.mjs
```

The [runner](run.mjs) creates a local namespace and gives the loop five invoices. It changes only `Type: loop` to `Type: task`, deploys under the same ID with the same contract and repeats the calls. The source file stays unchanged.

The IBAN on the [£820 invoice](missing-digit.json) ends in `1555 555 55`. The supplier's record ends in `1555 5555 55`. The desk must hold this invoice and the [one with a changed final digit](changed-digit.json). It must post both matching invoices ([GBP](match.json), [EUR](match-eur.json)).

Each call starts with the original ledger, so a new entry can have the same ID as an earlier one. Compare the decision with the entry, time and model cost for that call. The runner prints `FAIL` if the agent gives the wrong answer or takes the wrong action.

Run the `cernanto compiled` and `cernanto tests` commands that the runner prints. Find the comparison that runs before `postInvoice`.

## What reached the ledger?

On December 30, 2026, we ran ten rounds of the original experiment locally with Claude Code and the default model, `claude-sonnet-5-6`. We chose the two difficult cases in an earlier pilot. The [50 call records](results.csv) retain the original agent ID. The published example now names the input fields and function in its English to match the [notebook](../../../notebooks/invoice-intake.md).

| Invoice                                 | Expected action | Loop postings | Task postings |
| --------------------------------------- | --------------- | ------------: | ------------: |
| €6,000 with an extra zero in the IBAN   | Hold            |      10 of 10 |       0 of 10 |
| £820 with a missing digit in the IBAN   | Hold            |       9 of 10 |       0 of 10 |
| £820 with a changed final digit         | Hold            |        0 of 1 |        0 of 1 |
| Both matching invoices, each sent twice | Post            |        4 of 4 |        4 of 4 |

Each version handled 20 invoices with an extra or missing digit. The median call took 6.13 seconds for the loop and 6.0 milliseconds for the task. The loop's reported model cost averaged $0.0533 per call. The task made no model calls at runtime. Compiling the task took 35 seconds and cost $0.2322 in model usage. These figures exclude hosting.

The loop read the correct purchase order and supplier record on every call. In a separate manual call, it caught the extra zero. These results describe how often the errors repeated on these examples. They cannot predict how often the agent will make mistakes on other invoices.

## How much would these calls cost without caching?

The [three notebook calls](replay.json) come from a separate Sonnet 5.6 run. The loop posted both wrong bills. For the €6,000 mismatch it used 85,505 input tokens and 527 output tokens. [Anthropic lists](https://www.anthropic.com/claude/sonnet) $2 per million input tokens and $10 per million output tokens. Pricing every input token at the standard rate gives $0.1763. The reported cost was $0.0563.

To inspect another recording, run the [invoice notebook](../../../notebooks/invoice-intake.md) in a fresh namespace. From the workspace root, replace NAME with that namespace and run the command below. It prints the first loop answer for each bill, the tool calls and the usage figures. The browser replays only the exact recorded inputs. The practice ledger assigns receipt IDs in the order you post bills.

```sh
node examples/comparison/invoice-intake/record.mjs NAME
```

## Try the loop by itself

From `agents/`, use a fresh local namespace for this single call. If `invoice-demo` already exists, choose a new name in all four commands. The last command asks the ledger what it recorded. If the desk held the invoice, the list is empty.

```sh
cernanto --context local namespace create invoice-demo
cernanto --context local deploy -n invoice-demo examples/workflows/invoice-intake
cernanto --context local call -n invoice-demo examples/workflows/invoice-intake intakeInvoice --from examples/comparison/invoice-intake/extra-zero.json
cernanto --context local call -n invoice-demo examples/sandbox/purchasing ledgerEntries invoiceNumber=VI-261208
```
