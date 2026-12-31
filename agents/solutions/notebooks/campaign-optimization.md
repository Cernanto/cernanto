# Same spend, 400 different campaigns

Your team wants to wait one more good day before raising an ad budget. Both plans increase budgets for 200 campaigns and spend €100,000. Your director wants to know which campaigns would lose out. Would you approve the change?

Cernanto applies the same budget limits to both plans and shows you the winners by campaign.

**Shift+Enter** runs one cell. Use a fresh **Solutions** workspace with simulated providers. No company login or model needed for the main case. No ad account is connected.

Three calls settle the budget question. If you came for the sold-out matinee, run the first cell once, then [check which ad should stop](#can-a-mistaken-reading-stop-the-wrong-ad).

## 1. Where did the money move?

Start the simulator once. The first result is a **recorded comparison** of two rules applied to the same 1,000 synthetic campaigns. The current rule requires two good days before an increase. The proposed rule requires three.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=start
```

> **Zero shared winners.** Two hundred lose their increase and two hundred others gain one. Open [the 400 changes](data/campaign-changes.csv) or [all campaigns](data/campaign-all.csv). Totals alone hid the difference.

## 2. Who gets the last €12?

Now run the calculation yourself. Two venues already have €200 between them. River has priority and needs another €12. North needs €8. Each increase must fit in full.

```
$ cernanto call solutions/campaign-optimization/replay tryLimit limitMinor:=21200
```

Try one cent less. Which venue wins?

```
$ cernanto call solutions/campaign-optimization/replay tryLimit limitMinor:=21199
```

| Limit   | Winner     | Room left |
| ------- | ---------- | --------: |
| €212.00 | River +€12 |        €0 |
| €211.99 | North +€8  |     €3.99 |

**Read the first lines of Summary.** If River’s full increase won’t fit, the desk can defer it and consider North. The plan doesn’t allow a partial increase.

---

## Can a mistaken reading stop the wrong ad?

If you opened here, [start the simulator](#1-where-did-the-money-move) once and come back to this chapter. Read [the box-office message](data/campaign-BO-17.txt). It says to stop the matinee. The simulated reader picks the evening show.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=wrongReading
$ cernanto call solutions/campaign-optimization/rehearsal run step=inspect
```

**Check the receiving account.** Both shows should still be enabled with **zero** requests applied. The target differed from the instruction.

Now submit [the clarification](data/campaign-BO-18.txt) twice, then inspect the account.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=acceptNotice
$ cernanto call solutions/campaign-optimization/rehearsal run step=acceptNotice
$ cernanto call solutions/campaign-optimization/rehearsal run step=inspect
```

**G14 paused · G19 enabled · one change applied.** The duplicate didn’t pause the evening show. Compare a [temporary hold](data/campaign-BO-19.txt) and a [negation](data/campaign-BO-20.txt) before trying a live reader.

**[Next · Bring a supplier bill through the desk](supplier-invoices.md)**

To use your own numbers, [try a CSV](#compare-two-plans-on-a-csv). To change how the decision works, [compare the two rules](#what-changes-when-we-edit-the-english).

---

## Compare two plans on a CSV

Open [ten daily rows](data/theatre.csv) and the [€7 target](data/theatre-plan.json). Use the same file twice. Only the [second plan](data/theatre-plan-650.json) changes the cost target to €6.50.

```
$ cernanto call solutions/campaign-optimization/export-review preview --file rows=notebooks/data/theatre.csv --file plan=notebooks/data/theatre-plan.json
$ cernanto call solutions/campaign-optimization/export-review preview --file rows=notebooks/data/theatre.csv --file plan=notebooks/data/theatre-plan-650.json
```

**Current €510. Proposed €508, then €504.** Read the lines for Brand Search and New customers. These are daily settings. Ticket sales remain unknown.

To try a synthetic export, keep the same seven columns and supply whole cents and order counts. Use one row per campaign and day with the IDs in the plan. An incomplete day can hold a campaign. Keep credentials, personal data and private purchases out of this workspace.

### What if yesterday’s report was corrected?

The first cell corrects River from 70 orders to 63 on €490 spend. The second uses all 70 orders but gives North priority.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=correctPortfolio
$ cernanto call solutions/campaign-optimization/rehearsal run step=reprioritize
```

North receives €8 both times, for different reasons. River missed the cost target in the first run. In the second, North went first and there wasn’t enough left for River.

---

## Optional · What if the write succeeds and the reply disappears?

Continue after pausing the matinee. Check the two closed days for the evening show. Its current setting is €120. The proposed change to €132 reaches the simulated account, which loses its reply.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=periods
$ cernanto call solutions/campaign-optimization/rehearsal run step=optimize
$ cernanto call solutions/campaign-optimization/rehearsal run step=inspect
```

Resume the same case. Read the account again.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=resumeBudget
$ cernanto call solutions/campaign-optimization/rehearsal run step=inspect
```

**Two changes applied in total.** One pause and one budget change. The account says €132. The desk still reports `observed_unattributed` because the new value alone cannot prove who made the change. A second write would be a guess.

---

## What changes when we edit the English?

Original rule · “If the whole increase does not fit, defer this campaign and consider the next one.”

**STOP** · “If the whole increase does not fit, defer this campaign and all remaining campaigns in this review.”

A €210 limit leaves €10. River needs €12. Check the live decision, then the recorded comparison for the same limit.

```
$ cernanto call solutions/campaign-optimization/replay tryLimit limitMinor:=21000
$ cernanto call solutions/campaign-optimization/rehearsal run step=compareProcedure
```

[The original policy](data/campaign-B.md) considers North next. [STOP](data/campaign-STOP.md) stops after the first deferral. Only the first version spends €8 on North.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=experimentManifest
$ cernanto call solutions/campaign-optimization/rehearsal run step=compareSetting
$ cernanto call solutions/campaign-optimization/rehearsal run step=compareProgram
```

Compare E1 with E2. Changing the target changes both. Requiring [a third qualifying day](data/campaign-E.md) changes E1 only. This is a recorded experiment. It leaves your installed policy intact.

## Inside the decision

Run the €212 check again and open its trace. Look for `increase > room` [in the compiled code](#/agents/solutions/campaign-optimization/policy?tab=code&file=code/index.ts&line=384). The tests distinguish skipping one request from stopping the allocation.

```
$ cernanto call solutions/campaign-optimization/replay tryLimit limitMinor:=21200
$ cernanto trace solutions/campaign-optimization/replay
$ cernanto source solutions/campaign-optimization/policy
$ cernanto compiled solutions/campaign-optimization/policy
$ cernanto tests solutions/campaign-optimization/policy
```

[Map the desk](#/map?agent=solutions/campaign-optimization/desk) · [Review measurements and provider tests](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/campaign-optimization/comparison/RESULTS.md)

---

## Try this with your system

Start with a synthetic budget export. The Google Ads budget connector is a draft. Leave ad changes in the practice account.

Inspect the [contract](#/agents/solutions/campaign-optimization/budget-state?tab=contract) and [current provider](#/agents/solutions/campaign-optimization/budget-state?tab=settings). [Check provider status](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/connections/BINDINGS.md#advertising-campaigns) before [trying a separate pilot](index.md#try-a-pilot).

---

## Try your own document

Try a synthetic instruction that says to keep both shows running. You can also test another budget by attaching a revised practice CSV and plan above.

**Optional model call.** The next cell sends [a box-office note](data/campaign-BO-19.txt) to your [connected assistant](#/settings/assistant). It leaves the simulation’s reader and records unchanged. Use synthetic data only.

<!-- lab manual: asks your model to read this fictional input -->

```
$ cernanto call solutions/campaign-optimization/reader readNotice --file text=notebooks/data/campaign-BO-19.txt
```

Does “hold off on stopping” mean pause? Compare the quotation with the suggested action. The reader cannot change an ad.

## Compare the same rule with a loop

Both agents receive [the same two frozen budgets](data/two-venues.json) with a €211.99 cap. Run the compiled rule first. The second cell uses your model.

```
$ cernanto call solutions/campaign-optimization/policy allocatePool --from notebooks/data/two-venues.json
```

<!-- lab manual: runs a read-only loop with your coding assistant -->

```
$ cernanto call solutions/campaign-optimization/policy-loop allocatePool --from notebooks/data/two-venues.json
```

> **Compare the answers.** Look for River deferred and North up €8, leaving €3.99. No advertising account is connected.

The [original](#/agents/solutions/campaign-optimization/policy?tab=source) runs compiled code. The [loop](#/agents/solutions/campaign-optimization/policy-loop?tab=source) gives the same English to a model at call time.

```diff
- Type: module
+ Type: loop
```

Compare elapsed time on both calls. Check [the loop trace](#/agents/solutions/campaign-optimization/policy-loop?tab=trace) for model usage. Either version can get an answer wrong. One run cannot establish a failure rate.

---

**[Check the two coffee invoices](supplier-invoices.md)** · [All solutions](index.md)
