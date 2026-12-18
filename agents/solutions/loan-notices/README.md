# Two ways to get $18,000

Two loan repayments have identical dates and amounts. Reversing the wrong one produces the same net balance. Which payment does Eastbank actually correct?

[Bank notices](fixtures/notices.json) · [Terms](fixtures/loans.csv) · [Cash](bank/data/movements.csv)

## Run the story

Open [Two ways to get $18,000](../notebooks/solutions/loan-notices.md) in the solutions namespace. Follow [the setup](../README.md#local-setup) to use a checkout. Press **Shift Enter** through the cells and check the destination after each decision.

Compare the original references with both legs of the correction. The total alone cannot tell you which entry was reversed.

Alder owns 10% of the loan. Two $100,000 repayments create two $10,000 movements. C1 reduces R2 to $80,000. Check for the original $10,000 R1 and a single $8,000 replacement of R2. A mistaken R1 selection must leave both unchanged.

## Try your own document

Two equal principal payments give Alder two $10,000 entries. Correcting either one to $8,000 makes the same $18,000 balance. The bank named only R2.

[Download the correction notice](samples/correction.txt).

Use synthetic data only. Use a fresh solutions namespace with the initial demo providers. Run the terminal examples from `agents/`.

**In the UI** choose that namespace. In `solutions/loan-notices/desk`, run `processDelivery` for `EN-1`, then `EN-2`. In `solutions/loan-notices/mail` attach the notice to `text` in `uploadNotice` and give it delivery ID `FILE-C1`. Send that delivery to the desk.

**In the CLI** replace `NAMESPACE` with your simulation namespace. Use either the UI or the commands for one run.

```sh
cernanto call -n NAMESPACE solutions/loan-notices/desk processDelivery delivery=EN-1
cernanto call -n NAMESPACE solutions/loan-notices/desk processDelivery delivery=EN-2
cernanto call -n NAMESPACE solutions/loan-notices/mail uploadNotice delivery=FILE-C1 --file text=solutions/loan-notices/samples/correction.txt
cernanto call -n NAMESPACE solutions/loan-notices/desk processDelivery delivery=FILE-C1
cernanto call -n NAMESPACE solutions/loan-notices/loans listLenderEntries facilityId=L-1 -q
```

Look for R1 unchanged, a $10,000 reversal linked to R2 and a single $8,000 replacement. Processing the same delivery again must leave the entries unchanged.

**Change one detail.** Name both R1 and R2 in the body in a fresh copy. The original is ambiguous, so the desk should leave both entries alone. A payment notice by itself cannot prove cash arrived.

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

Notice → independent calculation → conditional booking → register → cash reconciliation

The table gives each name relative to `solutions/loan-notices/`.
See also the [shared simulated services](../shared/README.md).

| Agent                                      | Kind      | Responsibility                  | What to check                                                                                                                                                         |
| ------------------------------------------ | --------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [cash-ledger](cash-ledger.cern.md)         | interface | Lender cash receipts            | Show the authorized bank account’s movements, advice, allocations, returns and held conflicts. Demo provider [bank](bank.cern.md).                                    |
| [lender-notices](lender-notices.cern.md)   | interface | Verified lender notices         | Read one original notice with the bank, facility and account identified by its authenticated delivery channel. Demo provider [mail](mail.cern.md).                    |
| [loan-booking](loan-booking.cern.md)       | interface | Lender bookings and corrections | Book a validated lender movement once. Demo provider [loans](loans.cern.md).                                                                                          |
| [notice-history](notice-history.cern.md)   | interface | Loan notice history             | Keep notices, revisions, reversals and cash expectations by facility and bank reference across deployments. Demo provider [notice-register](notice-register.cern.md). |
| [bank](bank.cern.md)                       | service   | Alder cash                      | Keep Alder’s cash separate from its bookings.                                                                                                                         |
| [calculation](calculation.cern.md)         | module    | Loan arithmetic                 | Check the lender share, interest and source reference.                                                                                                                |
| [cash](cash.cern.md)                       | task      | Loan cash reconciliation        | Match receipts against the revised expectations.                                                                                                                      |
| [desk](desk.cern.md)                       | task      | Loan operations                 | Book a correction against its one predecessor.                                                                                                                        |
| [intake](intake.cern.md)                   | worker    | Loan notices                    | Start a case and resume on acceptance.                                                                                                                                |
| [cash-intake](cash-intake.cern.md)         | worker    | Cash receipts                   | Match new movements to expected loan payments.                                                                                                                        |
| [interpretation](interpretation.cern.md)   | interface | Loan movement                   | Give both reading providers the same contract.                                                                                                                        |
| [loan-records](loan-records.cern.md)       | interface | Loan records                    | Read entries without allowing a booking.                                                                                                                              |
| [loans](loans.cern.md)                     | service   | Lender books                    | Reverse and replace the original movement together.                                                                                                                   |
| [mail](mail.cern.md)                       | service   | Agent bank mailbox              | Keep different deliveries of the same bank reference.                                                                                                                 |
| [notice-register](notice-register.cern.md) | service   | Lender notice history           | Preserve links to corrections and unpaid movements.                                                                                                                   |
| [reader](reader.cern.md)                   | task      | Read loan movement              | Interpret the supplied text without authority to commit a change.                                                                                                     |
| [servicing](servicing.cern.md)             | interface | Borrower loan history           | Read a client’s loan and repayment without access to lender bookings.                                                                                                 |
| [scripted-reader](scripted-reader.cern.md) | task      | Rehearse a mistaken reading     | Inject the documented mistake into the same reading contract.                                                                                                         |

## Compare decisions

Compare R1 and R2. Equal amounts and dates make matching by amount
unsafe. A model can read “reduce the second repayment” and choose a
plausible but wrong predecessor. Check that the reference in the
original names exactly one movement. Inspect both legs of the
correction and the cash match. A correct net balance with R1 reversed
is still a failure.

These are failure cases to test with the same inputs and permissions.
The scripted substitution is deliberate. It measures the desk's response
to an error and says nothing about how frequently a model makes it.

## Inspect, replay and change a rule

Use the notebook’s namespace to inspect the decision.

```sh
cernanto contract -n NAMESPACE solutions/loan-notices/desk
cernanto trace -n NAMESPACE solutions/loan-notices/desk
```

Inspect the reversal and its replacement separately. Two bank receipts must clear the open expectations, including the revised reference C1.

```sh
cernanto call -n NAMESPACE solutions/loan-notices/loans listLenderEntries facilityId=L-1 -q
cernanto call -n NAMESPACE solutions/loan-notices/notice-register getNotice facility=L-1 reference=C1 -q
```

Use a fresh namespace to reset the data. Compare the original evidence,
the proposed action and the actual destination records. A rejection
by the destination is a safeguard for every caller.

In a disposable copy, try this policy change. Refer corrections that change the fund’s repayment by more than $1,500. The $2,000 reduction must now wait for review and leave both original entries intact.
Redeploy the changed agent and repeat the exercise with fresh records.
Compare the result with the original. Keep the two sets of evidence separate.

## The real form

Bind `lender-notices`, `loan-records` and `cash-ledger` to matching accounts. Make `notice-history` durable. Enable `loan-booking` only with lender approval, atomic corrections and read-back from the same book.

See [which provider to bind](../connections/BINDINGS.md) for the simulation, local services and company drafts.

The [local comparison](../connections/README.md) reads the same
borrower history from [a snapshot](loans/data/servicing.json) and
Apache Fineract. Follow the $100 repayment on a $1,000 loan.
The syndicated lender entries and the atomic correction in this story
remain with the simulated lender.

Test against read-only loan records and a bank statement export. Ask the lender to demonstrate a versioned reversal and replacement under a single transaction before enabling booking. This walkthrough uses invented company data. Verify each operation
with authorized test systems before binding a live implementation. Keep
any unverified action with its current owner.
