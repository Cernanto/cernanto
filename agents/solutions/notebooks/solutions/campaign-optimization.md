# Both rules raise 200 campaigns. Did any campaign win twice?

Yesterday you had 1,000 campaigns. A growth lead proposes one more good day before raising a budget. Both versions increase 200 settings, lower 200 and leave the total at €100,000. Would you approve the change?

Use a fresh [Solutions workspace](../index.md). The campaigns are synthetic. The first result is a saved comparison of two compiled policies. The second is yours to change. No advertising account is connected.

Read the [English policy](#/agents/solutions/campaign-optimization/policy?tab=source), try [replay](#/agents/solutions/campaign-optimization/replay?tab=calls) or follow a decision through the [desk](#/agents/solutions/campaign-optimization/desk?tab=trace).

[Try your own amount](#who-gets-the-last-12) · [Stop the wrong ad](#can-a-mistaken-reading-stop-the-wrong-ad) · [Use my warehouse](#what-would-this-have-done-with-your-campaigns) · [Change a provider or lose the model](data/campaign-checks.md)

## Who moved when the total stayed the same?

The target is €7 per order. B checks the last two complete days. E checks three. Only the increase rule changed. Predict the overlap, then press **Shift+Enter**.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=start
```

[Changed campaigns](data/campaign-changes.csv) · [All 1,000](data/campaign-all.csv) · [Both versions and their tests](data/campaign-evidence.md)

C0002 qualified both times. The older day disqualified C0000 and other campaigns ahead of it. The plan had room for C0002. That changes who receives money. It cannot predict ticket sales.

## Who gets the last €12?

Two venues have €200 assigned. River has priority and needs €12. North needs €8. The plan accepts only whole increases.

```
$ cernanto call solutions/campaign-optimization/replay tryLimit limitMinor:=21200
```

**Try one cent less.** Change `21200` to `21199` in that cell. The number is the combined limit in cents. Predict the winner, then run the cell again. Try a limit of your own. Did reversing the rows change the answer?

Match the submitted value and call ID to the [replay calls](#/agents/solutions/campaign-optimization/replay?tab=calls). The trace command opens the latest call. If someone else has run one since, choose your original ID.

```
$ cernanto trace solutions/campaign-optimization/replay
```

Find the sentence that says what happens when an increase will not fit.

```
$ cernanto source solutions/campaign-optimization/policy
```

Find the comparison with remaining room in the generated implementation.

```
$ cernanto compiled solutions/campaign-optimization/policy
```

Which test distinguishes “skip this campaign” from “stop allocating”?

```
$ cernanto tests solutions/campaign-optimization/policy
```

**You can stop here.** Explain why C0002 gained room and what happened to North when River missed by one cent. You have the English, generated code, tests and your own call.

[Change the English](#what-changes-when-we-edit-the-english) · [Recover a lost reply](#what-if-the-write-succeeds-and-the-reply-disappears) · [Try a mobile export](#what-would-this-have-done-with-your-campaigns)

## What if yesterday’s conversions were corrected?

Start again from the frozen €212 plan. The ledger corrects River’s latest order count from 70 to 63. Spend is still €490.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=correctPortfolio
```

Now restore all 70 orders. Change only the priority, putting North first.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=reprioritize
```

North receives €8 both times. River first misses the target, then runs out of room. Compare the reason and the revision.

## Can a mistaken reading stop the wrong ad?

Run the first cell if you jumped here. In Lantern Theatre’s simulated account, [the notice](data/campaign-BO-17.txt) says to stop the matinee. A scripted reader picks the evening show.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=wrongReading
```

Inspect the recipient. Did any request arrive?

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=inspect
```

Now use [the clarification](data/campaign-BO-18.txt). Submit it twice.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=acceptNotice
$ cernanto call solutions/campaign-optimization/rehearsal run step=acceptNotice
```

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=inspect
```

G14 should be paused and G19 enabled. The receipt log should show one arrival and one change. Inspect the [desk’s call](#/agents/solutions/campaign-optimization/desk?tab=trace) and the [original check](#/agents/solutions/campaign-optimization/policy?tab=code). [Two of the policy’s tests](data/campaign-B.md) close both performances, so availability alone cannot catch a wrong reading.

Neither a [temporary hold](data/campaign-BO-19.txt) nor a [negated request](data/campaign-BO-20.txt) can stop an ad.

## Can AI find a reason to reconsider the policy?

A late report already has an incident. Check which day the audit excludes.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=knownDelay
```

Another report shows a shift at checkout. Which evidence is missing?

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=unexplained
```

Read the four notes before opening the recorded exercise.

- **P17, 7 October.** Student preview pricing planned for NL and BE.
- **P18, 8 October.** Cancel P17 before opening. Keep both prices.
- **R42, 8 October.** New checkout in both markets.
- **T06, 9 October.** Two hours of NL attribution events missing. The ticket ledger is intact.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=reviewNotes
```

This is a scripted illustration. The cancellation rules out the planned promotion. Timing alone cannot establish that checkout caused the change. Without the cancellation, scheduling still gives no proof it ran. What would you test in comparable weeks?

## What changes when we edit the English?

River needs €12. North needs €8. The €210 limit leaves €10. Run the current rule.

```
$ cernanto call solutions/campaign-optimization/replay tryLimit limitMinor:=21000
```

Now compare the saved procedures. Both inputs below are fixed at €210, regardless of your earlier edits.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=compareProcedure
```

[Baseline](data/campaign-B.md) considers the next campaign. [STOP](data/campaign-STOP.md) defers every remaining campaign. If you changed the live limit, restore `21000` and check the same input before drawing a conclusion. At €212 both procedures would fund River.

Open the frozen experiment. D changes only the target. E changes only the number of qualifying days.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=experimentManifest
$ cernanto call solutions/campaign-optimization/rehearsal run step=compareSetting
$ cernanto call solutions/campaign-optimization/rehearsal run step=compareProgram
```

Compare E1 with E2. Open [the three-day version](data/campaign-E.md). Which change requires compiling the procedure? This comparison does not deploy a new rule.

## What if the write succeeds and the reply disappears?

First [pause the matinee](#can-a-mistaken-reading-stop-the-wrong-ad) through the second inspection. Start with the evening setting at €120 and no prior budget attempt. To resume an existing attempt, skip to the inspection below.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=periods
```

Check the two closed days and the allowance. Pausing a campaign did not release its €80. The next call applies €132 in the simulated account and deliberately loses the acknowledgment.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=optimize
```

Inspect the receiving account, resume the original case and inspect again.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=inspect
$ cernanto call solutions/campaign-optimization/rehearsal run step=resumeBudget
$ cernanto call solutions/campaign-optimization/rehearsal run step=inspect
```

Look for **one** budget request in addition to the pause. The recipient changed. A matching observed value on its own cannot tell the desk who changed it. The unresolved exposure stays reserved. See the [executor](#/agents/solutions/campaign-optimization/executor?tab=trace).

For the late-approval exercise in a development checkout, try `node solutions/play.mjs 11 --late-approval`. A €138 revision supersedes a €150 request before the original replies arrive.

## What would this have done with your campaigns?

After the opening cell you can jump here directly. The last cell is a synthetic mobile acquisition replay. Inspect which install cohorts have a full seven days of evidence.

```
$ cernanto call solutions/campaign-optimization/rehearsal run step=mobileCohorts
```

Two mature cohorts support €110 from €100. An unknown market stays on hold. Keep your warehouse. Export the last completed day and its qualifying history. Compare your own decisions locally before connecting a sender.

[Local replay and mapping guide](data/campaign-local.md) · [All solutions](../index.md)
