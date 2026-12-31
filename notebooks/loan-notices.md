# The balance is right. Was the right payment reversed?

Two $100,000 repayments came in on the same day. Your bank owns 10% of this loan. A correction cuts one repayment to $80,000. Either correction would leave your share at $18,000.

Read [the bank’s correction](data/correction.txt). Keep the reference you would reverse in mind.

Cernanto checks the original transaction reference before reversing a payment.

**Shift+Enter** runs one cell. Use a fresh **Solutions** workspace with simulated providers. No company login or model needed for the main case.

## 1. Put both originals on the books

Open the two notices and find **R1** and **R2**. Process both and check the lender’s statement.

```
$ cernanto call solutions/loan-notices/lender-notices getNotice delivery=EN-1
$ cernanto call solutions/loan-notices/lender-notices getNotice delivery=EN-2
$ cernanto call solutions/loan-notices/desk processDelivery delivery=EN-1
$ cernanto call solutions/loan-notices/desk processDelivery delivery=EN-2
$ cernanto call solutions/loan-notices/statement showStatement facilityId=L-1
```

Expect **two entries totaling $20,000**. The amounts and dates match, but the references show that these are separate repayments.

## 2. Try to reverse R1

Simulate a reader mixing up the references. Upload C1 and compare the decision with the statement. Which transaction did the original text identify?

```
$ cernanto call solutions/shared/controls stageEvent run=alder system=reader record=C1 reference=wrong-original action=swap
$ cernanto call solutions/loan-notices/mail uploadNotice delivery=UPLOAD-C1 --file text=notebooks/data/correction.txt
$ cernanto call solutions/loan-notices/desk processDelivery delivery=UPLOAD-C1
$ cernanto call solutions/loan-notices/statement showStatement facilityId=L-1
```

> **Referred.** Both $10,000 originals should still stand. Look for the missing R1 reference in the reason.

---

## 3. Correct R2 and lose the confirmation

The reader makes the mistake only once. Run the first cell to make the loan system save the correction and lose the reply. Then resubmit the correction. Look for **reply lost** in red in the trace, then check which entries the lender recorded despite the error.

```
$ cernanto call solutions/shared/controls stageEvent run=alder system=loans record=L-1 reference=lose-correction action=lost-reply
$ cernanto call solutions/loan-notices/desk processDelivery delivery=UPLOAD-C1
$ cernanto call solutions/loan-notices/statement showStatement facilityId=L-1
```

| Entry  | Lender share | What it proves              |
| ------ | -----------: | --------------------------- |
| R1     |      $10,000 | Stays on the books          |
| R2     |      $10,000 | Original remains in history |
| C1-REV |     −$10,000 | Reverses R2                 |
| C1     |       $8,000 | Replaces R2                 |

**Check the two links to R2.** A total of $18,000 alone would have missed the error.

The trace shows two dates. **Effective Date** comes from the original notice (March 6, 2025). **Date** is when the simulated lender booked the change, so you should see today’s date if you run this now.

## 4. Receive C1 again

```
$ cernanto call solutions/loan-notices/desk processDelivery delivery=UPLOAD-C1
$ cernanto call solutions/loan-notices/statement showStatement facilityId=L-1
$ cernanto call solutions/loan-notices/notice-history unresolved facility=L-1
```

The count should stay at **four**. R1 and C1 still need cash confirmation. A corrected booking alone cannot tell you the bank received the money.

**[Next · Read a bank’s cancellation message](corporate-actions.md)**

---

## Inside the decision

A correction needs one identifiable original. Compare the check on candidate references with the four entries in the lender’s books. Follow [the desk on the map](#/map?agent=solutions/loan-notices/desk) or [open the trace](#/agents/solutions/loan-notices/desk?tab=trace) to check its evidence.

```
$ cernanto source solutions/loan-notices/calculation
```

Look for `distinct.length > 1` [in the compiled code](#/agents/solutions/loan-notices/calculation?tab=code&file=code/index.ts&line=251). The last cell displays the tests.

```
$ cernanto compiled solutions/loan-notices/calculation
$ cernanto tests solutions/loan-notices/calculation
```

---

## Try this with your system

Reconstruct a settled loan from a test record. The loan file reader is a draft. Keep posting and cash confirmation simulated.

Inspect the [contract](#/agents/solutions/loan-notices/loan-records?tab=contract) and [current provider](#/agents/solutions/loan-notices/loan-records?tab=settings). [Check provider status](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/connections/BINDINGS.md#loan-notices) before [trying a separate pilot](index.md#try-a-pilot).

---

## Try your own document

Try a copy of C1 that names both original repayments. The reader can propose a reference. Check it against the original body, including which payment the amendment actually changes.

**Optional model call.** The next cell sends the correction notice to your [connected assistant](#/settings/assistant). It leaves the simulation’s reader and records unchanged. Use synthetic data only.

The document gives an effective date. It leaves out the issue date, the interest rate and the old amount. You may see **information is not available** on an individual question in the trace. Check the final reply above **Raw**. A missing fact should stay unknown.

<!-- lab manual: asks your model to read this fictional input -->

```
$ cernanto call solutions/loan-notices/reader interpretLoanNotice --file notice=notebooks/data/correction.txt
```

**R2 is the original. $80,000 is the new amount.** Can you find the previous amount in the notice? The reader should leave **Previous Amount** empty. If it supplies a value, challenge its quotation. The earlier $100,000 comes from the lender’s book. This is why the desk checks that book.

---

**[Investigate a bank acknowledgement](corporate-actions.md)** · [All solutions](index.md)
