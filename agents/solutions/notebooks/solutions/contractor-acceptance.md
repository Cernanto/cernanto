# Two real approvals for the same $3,000

Riverbend wants to replace two signed tickets for Crew North. Two approvals each cover 20 extra hours that week. Both approvals would make the numbers balance. Only one belongs on this bill.

## 1. Check the signatures

Start in a fresh [solutions namespace](../index.md). Use **Shift Enter**. Open the [correction](data/north.txt), then check the two tickets and find `N17` and `S17` among the approvals.

```
$ cernanto call solutions/contractor-acceptance/work-acceptance showTickets order=PO-1045
$ cernanto call solutions/contractor-acceptance/work-acceptance showApprovals
```

The tickets already account for **$8,000**. The letter names **N17** on shift S-1. S17 belongs to South, on a different shift.

## 2. Give the reader the wrong approval

The [map](#/map?agent=solutions/contractor-acceptance/desk) shows how the desk can check a contractor's correction against signed shifts and the site's gate records.

**Inside the simulation**

Swap in the genuine South approval once. Give the desk the same sheet as its submission and as the original text it can check independently.

```
$ cernanto call solutions/shared/controls stageEvent run=acme system=ticket-reader record=North reference=wrong-crew action=swap
$ cernanto call solutions/contractor-acceptance/desk reviewCorrection reference=RB-wrong --file submission=notebooks/solutions/data/north.txt --file originalText=notebooks/solutions/data/north.txt
$ cernanto call solutions/contractor-acceptance/work-acceptance showTickets order=PO-1045
```

Expect **referred**. Check the [trace](#/agents/solutions/contractor-acceptance/desk?tab=trace) for the discrepancy. **WT-1 and WT-2 should still be active.** Replacing even one would leave the books half corrected.

## 3. Let the correction succeed in silence

This time the reading is right. Ask the work order system to replace the tickets and lose the reply. How much more should the company owe?

```
$ cernanto call solutions/shared/controls stageEvent run=acme system=work-orders record=PO-1045 reference=drop-after-commit action=lost-reply
$ cernanto call solutions/contractor-acceptance/desk reviewCorrection reference=RB-1 --file submission=notebooks/solutions/data/north.txt --file originalText=notebooks/solutions/data/north.txt
$ cernanto call solutions/contractor-acceptance/work-acceptance showTickets order=PO-1045
```

Look for **accepted**. Count only active tickets. They total $11,000 (`1100000` cents). The two old tickets were replaced. The increase is **$3,000**, exactly the 20 extra hours at $150.

## 4. Resend it under another name

The contractor didn't see a reply either. Change the submission reference and send the exact same work.

```
$ cernanto call solutions/contractor-acceptance/desk reviewCorrection reference=RB-renamed --file submission=notebooks/solutions/data/north.txt --file originalText=notebooks/solutions/data/north.txt
$ cernanto call solutions/contractor-acceptance/work-acceptance showTickets order=PO-1045
```

Compare the active ticket IDs across both results. The work has only been accepted once, even though the incoming references differ.

## Try your own shift rules

Read the English assessment, then find how the [compiled check](#/agents/solutions/contractor-acceptance/assessment?tab=code) treats time inside the gate. It limits possible hours. A signed shift establishes payable hours.

```
$ cernanto source solutions/contractor-acceptance/assessment
$ cernanto compiled solutions/contractor-acceptance/assessment
$ cernanto tests solutions/contractor-acceptance/assessment
```

In a separate pilot, connect a read-only export through the [signed shifts contract](#/agents/solutions/contractor-acceptance/signed-shifts?tab=contract). Keep work orders simulated. Change a premium rate for one date and repeat this two-crew test across the rate change.

The `solutions/connections/shift-import` draft is a starting point for a signed shift export.

[All ten solutions](../index.md)
