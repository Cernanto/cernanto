# The retailer kept $12,000

Market One underpaid three invoices. Its memo says “Feature allowance. 4,000 cases.” It doesn’t name a season. If you charge the wrong promotion, the account can look settled while your sales team loses its summer budget.

Open [the memo](data/debit-memo.txt) and [remittance](data/remittance.txt). Which record could establish when the goods arrived?

Cernanto checks the signed deliveries and the remaining allowance before it credits the retailer.

**Shift+Enter** runs one cell. Use a fresh **Solutions** workspace with simulated providers. No company login or model needed for the main case.

## 1. What can the retailer still claim?

Read the two promotion balances. Amounts are in cents.

```
$ cernanto call solutions/customer-deductions/balances showCampaignAllowance campaignId=SPRING
$ cernanto call solutions/customer-deductions/balances showCampaignAllowance campaignId=SUMMER
```

The spring promotion pays $2 per case up to $8,000. An earlier claim used $3,000 of that allowance. Summer still has $8,000. Which budget should change? Write down your answer before you run the next cell.

## 2. A plausible guess

The first cell tells the simulated reader to pick Summer. Submit [the disputed amount](data/wrong-season.json) with both documents. The desk can check delivery dates independently.

```
$ cernanto call solutions/shared/controls stageEvent run=acme system=reader record=promotion reference=try-summer action=summer
$ cernanto call solutions/customer-deductions/credit resolveDeduction --from notebooks/data/wrong-season.json --file debitMemo=notebooks/data/debit-memo.txt --file remittance=notebooks/data/remittance.txt
$ cernanto call solutions/customer-deductions/claim-balance checkBalance reference=WRONG-SEASON
```

> **Credit Received $0.00.** All $12,000 remain unresolved. Spring should still have $5,000.

---

## 3. Reconcile the short payment

Run the [claim](data/spring-claim.json) without forcing a season. The invoices place the orders in weeks 14 and 15. Signed deliveries confirm receipt. Repeat it after the credit has used up the Spring balance. Then check the deduction register and both promotion balances in one call.

```
$ cernanto call solutions/customer-deductions/credit resolveDeduction --from notebooks/data/spring-claim.json --file debitMemo=notebooks/data/debit-memo.txt --file remittance=notebooks/data/remittance.txt
$ cernanto call solutions/customer-deductions/credit resolveDeduction --from notebooks/data/spring-claim.json --file debitMemo=notebooks/data/debit-memo.txt --file remittance=notebooks/data/remittance.txt
$ cernanto call solutions/customer-deductions/claim-balance checkBalance reference=SPRING-CLAIM
```

| Check                          | Amount |
| ------------------------------ | -----: |
| Earned on 4,000 cases          | $8,000 |
| Remaining under the Spring cap | $5,000 |
| Credit applied                 | $5,000 |
| Still disputed                 | $7,000 |

**Spring should show zero. Summer should still show $8,000.** Expand **Show more** in both decisions. They should name the same allocation. **Principal Cents** is the value of the goods credited ($20,000). **Credit Cents** is the $5,000 allowance. You can now explain the $7,000 to the retailer.

**[Next · Check a change to a loan](loan-notices.md)**

---

## Optional · Does approval alone let you send it?

Both practice requests have approval. Compare [an unfamiliar address](data/unverified-address.json) with [the address on file](data/verified-address.json). Run the first two cells to prepare a dispute and check the outbox. Then run the next three cells to submit the same dispute twice to the address on file and check the outbox again.

```
$ cernanto call solutions/customer-deductions/recovery prepareDisputePacket --from notebooks/data/unverified-address.json
$ cernanto call solutions/customer-deductions/filings listOutbox
```

```
$ cernanto call solutions/customer-deductions/recovery prepareDisputePacket --from notebooks/data/verified-address.json
$ cernanto call solutions/customer-deductions/recovery prepareDisputePacket --from notebooks/data/verified-address.json
$ cernanto call solutions/customer-deductions/filings listOutbox
```

The first outbox should be empty. The second should show **one** dispute, even after the resend. The approval flag works only in this simulation. In a pilot, check authorization in your own system.

---

## Inside the decision

A reader proposes the promotion. The compiled rule limits credit to the amount supported by the claim and agreement. Follow [the desk on the map](#/map?agent=solutions/customer-deductions/credit) or [open the trace](#/agents/solutions/customer-deductions/credit?tab=trace) to check its evidence.

```
$ cernanto source solutions/customer-deductions/assessment
```

Look for `const supported = Math.min` [in the compiled code](#/agents/solutions/customer-deductions/assessment?tab=code&file=code/index.ts&line=154). The last cell displays the tests.

```
$ cernanto compiled solutions/customer-deductions/assessment
$ cernanto tests solutions/customer-deductions/assessment
```

---

## Try this with your system

Check a prior claim against the packaged PostgreSQL register in a test database. Leave new credits and customer messages simulated.

Inspect the [contract](#/agents/solutions/customer-deductions/deduction-history?tab=contract) and [current provider](#/agents/solutions/customer-deductions/deduction-history?tab=settings). [Check provider status](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/connections/BINDINGS.md#customer-deductions) before [trying a separate pilot](index.md#try-a-pilot).

---

## Try your own document

Use a synthetic debit memo naming a different promotion. Keep the three invoice numbers. Can the reader supply a quotation for the promotion it proposes?

**Optional model call.** The next cell sends the memo and remittance to your [connected assistant](#/settings/assistant). It leaves the simulation’s reader and records unchanged. Use synthetic data only.

The document leaves out the amount for each invoice. You may see **information is not available** on an individual question in the trace. Check the final reply above **Raw**. A missing fact should stay unknown.

<!-- lab manual: asks your model to read this fictional input -->

```
$ cernanto call solutions/customer-deductions/reader interpretRetailerClaim --file debitMemo=notebooks/data/debit-memo.txt --file remittance=notebooks/data/remittance.txt
```

Which fields can the reader quote? Neither document names the season.

---

**[Trace the original transaction](loan-notices.md)** · [All solutions](index.md)
