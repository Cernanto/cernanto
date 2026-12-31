# 17 · Approve a supplier invoice

A supplier delivers all 60 kg of coffee and bills €150 more than the order allows. Try a matching invoice first. Then decide whether to approve the coffee bill.

The browser demo simulates the mailbox, chat, ledger and model replies. On your own platform, connect a model and use an empty practice mailbox. Keep other workers out of that inbox. No money moves in this exercise.

## 1. Start the desk

```
$ cernanto deploy examples/sandbox/inbox examples/sandbox/chat examples/workflows/invoice-approval
$ cernanto source examples/workflows/invoice-approval
```

Find the checks for a duplicate invoice, a delivery and a price difference. Which check can send a question to a person?

## 2. Send the same PDF twice

The [paper invoice](data/NP-2026-0417.pdf) matches its order. Each pair of calls starts the desk and sends a separate email with the same PDF. The last call reads the ledger.

```
$ cernanto call examples/workflows/invoice-approval handleNextInvoice &
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/paper-mail.json --file mail.attachments.0=notebooks/data/NP-2026-0417.pdf
$ # first result
$ cernanto call examples/workflows/invoice-approval handleNextInvoice &
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/paper-mail.json --file mail.attachments.0=notebooks/data/NP-2026-0417.pdf
$ # second result
$ cernanto call examples/sandbox/purchasing ledgerEntries invoiceNumber=NP-2026-0417
```

On the first run, look for `matched`, then `duplicate`. The ledger has one entry for NP-2026-0417. The desk uses the supplier and invoice number to identify a bill. If you run the cells again, the ledger still holds that entry.

## 3. Follow the coffee bill

```
$ cernanto map examples/workflows/invoice-approval
```

Find the mailbox and chat on the Map. The [coffee invoice](data/HK-77812.pdf) charges €31 per kilo. The order says €28.50. The price difference exceeds the 2% tolerance.

## 4. Approve the difference

The first call waits for mail. Deliver the PDF, then read the question in **Transcript**. The next cell sends Lior’s approval. If you choose **Run all**, the notebook sends that sample reply for you.

```
$ cernanto call examples/workflows/invoice-approval handleNextInvoice approvalWindowMinutes:=10 &
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/beans-mail.json --file mail.attachments.0=notebooks/data/HK-77812.pdf
$ cernanto call examples/sandbox/chat transcript chat="@lior" minMessages:=1
$ cernanto call examples/sandbox/chat send account=lior chat="@lior" text="Approved, the price rise was agreed in August."
$ # the original call completes
$ cernanto call examples/sandbox/purchasing ledgerEntries invoiceNumber=HK-77812
```

On the first run, look for `approved` and compare the returned entry ID with the ledger. HK-77812 is `open` for €1,860. The company recorded the bill and still owes the supplier. A second delivery of this bill counts as a duplicate.

[Follow the approval in Trace](#/agents/examples/workflows/invoice-approval?tab=trace) or [try a different project](menu.md).
