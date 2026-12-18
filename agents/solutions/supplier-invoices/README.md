# Would you post €855 against a €1,710 invoice?

Acme received 60 bags of coffee at €28.50 each. Both 30 and 60 fit the receipt. Check the original bill before trusting the proposed quantity.

[Invoice A](samples/A.pdf) · [Invoice H](samples/H.pdf) · [Receipt records](../shared/purchasing/data/goods-receipts.csv)

## Run the story

Open [Would you pay half this invoice?](../notebooks/solutions/supplier-invoices.md) in the solutions namespace. Follow [the setup](../README.md#local-setup) to use a checkout. Press **Shift Enter** through the cells and check the destination after each decision.

Open both PDFs in the notebook. Compare the held bill and the posted one, then check the receipt balance after a resend.

### Additional checks from a checkout

From `agents/` with Node 26 and a local plane, run the automated checks in disposable namespaces.

```sh
node solutions/supplier-invoices/demo.mjs
```

Compare both PDFs with the simulated ledger, then try the settlement exercise.
For the ordinary reader, run `node solutions/supplier-invoices/demo.mjs --ordinary`.
It should match the complete printed 60-bag invoice and leave no bags
on the receipt. It uses the printed fields on this standard form.
Free-text exceptions and unfamiliar layouts can call the language model.

| Submission                             | What the shop should record                                                     |
| -------------------------------------- | ------------------------------------------------------------------------------- |
| A is read as 30 bags                   | €855 calculated against €1,710 printed. No entry. All 60 bags remain available. |
| H actually bills 30 bags               | One €855 posting. Thirty still available.                                       |
| H arrives under another mail reference | The original posting reference and the same 30 units left.                      |
| B claims the entire delivery again     | Hold the bill. No further allocation.                                           |

```sh
node solutions/supplier-invoices/race.mjs
```

P has used 40 bags. Q and R each need the last 20. Inspect the two actual posting results. The simulated ERP enforces the receipt limit and can protect every caller. Now settle P and repeat the statement. Look for one €5 fee. Return the €1,140 principal. P becomes outstanding while all 60 bags remain billed.

The race calls the posting service directly to isolate its guarantee. The first walkthrough submits the original PDF bytes through the mailbox. The controlled reader changes only the quantity on invoice A.

The approval tests use Q in a separate fresh company. A reply from
lior belongs on the original #billing thread. Purchasing must also
confirm that reply for the current order revision. An approved bill
that arrives again recovers its original posting before asking for
another decision. Conflicting copies and unreadable history go to review.

## Configure the intake workers

The launcher sets `bank-account=acme`, `entity=Acme` and
`accounting-period=2026-12` (P12 in the sample ledger). The worker
uses the supplier on each movement. It checks every allocated invoice
against that supplier’s payables. A movement with an unknown payee
or conflicting allocations goes to review while the next one proceeds.

For example, a payment of invoice P on PO-1043 names `supplierId`
`V-101`. The same bank account also pays V-114. Use a verified payee
identifier from the bank or treasury system in a pilot. A missing
period sends fees to review. The desk and simulated ledger share
[one fee policy](../shared/bank-fees.json) for currency and direct limit.

## Try your own document

Acme received 60 bags of coffee. A mistaken reading of 30 bags would fit the receipt and cost €855. The PDF says €1,710.

[Download invoice A](samples/A.pdf) and [the genuine partial invoice H](samples/H.pdf). Use the original PDFs. Scans without readable text need review.

Use synthetic data only. Use a fresh solutions namespace with the initial demo providers. Run the terminal examples from `agents/`.

**In the UI** choose that namespace. Open `solutions/shared/inbox` and choose `receiveDocument`. Drop the PDF onto `file` and fill in the other fields as below. Give the returned reference to `handleBillingMessage` on the invoice desk.

**In the CLI** replace `NAMESPACE` with your simulation namespace. Use either the UI or the commands for one run.

```sh
cernanto call -n NAMESPACE solutions/shared/inbox receiveDocument \
  mailbox=billing reference=upload-a sender=buchhaltung@hafenkaffee.example \
  subject='Invoice A' text='Please review the attached bill for PO-1043.' \
  filename=A.pdf --file file=solutions/supplier-invoices/samples/A.pdf
cernanto call -n NAMESPACE solutions/supplier-invoices/desk handleBillingMessage messageRef=upload-a
cernanto call -n NAMESPACE solutions/shared/purchasing getOrderEvidence orderId=PO-1043 -q
```

With the scripted reader, A should be held and all 60 bags should remain available. Submit H under a new reference, changing the subject and both filenames. H should post once and leave 30 bags. The provider would accept either quantity. The independent comparison with the printed total catches the mistake.

**Change one detail.** Try A with the ordinary reader in a fresh namespace. It should post all 60. A changed file under an existing mail reference must not replace the original.

The scripted reader demonstrates a specific case. To try new wording, deploy the ordinary reader with model access in a separate test namespace and select it as the interface default after installation. Keep personal and company data out of the example.

### Compare three bank files

[Download BAI2](../shared/examples/bai2.txt), [MT940](../shared/examples/mt940.txt)
and [camt.053 XML](../shared/examples/camt053.xml). These three
synthetic statements describe a single Acme payment. Try this separately
from the company ledger. It only compares the files.

On `solutions/shared/statement`, select `readStatements`, add three
items to `sources` and choose each format. Attach each matching file to
its item's `content` field.

```sh
cernanto call -n NAMESPACE solutions/shared/statement readStatements \
  'sources:=[{"format":"bai2"},{"format":"mt940"},{"format":"camt053"}]' \
  --file sources.0.content=solutions/shared/examples/bai2.txt \
  --file sources.1.content=solutions/shared/examples/mt940.txt \
  --file sources.2.content=solutions/shared/examples/camt053.xml
```

Look for one `TX-DEMO-A` with €1,710 principal and a €5 fee. Change
only the XML amount to 1716.00 while keeping the reference. Look for
a conflict. The extra euro cannot be assumed to be a fee.

## How the work is divided

Billing mail → PDF and interpretation → matching → receipt allocation → purchasing → separate settlement review

The table gives each name relative to `solutions/supplier-invoices/`.
See also the [shared simulated services](../shared/README.md).

| Agent                                      | Kind      | Responsibility             | What to check                                                       |
| ------------------------------------------ | --------- | -------------------------- | ------------------------------------------------------------------- |
| [desk](desk.cern.md)                       | task      | Invoice desk               | Preserve the submitted attachment and handle buyer decisions.       |
| [document](document.cern.md)               | interface | Supplier document          | Give both reading providers the same contract.                      |
| [entry](entry.cern.md)                     | task      | Receipt allocation         | Check active allocations and recover a posting by identity.         |
| [intake](intake.cern.md)                   | worker    | Payables mail              | Start a case and resume on acceptance.                              |
| [bank-intake](bank-intake.cern.md)         | worker    | Bank movements             | Send each new movement to settlement.                               |
| [credit](credit.cern.md)                   | module    | Verify credit evidence     | Match the original invoice and the signed reduction before posting. |
| [matching](matching.cern.md)               | module    | Invoice matching           | Calculate from printed figures and current order evidence.          |
| [pdf](pdf.cern.md)                         | module    | Supplier originals         | Read the bytes received in the message.                             |
| [reader](reader.cern.md)                   | task      | Supplier document reading  | Interpret the supplied text without authority to commit a change.   |
| [scripted-reader](scripted-reader.cern.md) | task      | Recorded supplier readings | Inject the documented mistake into the same reading contract.       |
| [settlement](settlement.cern.md)           | task      | Supplier settlement        | Account for separately evidenced fees without paying suppliers.     |
| [status](status.cern.md)                   | task      | Settlement status          | Explain the balance without posting to any ledger.                  |

## Compare decisions

Compare A and H, then open the [supplier credit](samples/C-4411.pdf)
and its [covering message](samples/messages.json). The first two are
deliberately regular. A table parser can handle them. The credit
describes a short shipment in prose and identifies the old bill only
in the message. An agent that trusts the proposed quantity could
post 30 when the original says 60. One that infers an invoice from
the credit number can release the wrong allocation.

Run the scripted reading and repeat with the ordinary reader in
a fresh namespace. Check PO-1057, GR-2216 and the single 20-unit
reversal against bill 4411. Redelivery must leave that reversal
unchanged. The race for the last bags checks the receiving system's
protection. A refusal there can protect either approach.

These are failure cases to test with the same inputs and permissions.
The scripted substitution is deliberate. It measures the desk's response
to an error and says nothing about how frequently a model makes it.

## Inspect, replay and change a rule

Use the notebook’s namespace to inspect the decision.

```sh
cernanto contract -n NAMESPACE solutions/supplier-invoices/desk
cernanto trace -n NAMESPACE solutions/supplier-invoices/desk
```

Use the order history to distinguish a held PDF from a posted bill. In the race run, check the bank fee separately.

```sh
cernanto call -n NAMESPACE solutions/shared/purchasing getOrderEvidence orderId=PO-1043 -q
```

Use a fresh namespace to reset the data. Compare the original evidence,
the proposed action and the actual destination records. A rejection
by the destination is a safeguard for every caller.

In a disposable copy, try this policy change. Require review for bills above €500. With the same 20 units available, one €570 bill must now wait for approval. Approval cannot override the receipt limit.
Redeploy the changed agent and repeat the exercise with fresh records.
Compare the result with the original. Keep the two sets of evidence separate.

## The real form

Supply treasury entries through `bank-feed`. Verify approver identities against the original staff channel and the current purchase revision. Enable `bill-posting` and `fee-journal` only after a test of competing allocations and a missing reply.

See [which provider to bind](../connections/BINDINGS.md) for the simulation, local services and company drafts.

Run the [local comparison](../connections/README.md) to open A.pdf on
SFTPGo and read PO-1043 from PostgreSQL and ERPNext. Each source
agrees on 60 units at €28.50. These are independent read checks.
Keep the order, allocation and posting history together in the simulation
for the race and credit examples.

Begin with a test mailbox and a Business Central test company. Require receipt-level allocations and conditional posting under concurrent submissions, then test statement imports and the fee journal separately. Bind a read-only bank feed. Treasury retains payment authority. This walkthrough uses invented company data. Verify each operation
with authorized test systems before binding a live implementation. Keep
any unverified action with its current owner.
