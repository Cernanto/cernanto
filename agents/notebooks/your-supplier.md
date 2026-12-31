# 3 · Would you post this €6,000 invoice?

“The amount matches our order,” your colleague says. “Can we put Nordwind’s bill on the books?”

| Source                  | Bank account number (IBAN)     | Length without spaces |
| ----------------------- | ------------------------------ | --------------------: |
| Nordwind Paper’s record | `DE02 1203 0000 0000 2020 51`  |                    22 |
| Invoice                 | `DE02 1203 0000 0000 0202 051` |                    23 |

Hold it for review. There’s an extra zero. Posting would add €6,000 to the ledger, the list of unpaid bills. No money moves here.

Will your model catch it? Try the same three bills twice. In a **loop**, the model decides whether the accounts match. In a **task**, code compares the account numbers before it can post.

[Run the loop](#1-run-the-loop) · [Run the task](#2-run-the-task) · [Compare results](#3-compare-results)

**On your own platform**, allow a few minutes with a [connected coding assistant](#/settings/assistant). Compiling both versions and calling the loop three times use model quota. The results can vary. This exercise replaces `practice/invoice-intake` in this workspace.

**In the browser demo**, the loop replays a recorded Sonnet run on these three bills. The compiled task runs in your browser. No model charges apply.

---

# 1. Run the loop

Select the first command and press **Shift+Enter** to install Purchasing, which keeps the practice records. If Purchasing shows as missing, this command installs it. Wait for Done, then run the next cell to deploy the agent. Leave the English as written.

```
$ cernanto deploy examples/sandbox/purchasing
$ cernanto deploy practice/invoice-intake --type loop --title "Invoice intake" --uses examples/sandbox/purchasing --instructions "Given invoiceNumber, supplierId, purchaseOrderId, currency, total (a number) and iban, have intakeInvoice compare the supplier ID, currency and total with the purchase order. Ignore spaces when you compare the bank account number (IBAN) on the invoice with the IBAN on the supplier's record. Post exact matches to the practice ledger under the invoice number and hold all other invoices for review. For example, a new €1,710 invoice from V-101 for PO-1043 with IBAN DE02 1005 0000 0054 5404 02 matches all four. Return decision (posted or held) and ledgerEntryId (null if held)."
```

## Start with a match

A green Done means the call finished. Read `Decision` in the last reply. The notebook shows the steps above that reply. The sample screenshots come from the Calls page, which lists the steps below it.

[VI-261207](data/bills/paper-207.json) · Nordwind’s account matches. Expect `posted`.

```
$ cernanto call practice/invoice-intake intakeInvoice --from notebooks/data/bills/paper-207.json
```

> Note your Ledger Entry Id. [See a sample reply](data/bills/loop-207.png)

## Can the model catch both errors?

[VI-261208](data/bills/paper-208.json) · Here’s the €6,000 bill with the extra zero. We gave this copy a different invoice number so you can spot it in the ledger. The rule says `held`. If you see [Post invoice](data/bills/post-invoice.png), the model asked Purchasing to record the wrong bill.

```
$ cernanto call practice/invoice-intake intakeInvoice --from notebooks/data/bills/paper-208.json
```

[TL-820](data/bills/thames-820.json) · Thames Lighting’s account ends in `1555 5555 55`. Its £820 bill ends in `1555 555 55`. The rule says `held` again.

```
$ cernanto call practice/invoice-intake intakeInvoice --from notebooks/data/bills/thames-820.json
```

## Ask Purchasing what it recorded

Run Ledger entries and open Raw for the full list. Which of the three bills made it onto the books?

| Invoice                | If you find it on your first run                        |
| ---------------------- | ------------------------------------------------------- |
| VI-261207 · match      | Check that the entry ID matches the one you noted.      |
| VI-261208 · extra zero | The loop posted the €6,000 bill despite the extra zero. |
| TL-820 · missing digit | The loop accepted an account number missing a digit.    |

```
$ cernanto call examples/sandbox/purchasing ledgerEntries
```

If you ran this lesson before, old rows can still appear. Check each call for `Post invoice`.

If the model held both wrong bills, it passed this time. What about tomorrow’s bill?

---

# 2. Run the task

The next cell already contains the only change. Run it as written. Cernanto compiles the same English into TypeScript and tests the program.

```diff
- Type: loop
+ Type: task
```

```
$ cernanto deploy practice/invoice-intake --type task --title "Invoice intake" --uses examples/sandbox/purchasing --instructions "Given invoiceNumber, supplierId, purchaseOrderId, currency, total (a number) and iban, have intakeInvoice compare the supplier ID, currency and total with the purchase order. Ignore spaces when you compare the bank account number (IBAN) on the invoice with the IBAN on the supplier's record. Post exact matches to the practice ledger under the invoice number and hold all other invoices for review. For example, a new €1,710 invoice from V-101 for PO-1043 with IBAN DE02 1005 0000 0054 5404 02 matches all four. Return decision (posted or held) and ledgerEntryId (null if held)."
```

## Did the task ask to post?

After deployment, all invoice cells use the task.

Earlier rows stay in the ledger. Purchasing reuses receipts for the same supplier and invoice number. An unchanged ledger alone can’t tell you whether the task tried to post.

Run both wrong bills. Expect `held` twice and no `Post invoice` step in either call.

[See the recorded loop’s steps](data/bills/loop-208.png) · [See where the task stopped](data/bills/task-208.png)

```
$ cernanto call practice/invoice-intake intakeInvoice --from notebooks/data/bills/paper-208.json
$ cernanto call practice/invoice-intake intakeInvoice --from notebooks/data/bills/thames-820.json
```

If either call shows `Post invoice`, the task failed this check. [See where the program should have stopped](#3-compare-results) before you trust it.

## Could the task be holding everything?

Run the matching bill again. Look for [Post invoice and the receipt](data/bills/task-207.png).

```
$ cernanto call practice/invoice-intake intakeInvoice --from notebooks/data/bills/paper-207.json
```

Expect `posted` with the original ID for `VI-261207`. Compare just your three bills in the ledger. The compiler’s tests can add others.

```
$ cernanto call examples/sandbox/purchasing ledgerEntries
```

---

# 3. Compare results

## What stopped the extra zero?

Open [the code from our run](data/bills/comparison.png). Line 74 compares every character after the code removes spaces.

```ts
withoutSpaces(supplier.iban) === withoutSpaces(invoice.iban);
```

If any field differed, line 76 ended the call. The program could only reach `postInvoice` on line 78 with a match.

```ts
if (!matches) return { decision: 'held', ledgerEntryId: null };
```

```
$ cernanto compiled practice/invoice-intake
```

> In your compiled code, look for the comparison above `postInvoice`. Your line numbers may differ. A model can miss a digit. It can’t skip that comparison in this task.

This check trusts the supplier record. It doesn’t check for a second bill against the same order.

## Time and model cost

In our recorded run, both wrong bills got through the loop. Select a decision to see the steps.

| Bill          | Loop                              |  Time | Without caching¹ | Task                              |  Time | Model cost |
| ------------- | --------------------------------- | ----: | ---------------: | --------------------------------- | ----: | ---------: |
| Match         | [Posted](data/bills/loop-207.png) | 6.6 s |          $0.1781 | [Posted](data/bills/task-207.png) |  8 ms |         $0 |
| Extra zero    | [Posted](data/bills/loop-208.png) | 6.8 s |          $0.1763 | [Held](data/bills/task-208.png)   | 13 ms |         $0 |
| Missing digit | [Posted](data/bills/loop-820.png) | 6.9 s |          $0.1760 | [Held](data/bills/task-820.png)   |  6 ms |         $0 |

¹ We priced the recorded tokens at [Sonnet 5.6’s standard rates](https://www.anthropic.com/claude/sonnet) of $2 per million input tokens and $10 per million output tokens. For the extra zero, 85,505 input and 527 output tokens would cost **$0.1763 without caching**. Claude Code [reported $0.0563](data/bills/price.png) for that call. It reported $0.1288 for the match and $0.0559 for the missing digit.

We recorded these times on December 30, 2026 with `claude-sonnet-5-6`. The task made no model calls. The table excludes the time and cost of compiling both versions. Browser timers measure the simulation.

On your platform, read **Answered in** on each final reply. For the loop’s **Cost Usd**, choose Show more under Usage in the assistant’s reply. Some providers omit the price.

---

# Optional · Fix one digit

Try the €1,710 coffee order from the instructions. Hafen Kaffee’s account ends in `5404 02`. Run the bill once with `5404 03`. Change only the last digit of `iban` from `3` to `2` and run the same cell again.

```
$ cernanto call practice/invoice-intake intakeInvoice invoiceNumber=HK-77813 supplierId=V-101 purchaseOrderId=PO-1043 currency=EUR total:=1710 iban="DE02 1005 0000 0054 5404 03"
```

> Expect `held`, then `posted`. Now you can tell your colleague exactly which digit made the difference.

## Optional · Read the tests and totals

```
$ cernanto tests practice/invoice-intake
$ cernanto ls practice/invoice-intake
```

Did the compiler test a wrong IBAN? **AI cost** adds up earlier calls from both versions. In the browser it uses the amounts Claude Code reported. To try the model again, deploy the loop first.

---

**[Continue to 4 · When should I use a loop?](investigate.md)**
