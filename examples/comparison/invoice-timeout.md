# Escalation timeout · Recorded test

An invoice with a missing purchase order. Nobody answers. The second run changes the escalation rule and repeats the same delivery. Run these checks only from a separate local checkout with simulated providers. [Open the interactive example](../../notebooks/invoice-approval.md).

## Approval control

The approver answered the coffee invoice in the original comparison. These are the recorded ledger fields. A different practice run gets its own entry ID.

```text
{"ledgerEntry":{"entryId":"AP-3006","invoiceNumber":"HK-77812","amount":1860,"currency":"EUR","status":"open"}}
```

## Make it yours

```
$ cernanto call examples/workflows/invoice-approval handleNextInvoice approvalWindowMinutes:=0.25
                                                        # parks until an invoice arrives
$ cernanto call examples/sandbox/inbox deliverMail --args '{"address":"billing@acmeledgers.example","mail":{"from":{"address":"accounts@thameslighting.example","name":"Thames Lighting Ltd"},"subject":"Invoice TL-5590","text":"Please find attached our invoice TL-5590."}}' --file mail.attachments.0=examples/sandbox/purchasing/data/invoices/TL-5590.pdf
$                                                       # the first terminal answers after the two windows:
{"outcome":"escalated"}
$ cernanto call examples/sandbox/chat read chat="@rami"
$ cernanto call examples/sandbox/chat read chat="@dana"
```

<!-- lab edit examples/workflows/invoice-approval.cern.md
When the window
passes, remind the approver once; when it passes again, escalate to the
controller the table names and stop waiting.
=>
When the window
passes, escalate to the controller the table names and stop waiting.
-->

```
$ cernanto deploy examples/workflows/invoice-approval
```

<!-- lab exercise -->

```
$ cernanto call examples/workflows/invoice-approval handleNextInvoice approvalWindowMinutes:=0.25
$ cernanto call examples/sandbox/inbox deliverMail --args '{"address":"billing@acmeledgers.example","mail":{"from":{"address":"accounts@thameslighting.example","name":"Thames Lighting Ltd"},"subject":"Invoice TL-5590","text":"Please find attached our invoice TL-5590."}}' --file mail.attachments.0=examples/sandbox/purchasing/data/invoices/TL-5590.pdf
$                                                       # the first terminal answers after one window:
{"outcome":"escalated"}
```
