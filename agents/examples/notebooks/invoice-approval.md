# Invoice approval: match in code, ask a person only about a mismatch

A vendor's invoice arrives by mail as a PDF. The desk reads it, finds the purchase order and the goods received, and checks that the three agree. An invoice that matches is posted to the ledger with nobody asked. One that does not match goes to the right approver, and the desk waits for the answer. It runs on the sandbox, so it needs no account. It asks a model about a mismatch, so it needs a coding assistant connected in [Settings](#/settings/assistant).

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

Installing it brings the sandbox's mailboxes, purchasing and chat.

```
$ cernanto deploy examples/workflows/invoice-approval
```

## 2. Read its source

Look for where the model is used. The match is said as rules: a number the ledger already holds is a duplicate, every invoiced line must name goods that were ordered and received, and the total must be within a tolerance. A judgment is asked only for what is fuzzy.

```
$ cernanto source examples/workflows/invoice-approval
```

## 3. An invoice that matches

Use a fresh demo with sandbox mail, purchasing and chat. The first call waits for the next invoice in the billing mailbox. The second delivers a vendor’s mail with [this invoice](data/NP-2026-0417.pdf) attached. It matches purchase order PO-1042, so the desk posts it without asking a model. Note the entry ID.

```
$ cernanto call examples/workflows/invoice-approval handleNextInvoice &
$ cernanto call examples/sandbox/inbox deliverMail address=billing@acmeledgers.example mail:='{"from":{"address":"invoices@nordwind-paper.example","name":"Nordwind Paper GmbH"},"subject":"Invoice NP-2026-0417","text":"Please find attached our invoice NP-2026-0417."}' --file mail.attachments.0=notebooks/data/NP-2026-0417.pdf
$                                                       # the desk answers: matched, with the ledger entry
```

### What if the vendor sends it twice?

Repeat the **two cells above** in order. Wait for the first to start listening before delivering the same PDF. The second delivery should give `duplicate`. How many entries for `NP-2026-0417` can you find in the ledger?

```
$ cernanto call examples/sandbox/purchasing ledgerEntries
```

Look for one entry with the original ID. The vendor and invoice number identify the bill even though the new mail has its own ID. Clearing the notebook’s results leaves the ledger intact.

## 4. An invoice that does not match

[This one](data/HK-77812.pdf) bills the coffee beans of PO-1043 at 31.00 a kilo, and the order says 28.50. That is 8.8 % over, past the tolerance of 2 %. The desk writes what differs and asks Lior, the approver for amounts up to five thousand euros, in his conversation.

Run the first two cells. Then run the third until Lior's conversation shows the question, which takes about half a minute. Then run the fourth: it answers as Lior. The first cell then answers `"outcome":"approved"`.

```
$ cernanto call examples/workflows/invoice-approval handleNextInvoice approvalWindowMinutes:=10 &
$ cernanto call examples/sandbox/inbox deliverMail address=billing@acmeledgers.example mail:='{"from":{"address":"buchhaltung@hafenkaffee.example","name":"Hafen Kaffee Roesterei"},"subject":"Invoice HK-77812","text":"Please find attached our invoice HK-77812."}' --file mail.attachments.0=notebooks/data/HK-77812.pdf
$ cernanto call examples/sandbox/chat read chat="@lior"
$ cernanto call examples/sandbox/chat send account=lior chat="@lior" text="Approved, the price rise was agreed in August."
$                                                       # the desk answers: approved, with the ledger entry
```

Check the ledger again. Find the entry for `HK-77812` and compare its ID with the desk’s answer. In [the trace](#/agents/examples/workflows/invoice-approval?tab=trace), which came first, Lior’s reply or the posting?

```
$ cernanto call examples/sandbox/purchasing ledgerEntries
```

The €150 difference exceeded the tolerance. A judgment can explain that difference. Posting the mismatch requires the approver’s reply. [Where the code checks for approval](https://cernanto.com/docs/security-model#recorded-an-invoice-the-desk-could-not-approve-by-itself)

## What this shows

- **The numbers are matched in code.** Quantities, prices, the tolerance and the duplicate check are arithmetic, the same on every run.
- **The model reads what is fuzzy.** Whether two differently worded lines describe the same goods, and a paragraph that explains the difference to the approver.
- **A person decides, and the desk waits.** It reminds once when the window passes and goes to the controller when it passes again. The window is two days unless a call names another.

## Where to go next

- [The desk's own screen](#/agents/examples/workflows/invoice-approval?tab=trace) shows each invoice as a conversation: the mail, the order, the receipts, the judgments, the post.
- [Expense desk](expense-desk.md) reads a receipt off a picture.
- [Examples](index.md) is the list of every example, with what each one shows.
