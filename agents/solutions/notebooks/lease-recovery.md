# One word is worth $12,000

Your landlord’s annual statement comes to $100,000. You’ve already paid $60,000 in estimates. Whether you owe $12,000 of the remaining $40,000 depends on how the landlord describes the roof work and what your lease allows.

Cernanto checks the statement against your lease before it can send an objection.

**Shift+Enter** runs one cell. Use a fresh **Solutions** workspace with simulated providers. No company login or model needed for the main case.

## 1. What did the lease allow?

```
$ cernanto call solutions/lease-recovery/evidence getApprovedLeaseRecord lease=L-01 year:=2025
```

Find **Roof repairs** under permitted categories. Expand **Show more** to find **Roof replacement** under excluded categories. Open [the contractor’s description](data/skylights.txt), then ask the work order system what happened to the equipment.

```
$ cernanto call solutions/lease-recovery/evidence getWorkOrder reference=WO-73
```

**WO-73 kept the same serial, R101, and installed zero new units.** Compare this with [an itemized bill for roof repairs](data/repair.txt). The simulated reader calls it a replacement. Which evidence should control?

```
$ cernanto call solutions/lease-recovery/leases uploadStatement reference=FILE-10 --file text=notebooks/data/repair.txt
$ cernanto call solutions/lease-recovery/rehearsal reviewBill --from notebooks/data/file-10.json
```

> **Closed.** The original says “Roof repairs”. The lease permits them. The full $40,000 is allowed despite the mistaken reading.

---

## 2. The landlord writes “Roof work”

Open [the vague statement](data/unclear.txt). File it, ask the desk to review it and check whether a letter went out. The [practice authorization](data/file-unclear.json) lets the desk object only when it has proof.

```
$ cernanto call solutions/lease-recovery/leases uploadStatement reference=FILE-UNCLEAR --file text=notebooks/data/unclear.txt
$ cernanto call solutions/lease-recovery/rehearsal reviewBill --from notebooks/data/file-unclear.json
$ cernanto call solutions/lease-recovery/letter-dispatch findLetter lease=L-01 year:=2025
```

> **Referred.** $28,000 is allowed. The remaining **$12,000 awaits a decision**. Disputed is zero. A `null` letter means nothing was sent.

---

## 3. The landlord writes “Roof replacement”

Open [the new statement](data/replacement.txt). Only the description changed. The first cell makes the mail service accept the letter and lose its reply. Can you prove the desk objected?

```
$ cernanto call solutions/shared/controls stageEvent run=acme system=leases record=L-01 reference=lost-letter action=lose-reply
$ cernanto call solutions/lease-recovery/leases uploadStatement reference=FILE-REPLACE --file text=notebooks/data/replacement.txt
$ cernanto call solutions/lease-recovery/rehearsal reviewBill --from notebooks/data/file-replace.json
$ cernanto call solutions/lease-recovery/letter-dispatch findLetter lease=L-01 year:=2025
```

| Wording          | Allowed | Awaiting decision | Disputed |
| ---------------- | ------: | ----------------: | -------: |
| Roof repairs     | $40,000 |                $0 |       $0 |
| Roof work        | $28,000 |           $12,000 |       $0 |
| Roof replacement | $28,000 |                $0 |  $12,000 |

**Objected** means the desk sent a letter. **Escalated** means proof of delivery is overdue. The [practice deadline](data/file-replace.json) is in the past so you can see this immediately. Keep the letter reference.

## 4. Would a delivery scan be enough?

Play the carrier. Supply just the delivery scan. Check the same bill before adding a signature.

```
$ cernanto call solutions/lease-recovery/rehearsal carrierScan scan=unsigned
$ cernanto call solutions/lease-recovery/rehearsal reviewBill --from notebooks/data/file-replace.json
```

**Delivered true · Signed false.** You still need proof of signature. Add it now and look for the same reference in the final review.

```
$ cernanto call solutions/lease-recovery/rehearsal carrierScan scan=signed
$ cernanto call solutions/lease-recovery/rehearsal reviewBill --from notebooks/data/file-replace.json
```

**Notice Status complete, same letter.** A signature proves the objection arrived. Keep the $12,000 open until the landlord credits the account.

**[Next · Check a records request](medical-record-release.md)**

---

## Optional · Check the carrier’s own records

Match the signature to the letter. Did reviewing the bill again create another reference?

```
$ cernanto call solutions/lease-recovery/carrier-proof getCarrierEvidence dispatchReference=LTR-L-01-S-01-2025
$ cernanto call solutions/lease-recovery/letter-dispatch findLetter lease=L-01 year:=2025
```

---

## Optional · What if the bill never says “repair”?

This time the charge simply quotes [the job description](data/skylights.txt). Run the desk directly. Expand **Show more** to see which work order supports the reading.

```
$ cernanto call solutions/lease-recovery/leases uploadStatement reference=FILE-NARRATIVE --file text=notebooks/data/skylights.txt
$ cernanto call solutions/lease-recovery/desk reviewStatement --from notebooks/data/file-narrative.json
```

**Closed with zero disputed.** Work order WO-73 supports the contractor’s description. The “Roof work” line had no such evidence.

---

## Inside the decision

The lease decides which repairs are allowed. The code compares the work description with permitted repairs before accepting a category. Follow [the desk on the map](#/map?agent=solutions/lease-recovery/desk) or [open the trace](#/agents/solutions/lease-recovery/desk?tab=trace) to check its evidence.

```
$ cernanto source solutions/lease-recovery/calculation
```

Look for `const permit = permits.find` [in the compiled code](#/agents/solutions/lease-recovery/calculation?tab=code&file=code/index.ts&line=187). The last cell displays the tests.

```
$ cernanto compiled solutions/lease-recovery/calculation
$ cernanto tests solutions/lease-recovery/calculation
```

---

## Try this with your system

Check one historical repair against its lease. A company lease service needs an adapter. Leave delivery and the rent ledger simulated.

Inspect the [contract](#/agents/solutions/lease-recovery/evidence?tab=contract) and [current provider](#/agents/solutions/lease-recovery/evidence?tab=settings). [Check provider status](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/connections/BINDINGS.md#lease-recovery) before [trying a separate pilot](index.md#try-a-pilot).

---

## Try your own document

Change the phrase “Roof work” in a synthetic statement. Keep the amount unchanged and compare what the reader infers with what the lease actually permits.

**Optional model call.** The next cell sends the unclear statement to your [connected assistant](#/settings/assistant). It leaves the simulation’s reader and records unchanged. Use synthetic data only.

The document leaves out a cost category. You may see **information is not available** on an individual question in the trace. Check the final reply above **Raw**. A missing fact should stay unknown.

<!-- lab manual: asks your model to read this fictional input -->

```
$ cernanto call solutions/lease-recovery/reader interpretLandlordStatement --file statement=notebooks/data/unclear.txt
```

Would you trust a category without checking the work order?

---

**[Compare two authorized visits](medical-record-release.md)** · [All solutions](index.md)
