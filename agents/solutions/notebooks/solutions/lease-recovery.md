# One word is worth $12,000

A tenant receives a $100,000 statement. It includes a $12,000 roof charge. A reader calls it a replacement. Check what the lease allows and what the crew did before sending an objection.

## 1. Read the contract and the job

In a fresh [solutions namespace](../index.md), use **Shift Enter**. Find the permitted and excluded categories for L-01. Then open [the first statement](data/skylights.txt).

```
$ cernanto call solutions/lease-recovery/evidence getApprovedLeaseRecord lease=L-01 year:=2025
$ cernanto call solutions/lease-recovery/evidence getWorkOrder reference=WO-73
```

The statement says “Sealed leaks around the existing skylights.” The lease allows repairs. Look at the asset, the two serial numbers and the number of units installed. **R101 stayed in place.**

## 2. Check a description without a category

Follow [the map](#/map?agent=solutions/lease-recovery/desk) from calculation to dispatch. The proof deadline below is deliberately in the past so you can see missing delivery evidence immediately. The lease still allows an objection.

**Inside the simulation**

Upload the original. The reader proposes a repair. The completed work order supports that reading.

```
$ cernanto call solutions/lease-recovery/leases uploadStatement reference=FILE-NARRATIVE --file text=notebooks/solutions/data/skylights.txt
$ cernanto call solutions/lease-recovery/desk reviewStatement statementReference=FILE-NARRATIVE lease=L-01 tenant=Acme year:=2025 proofDeadline=2000-01-01T00:00:00Z authorized:=true
```

Expect **closed** with zero disputed. Now see what happens when the reader is confidently wrong.

## 3. Keep the total and change the evidence

[The repair bill](data/repair.txt) says “Roof repairs.” The scripted reader calls it a replacement. Read the script, then check which wording wins.

```
$ cernanto source solutions/lease-recovery/scripted-reader
$ cernanto call solutions/lease-recovery/leases uploadStatement reference=FILE-10 --file text=notebooks/solutions/data/repair.txt
$ cernanto call solutions/lease-recovery/desk reviewStatement statementReference=FILE-10 lease=L-01 tenant=Acme year:=2025 proofDeadline=2000-01-01T00:00:00Z authorized:=true
```

**Closed** again. The literal label is permitted. Try [a vaguer bill](data/unclear.txt) that says only “Roof work,” with no work order.

```
$ cernanto call solutions/lease-recovery/leases uploadStatement reference=FILE-UNCLEAR --file text=notebooks/solutions/data/unclear.txt
$ cernanto call solutions/lease-recovery/desk reviewStatement statementReference=FILE-UNCLEAR lease=L-01 tenant=Acme year:=2025 proofDeadline=2000-01-01T00:00:00Z authorized:=true
$ cernanto call solutions/lease-recovery/letter-dispatch findLetter lease=L-01 year:=2025
```

This one should be **referred**. There should still be no letter. Inspect the [desk trace](#/agents/solutions/lease-recovery/desk?tab=trace) to see which evidence was missing.

## 4. Lose the reply to a real objection

[The final bill](data/replacement.txt) explicitly charges for replacement. Ask the lease system to dispatch the letter and lose the reply. Can the desk recover the letter's reference?

```
$ cernanto call solutions/shared/controls stageEvent run=acme system=leases record=L-01 reference=lost-letter action=lose-reply
$ cernanto call solutions/lease-recovery/leases uploadStatement reference=FILE-REPLACE --file text=notebooks/solutions/data/replacement.txt
$ cernanto call solutions/lease-recovery/desk reviewStatement statementReference=FILE-REPLACE lease=L-01 tenant=Acme year:=2025 proofDeadline=2000-01-01T00:00:00Z authorized:=true
$ cernanto call solutions/lease-recovery/letter-dispatch findLetter lease=L-01 year:=2025
```

Look for **$12,000 disputed**, a dispatch reference and **escalated**. A letter went out. Its required signature is missing. The $12,000 is still outstanding.

## 5. Prove delivery in two stages

Send mailing and delivery scans for the letter. Check the carrier before supplying the signature.

```
$ cernanto call solutions/shared/controls stageEvent run=acme system=notices record=LTR-L-01-S-01-2025 reference=carrier-mailing action=mailing
$ cernanto call solutions/shared/controls stageEvent run=acme system=notices record=LTR-L-01-S-01-2025 reference=carrier-delivery action=delivery
$ cernanto call solutions/lease-recovery/carrier-proof getCarrierEvidence dispatchReference=LTR-L-01-S-01-2025
```

Now add the signature. Check the same statement and compare the dispatch reference with the first one.

```
$ cernanto call solutions/shared/controls stageEvent run=acme system=notices record=LTR-L-01-S-01-2025 reference=carrier-signature action=signature
$ cernanto call solutions/lease-recovery/carrier-proof getCarrierEvidence dispatchReference=LTR-L-01-S-01-2025
$ cernanto call solutions/lease-recovery/desk reviewStatement statementReference=FILE-REPLACE lease=L-01 tenant=Acme year:=2025 proofDeadline=2000-01-01T00:00:00Z authorized:=true
$ cernanto call solutions/lease-recovery/letter-dispatch findLetter lease=L-01 year:=2025
```

Expect **complete** for notice evidence and the **same letter**. An actual credit in the ledger would be needed to count a recovery.

## Try your own lease

Read how the calculation handles excluded costs and how the notice tests handle a lost reply.

```
$ cernanto source solutions/lease-recovery/calculation
$ cernanto tests solutions/lease-recovery/notice
```

In a separate pilot, bring in a read-only lease and work order through the [evidence contract](#/agents/solutions/lease-recovery/evidence?tab=contract). Keep dispatch simulated. Change the approved cap, inspect the [compiled calculation](#/agents/solutions/lease-recovery/calculation?tab=code) and check the result against one statement your team already settled.

The `solutions/connections/business-central-rent` draft reads applied estimates and credits through the [rent ledger](#/agents/solutions/shared/rent-ledger?tab=contract). Match one landlord credit to the exact site and year.

[All ten solutions](../index.md)
