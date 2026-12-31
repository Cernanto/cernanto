# Invoice approval · Which invoice needs a person?

Two PDFs arrive in billing. One matches the order. The coffee invoice is €150 over. You’ll decide whether it goes into the ledger.

Use simulated mail, purchasing and chat in a fresh demo. A mismatch can use your [connected assistant](#/settings/assistant). Keep other workers out of this billing mailbox. Press **Shift+Enter** to step through.

## 1. Start Invoice approval

Use an empty billing inbox so the desk picks up the PDF you send next.

```
$ cernanto deploy examples/sandbox/inbox examples/sandbox/chat examples/workflows/invoice-approval
```

## 2. Find the rule that involves a person

Look for three checks in the English. Has the vendor already sent this invoice? Did the goods arrive? Is the total within tolerance? A model can help when two descriptions of the same goods differ.

```
$ cernanto source examples/workflows/invoice-approval
```

---

## 3. An invoice that matches

Use a fresh demo with sandbox mail, purchasing and chat. The first call waits for the next invoice in the billing mailbox. The second delivers a vendor’s mail with [this invoice](data/NP-2026-0417.pdf) attached. It matches purchase order PO-1042, so the desk posts it without asking a model. Note the entry ID.

```
$ cernanto call examples/workflows/invoice-approval handleNextInvoice &
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/paper-mail.json --file mail.attachments.0=notebooks/data/NP-2026-0417.pdf
$                                                       # the desk answers: matched, with the ledger entry
```

### What if the vendor sends it twice?

Start the first cell and leave it running. When you see **Wait for mail**, run the second cell to deliver a new email with exactly the same PDF.

```
$ cernanto call examples/workflows/invoice-approval handleNextInvoice &
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/paper-mail.json --file mail.attachments.0=notebooks/data/NP-2026-0417.pdf
$ # the second call finishes
```

> **Check the second call for duplicate.** The first call said **matched**. How many entries for `NP-2026-0417` should be in the ledger?

```
$ cernanto call examples/sandbox/purchasing ledgerEntries invoiceNumber=NP-2026-0417
```

The filter shows just this invoice. Look for one row with the original ID. The vendor and invoice number identify the bill even though the new mail has its own ID. Clearing the notebook’s results leaves the ledger intact.

The ledger check can end the call before a second posting.

```ts
return { outcome: 'duplicate', invoice };
```

[See the surrounding TypeScript](#/agents/examples/workflows/invoice-approval?tab=code&file=code/index.ts&line=370)

## 4. An invoice that does not match

Run this Map before the next invoice. Find the two paths that reach people. The supplier uses email. The approver uses chat. Which path will stay active when the desk needs a decision?

```
$ cernanto map examples/workflows/invoice-approval
```

[This invoice](data/HK-77812.pdf) charges €31.00 per kilo for the coffee on PO-1043. The order says €28.50. That’s 8.8% over the agreed price, outside the 2% tolerance. The desk explains the difference in chat and asks Lior, who handles bills up to €5,000, for approval.

Start the first cell and leave it running. Run the second cell to deliver the PDF. Then run **Transcript**, which waits up to a minute for Lior’s question. If it’s empty, repeat only Transcript.

When you see the question, run the fourth cell to reply as Lior. Return to the original call and look for **Outcome approved**.

```
$ cernanto call examples/workflows/invoice-approval handleNextInvoice approvalWindowMinutes:=10 &
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/beans-mail.json --file mail.attachments.0=notebooks/data/HK-77812.pdf
$ cernanto call examples/sandbox/chat transcript chat="@lior" minMessages:=1
$ cernanto call examples/sandbox/chat send account=lior chat="@lior" text="Approved, the price rise was agreed in August."
$                                                       # the desk answers: approved, with the ledger entry
```

Check the ledger again. Find the entry for `HK-77812` and compare its ID with the desk’s answer. In [the trace](#/agents/examples/workflows/invoice-approval?tab=trace), which came first, Lior’s reply or the posting?

```
$ cernanto call examples/sandbox/purchasing ledgerEntries invoiceNumber=HK-77812
```

The model explains the €150 discrepancy and interprets Lior’s reply. The code compares the prices and waits for approval before posting. [Where the code checks for approval](https://cernanto.com/docs/security-model#recorded-an-invoice-the-desk-could-not-approve-by-itself)

> **Check the posting.** Look for `HK-77812`, **€1,860** and **open**. The invoice is recorded and still unpaid. Your ledger assigns its own entry ID.

---

## Make it yours

[Open the provider settings](https://github.com/Cernanto/cernanto/blob/main/agents/examples/workflows/PROVIDERS.md#invoice-approval) when you’re ready to adapt the desk. The file `approvers.json` sets the approval bands. To change the waiting rule instead, try an optional edit in a separate checkout. Replace the reminder sentence with immediate escalation after the first missed window. Leave an unmatched invoice unanswered and compare the number of waits.

Select the invoice agent on the Map and choose **Source** to inspect its escalation rule.

---

**[Compare the same invoice with a loop](invoice-review.md)** · [All examples](index.md)
