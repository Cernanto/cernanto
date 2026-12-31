# Two signatures for the same $3,000

It’s Friday and Riverbend’s foreman wants two time tickets corrected before payroll closes. Twenty extra hours at $150 would use the last $3,000 on the order. Both signatures are real. Which one can you accept?

Open [the foreman’s correction](data/north.txt). Check the crew and shift before you look at the amount.

Cernanto checks the crew and shift against the signed record before it can change the tickets.

**Shift+Enter** runs one cell. Use a fresh **Solutions** workspace with simulated providers. No company login or model needed for the main case.

## 1. Find the signature that belongs to North

```
$ cernanto call solutions/contractor-acceptance/work-acceptance showApprovals
$ cernanto call solutions/contractor-acceptance/ticket-total currentWork order=PO-1045
```

| Approval | Crew  | Shift | Extra hours |
| -------- | ----- | ----- | ----------: |
| N17      | North | S-1   |          20 |
| S17      | South | S-3   |          20 |

**WT-1 and WT-2 already cost $8,000.** Your correction replaces those two tickets. It should add only the difference.

## 2. Let the reader pick South

The first cell makes the reader choose the wrong approval. Run **Review correction** once. The reader interprets the signed sheet, and the desk checks that interpretation against the original.

```
$ cernanto call solutions/shared/controls stageEvent run=acme system=ticket-reader record=North reference=wrong-crew action=swap
$ cernanto call solutions/contractor-acceptance/desk reviewCorrection reference=RB-wrong --file submission=notebooks/data/north.txt --file originalText=notebooks/data/north.txt
$ cernanto call solutions/contractor-acceptance/ticket-total currentWork order=PO-1045
```

> **Referred.** Look for the approval conflict. Neither original ticket should be replaced while the signature is in doubt.

---

## 3. What if the site accepted the work but the reply was lost?

This time the reader uses N17. Run the first cell to tell the simulated site to save the change and drop the response. When you submit the correction in the next cell, expect a red **request timed out** inside the trace. Did the site save anything before the timeout? Read the active total below the decision.

```
$ cernanto call solutions/shared/controls stageEvent run=acme system=work-orders record=PO-1045 reference=drop-after-commit action=lost-reply
$ cernanto call solutions/contractor-acceptance/desk reviewCorrection reference=RB-1 --file submission=notebooks/data/north.txt --file originalText=notebooks/data/north.txt
$ cernanto call solutions/contractor-acceptance/ticket-total currentWork order=PO-1045
```

**Active Total should rise from $8,000 to $11,000.** Check which two tickets were replaced. Save both acceptance references so you can compare them when you resend the correction.

## 4. The foreman resends the correction

Only the submission reference changes. If the site accepted this as new work, the company would owe another $3,000.

```
$ cernanto call solutions/contractor-acceptance/desk reviewCorrection reference=RB-renamed --file submission=notebooks/data/north.txt --file originalText=notebooks/data/north.txt
$ cernanto call solutions/contractor-acceptance/ticket-total currentWork order=PO-1045
```

**Same acceptance references, same two active tickets.** The site still owes $11,000. It has already counted the extra $3,000 once.

**[Next · A retailer withheld $12,000](customer-deductions.md)**

---

## Inside the decision

Inspect the original register. Expand **Show more** to find each ticket’s replacement and follow the two references back to their approvals.

```
$ cernanto call solutions/contractor-acceptance/work-acceptance showTickets order=PO-1045
```

The premium needs approval for the same exception, crew, category and shift. Attendance limits possible hours. The signed record establishes the payable hours. Follow [the desk on the map](#/map?agent=solutions/contractor-acceptance/desk) or [open the trace](#/agents/solutions/contractor-acceptance/desk?tab=trace) to check its evidence.

```
$ cernanto source solutions/contractor-acceptance/assessment
```

Look for `const expected =` [in the compiled code](#/agents/solutions/contractor-acceptance/assessment?tab=code&file=code/index.ts&line=124). The last cell displays the tests.

```
$ cernanto compiled solutions/contractor-acceptance/assessment
$ cernanto tests solutions/contractor-acceptance/assessment
```

---

## Try this with your system

Try one historical timesheet. The shift import is a draft. Keep work acceptance and payroll simulated.

Inspect the [contract](#/agents/solutions/contractor-acceptance/signed-shifts?tab=contract) and [current provider](#/agents/solutions/contractor-acceptance/signed-shifts?tab=settings). [Check provider status](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/connections/BINDINGS.md#contractor-acceptance) before [trying a separate pilot](index.md#try-a-pilot).

---

## Try your own document

Use [the North sheet](data/north.txt) as a template. In a practice copy, change one signature to S17. Compare the reader’s proposal with the signed hours before considering a payment.

**Optional model call.** The next cell sends the signed correction to your [connected assistant](#/settings/assistant). It leaves the simulation’s reader and records unchanged. Use synthetic data only.

<!-- lab manual: asks your model to read this fictional input -->

```
$ cernanto call solutions/contractor-acceptance/reader interpretSubmission --file submission=notebooks/data/north.txt
```

Check the crew, shift, hours and approval against the signed original.

---

**[Review a deduction against signed deliveries](customer-deductions.md)** · [All solutions](index.md)
