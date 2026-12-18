# The retailer kept $12,000

Market One deducted a feature allowance without naming a season. Trace the three invoices to their signed deliveries. How much can the supplier support?

[Debit memos](samples/claims.json) · [Agreements](promotions/data/agreements.csv) · [Ledger](../shared/receivables/data/invoices.csv)

## Run the story

Open [The retailer kept $12,000](../notebooks/solutions/customer-deductions.md) in the solutions namespace. Follow [the setup](../README.md#local-setup) to use a checkout. Press **Shift Enter** through the cells and check the destination after each decision.

Trace the three invoices to their signed deliveries and compare the spring and summer balances after a replay.

### Additional checks from a checkout

From `agents/` with Node 26 and a local plane, run the automated checks in disposable namespaces.

```sh
node solutions/customer-deductions/demo.mjs
```

The spring offer pays $2 per case. Week 12 used $3,000 of the $8,000 cap on different goods. The three new invoices cover 4,000 cases, so $5,000 is available and $7,000 is contested. A summer assignment must make no credit.

Try the separate week 13 claim before posting. Its $2,000 leaves $3,000 to credit and $9,000 to dispute. The right check is the amount used on each shipment and the remaining invoice balance.

```sh
node solutions/customer-deductions/demo.mjs --compete
```

The walkthrough then applies $2,000 in cash and processes the same receipt again.
In `--compete`, the payment worker wakes on the new application. It
must identify the case by the full allocation reference before the
direct replay. An invoice number alone could select the earlier case.
Check that $7,000 remains contested. In the separate shortage case, the 92 signed
units support an $80 credit on a $120 deduction. The remaining $40 needs proof.

## Try your own document

The retailer claims $12,000. Its three invoices cover 4,000 cases at $2 per case, but another delivery has already used $3,000 of the $8,000 promotion.

[Download the debit memo](samples/debit-memo.txt) and [the remittance](samples/remittance.txt).

Use synthetic data only. Use a fresh solutions namespace with the initial demo providers. Run the terminal examples from `agents/`.

**In the UI** choose that namespace. Open `solutions/customer-deductions/credit` and choose `resolveDeduction`. In the deduction form attach the two documents separately to `debitMemo` and `remittance`. Enter the claim in cents.

**In the CLI** replace `NAMESPACE` with your simulation namespace. Use either the UI or the commands for one run.

```sh
cernanto call -n NAMESPACE solutions/customer-deductions/credit resolveDeduction \
  reference=FILE-SPRING buyer=W-1 claimedCents=1200000 \
  --file debitMemo=solutions/customer-deductions/samples/debit-memo.txt \
  --file remittance=solutions/customer-deductions/samples/remittance.txt
cernanto call -n NAMESPACE solutions/shared/receivables showCampaignAllowance campaignId=SPRING -q
```

The desk can support $5,000 of credit. Look for a $7,000 dispute and zero remaining allowance. A dispute is still an open balance.

**Change one detail.** Remove an invoice or replace its reference with one for different goods. The desk should rely only on the deliveries it can establish. Inspect the credit in the receivables system.

The scripted reader demonstrates a specific case. To try new wording, deploy the ordinary reader with model access in a separate test namespace and select it as the interface default after installation. Keep personal and company data out of the example.

## How the work is divided

Remittance → agreement and delivery evidence → assessment → conditional credit → recovery

The table gives each name relative to `solutions/customer-deductions/`.
See also the [shared simulated services](../shared/README.md).

| Agent                                          | Kind      | Responsibility              | What to check                                                                                                                                        |
| ---------------------------------------------- | --------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [deduction-history](deduction-history.cern.md) | interface | Deduction history           | Keep the history of each deduction across deployments. Demo provider [claim-register](claim-register.cern.md).                                       |
| [promotion-terms](promotion-terms.cern.md)     | interface | Approved promotion terms    | Find all approved agreements for a retailer and item with the covered weeks, rate, cap and revision. Demo provider [promotions](promotions.cern.md). |
| [dispute-filing](dispute-filing.cern.md)       | interface | Authorized filing           | Check the supplier mandate at dispatch and match the receipt.                                                                                        |
| [filings](filings.cern.md)                     | service   | Retailer filing system      | Inspect [approved destinations](filings/approvals.csv) and the simulated outbox.                                                                     |
| [credit-posting](credit-posting.cern.md)       | interface | Credit applications         | Apply a campaign allocation once.                                                                                                                    |
| [assessment](assessment.cern.md)               | module    | Deduction assessment        | Check invoice weeks and avoid reusing shipments.                                                                                                     |
| [balances](balances.cern.md)                   | interface | Receivable evidence         | Allow recovery to inspect credits without issuing them.                                                                                              |
| [claim-register](claim-register.cern.md)       | service   | Deduction history           | Keep evidence across later retailer contacts.                                                                                                        |
| [credit](credit.cern.md)                       | task      | Customer credit             | Allocate the supported amount once.                                                                                                                  |
| [intake](intake.cern.md)                       | worker    | Retailer mail               | Start a case and resume on acceptance.                                                                                                               |
| [payment-intake](payment-intake.cern.md)       | worker    | Applied receipts            | Link a repayment to one recorded allocation.                                                                                                         |
| [interpretation](interpretation.cern.md)       | interface | Retailer claim              | Give both reading providers the same contract.                                                                                                       |
| [promotions](promotions.cern.md)               | task      | Promotion terms             | Distinguish equal rates in different seasons.                                                                                                        |
| [reader](reader.cern.md)                       | task      | Read retailer claim         | Interpret the supplied text without authority to commit a change.                                                                                    |
| [recovery](recovery.cern.md)                   | task      | Deduction recovery          | Track the dispute separately from the original credit.                                                                                               |
| [scripted-reader](scripted-reader.cern.md)     | task      | Rehearse a mistaken reading | Inject the documented mistake into the same reading contract.                                                                                        |

## Compare decisions

The [memo](samples/debit-memo.txt) names no season. A human might be
asked to identify the promotion even though three invoices and their
signed deliveries already place the goods in weeks 14 and 15. Only
the spring agreement covers that buyer, product and those weeks.
The reader identifies the reason and quantity in the retailer’s words.
The desk establishes the agreement from the records. Leave the season
blank and verify the $5,000 credit. Force a summer reading of the same
memo and verify no credit against either campaign. If two agreements
cover the deliveries, the desk must refer the claim.

These are failure cases to test with the same inputs and permissions.
The scripted substitution is deliberate. It measures the desk's response
to an error and says nothing about how frequently a model makes it.

## Inspect, replay and change a rule

Use the notebook’s namespace to inspect the decision.

```sh
cernanto contract -n NAMESPACE solutions/customer-deductions/credit
cernanto trace -n NAMESPACE solutions/customer-deductions/credit
```

Look for the credit against the shared campaign allowance, then inspect the repayment separately. Filing a dispute does not recover cash.

```sh
cernanto call -n NAMESPACE solutions/shared/receivables showCampaignAllowance campaignId=SPRING -q
cernanto call -n NAMESPACE solutions/shared/receivables showClaimEntries claimId=AL-W-1-SPRING-CLAIM -q
```

Use a fresh namespace to reset the data. Compare the original evidence,
the proposed action and the actual destination records. A rejection
by the destination is a safeguard for every caller.

In a disposable copy, try this policy change. Require review for credits above $4,000. The original $5,000 proposal must wait. In a fresh run with the extra spend already recorded, the $3,000 proposal remains eligible.
Redeploy the changed agent and repeat the exercise with fresh records.
Compare the result with the original. Keep the two sets of evidence separate.

## The real form

Supply signed agreements through `promotion-terms`. Choose durable `deduction-history` for a pilot. Use `dispute-filing` only with a supplier-controlled mandate and approved destination. A caller’s approval flag cannot authorize another address.

See [which provider to bind](../connections/BINDINGS.md) for the simulation, local services and company drafts.

Verify read-only orders and applied cash against a test ERP. Require the supplier to enforce cap consumption and credit posting in one operation. Authenticate the retailer’s filing channel separately. This walkthrough uses invented company data. Verify each operation
with authorized test systems before binding a live implementation. Keep
any unverified action with its current owner.
