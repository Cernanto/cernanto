# Two ways to get $18,000

Two repayments arrive on the same loan, for the same amount, on the same date. Correcting either one produces exactly the same balance. Can you prove which one changed?

## 1. Compare the bank notices

In a fresh [solutions namespace](../index.md), use **Shift Enter** to read both notices. Find the one field you would use to tell them apart.

```
$ cernanto call solutions/loan-notices/lender-notices getNotice delivery=EN-1
$ cernanto call solutions/loan-notices/lender-notices getNotice delivery=EN-2
```

These are **R1** and **R2**. Alder owns 10% of the loan, so each $100,000 repayment creates a $10,000 entry for Alder.

## 2. Book both originals

The [map](#/map?agent=solutions/loan-notices/desk) separates notice interpretation, calculations and the books. Check that the second delivery survived even though the amounts match.

```
$ cernanto call solutions/loan-notices/desk processDelivery delivery=EN-1
$ cernanto call solutions/loan-notices/desk processDelivery delivery=EN-2
$ cernanto call solutions/loan-notices/loan-records listLenderEntries facilityId=L-1
```

You should see two entries totalling **$20,000**. Keep the reference for R1 in view.

## 3. Try to reverse the wrong repayment

**Inside the simulation**

Open [correction C1](data/correction.txt). It changes **R2** to $80,000 across the loan. Make the reader point to **R1** instead. Send the actual text through the bank's simulated mailbox.

```
$ cernanto call solutions/shared/controls stageEvent run=alder system=reader record=C1 reference=wrong-original action=swap
$ cernanto call solutions/loan-notices/mail uploadNotice delivery=UPLOAD-C1 --file text=notebooks/solutions/data/correction.txt
$ cernanto call solutions/loan-notices/desk processDelivery delivery=UPLOAD-C1
$ cernanto call solutions/loan-notices/loan-records listLenderEntries facilityId=L-1
```

Look for a referral. Both original entries should remain unchanged. In the [trace](#/agents/solutions/loan-notices/desk?tab=trace), compare the proposal with the reference in the original text.

## 4. Correct R2 and lose the reply

The next reading uses R2. Tell the loan system to commit the change and lose its reply. Watch the desk reconcile the booking.

```
$ cernanto call solutions/shared/controls stageEvent run=alder system=loans record=L-1 reference=lose-correction action=lost-reply
$ cernanto call solutions/loan-notices/desk processDelivery delivery=UPLOAD-C1
$ cernanto call solutions/loan-notices/loan-records listLenderEntries facilityId=L-1
```

Check **four rows**. The two original $10,000 entries remain in history. The −$10,000 reversal and +$8,000 replacement both point to R2. The balance is $18,000. The links are the proof.

## 5. Deliver C1 again

```
$ cernanto call solutions/loan-notices/desk processDelivery delivery=UPLOAD-C1
$ cernanto call solutions/loan-notices/loan-records listLenderEntries facilityId=L-1
$ cernanto call solutions/loan-notices/notice-history unresolved facility=L-1
```

There should still be four rows. The notices awaiting cash are now **R1 and C1**. Booking an amendment and confirming cash are separate decisions.

### See the borrower's side

This separate borrower account is a read-only example for comparing with Apache Fineract. It cannot authorize a lender booking.

```
$ cernanto call solutions/loan-notices/servicing listLoans externalId=CERN-CLIENT-1
```

## Try your participation terms

Read the share calculation. In its [compiled code](#/agents/solutions/loan-notices/calculation?tab=code), find the check on the original reference. The desk tests show how the calculation is used on a correction.

```
$ cernanto source solutions/loan-notices/calculation
$ cernanto tests solutions/loan-notices/desk
```

Start a separate pilot with a read-only [loan records provider](#/agents/solutions/loan-notices/loan-records?tab=contract) and synthetic notices. Try a change in ownership between two effective dates. Check the original reference and the lender's share before enabling any sandbox booking.

The `solutions/connections/loan-files` draft accepts a loan snapshot and booking CSV together. Try a file with an orphan reversal before trusting the import.

[All ten solutions](../index.md)
