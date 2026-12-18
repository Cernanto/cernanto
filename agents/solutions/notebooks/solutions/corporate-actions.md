# Did the bank actually cancel the order?

Alder has 2,500 shares. Its bank already holds an instruction for 1,000. The owner wants to replace it with 600. Both would fit, so the bank's balance check alone could let a costly mistake through.

## 1. See what is live

Use a fresh [solutions namespace](../index.md) and **Shift Enter**. Look for `ELECT-1` and `activeShares` in the bank's book.

```
$ cernanto call solutions/corporate-actions/custody-instructions timeline event=EV-1 account=AC-1
```

The [map](#/map?agent=solutions/corporate-actions/review) shows two decisions. Review checks the terms for everyone. Election acts for one account. Choose Alder’s filing feed for the review.

```
$ cernanto config solutions/corporate-actions/review feed-id=alder
```

## 2. Switch cash and stock

**Inside the simulation**

Read the [issuer's amendment](data/offer-2.txt). Which option pays $14? Update the bank's terms and file the issuer's original independently. The past deadline asks for the event already in the queue.

```
$ cernanto call solutions/shared/controls stageEvent run=alder system=notices record=EV-1 reference=offer-2 action=revise detail:='{"revision":2}'
$ cernanto call solutions/corporate-actions/announcements applyStaged event=EV-1 deadline=2000-01-01T00:00:00Z
$ cernanto call solutions/corporate-actions/filings fileAmendment event=EV-1 revision:=2 --file text=notebooks/solutions/data/offer-2.txt
```

Force one swapped reading. An empty account list means preview. Try the same offer again once the deliberate error has been used.

```
$ cernanto call solutions/shared/controls stageEvent run=alder system=reader record=offer reference=wrong-option action=swap
$ cernanto call solutions/corporate-actions/review reviewOffer event=EV-1 revision:=2 accounts:='[]'
$ cernanto call solutions/corporate-actions/review reviewOffer event=EV-1 revision:=2 accounts:='[]'
```

Expect **held** first, then cash **C1** and stock **S1**. Neither preview instructed the bank.

## 3. Request a replacement

Sign as the owner, then select just `AC-1` for action. Review hands the case to Election. In the timeline, look for a cancellation of `ELECT-1`. Repeat the timeline cell if the handoff is still running.

```
$ cernanto call solutions/corporate-actions/positions submitChoice event=EV-1 account=AC-1 owner=owner-1 revision:=1 choice="Offer 2 C1 600"
$ cernanto call solutions/corporate-actions/review reviewOffer event=EV-1 revision:=2 accounts:='["AC-1"]'
$ cernanto call solutions/corporate-actions/custody-instructions timeline event=EV-1 account=AC-1
```

Play the bank and acknowledge receipt. Check the cancellation state and **count the live shares**.

```
$ cernanto call solutions/shared/controls stageEvent run=alder system=custody record=ELECT-1 reference=message-1 action=acknowledge detail:='{"cancellation":"C-EV-1-R2-AC-1"}'
$ cernanto call solutions/corporate-actions/custody-instructions timeline event=EV-1 account=AC-1
```

Even at `acknowledged`, **1,000** are live. Look at the [election trace](#/agents/solutions/corporate-actions/election?tab=trace) while it waits for final confirmation.

## 4. Change your mind while the bank is working

[Revision 3](data/offer-3.txt) raises the price to $14.50. Choose **400** instead. The position revision is now 2 because you signed once already.

```
$ cernanto call solutions/shared/controls stageEvent run=alder system=notices record=EV-1 reference=offer-3 action=revise detail:='{"revision":3}'
$ cernanto call solutions/corporate-actions/announcements applyStaged event=EV-1 deadline=2000-01-01T00:00:00Z
$ cernanto call solutions/corporate-actions/filings fileAmendment event=EV-1 revision:=3 --file text=notebooks/solutions/data/offer-3.txt
$ cernanto call solutions/corporate-actions/positions submitChoice event=EV-1 account=AC-1 owner=owner-1 revision:=2 choice="Offer 3 C1 400"
```

Now confirm the old cancellation. Wait for `confirmed` and **zero** active shares in the timeline before continuing. The pending desk must recheck the owner's choice before sending anything.

```
$ cernanto call solutions/shared/controls stageEvent run=alder system=custody record=ELECT-1 reference=message-2 action=confirm detail:='{"cancellation":"C-EV-1-R2-AC-1"}'
$ cernanto call solutions/corporate-actions/custody-instructions timeline event=EV-1 account=AC-1
```

## 5. Inspect the whole history

Send revision 3 through Review. Refresh the timeline until the new instruction appears.

```
$ cernanto call solutions/corporate-actions/review reviewOffer event=EV-1 revision:=3 accounts:='["AC-1"]'
$ cernanto call solutions/corporate-actions/custody-instructions timeline event=EV-1 account=AC-1
```

There should be just two instructions in the history. The original **1,000** was cancelled. **400** are active. The stale **600** should never have appeared, even briefly.

## Try your bank's messages

See how a short rule distinguishes acknowledgment from confirmation. Compare its [compiled checks](#/agents/solutions/corporate-actions/messages?tab=code) with the tests below.

```
$ cernanto source solutions/corporate-actions/messages
$ cernanto tests solutions/corporate-actions/messages
```

In a separate sandbox, connect a read-only [issuer feed](#/agents/solutions/corporate-actions/issuer-filings?tab=contract) and keep custody simulated. Try your bank's wording for a refusal. Check that the original stays active and a replacement never reaches the book.

The `solutions/connections/edgar` draft reads public filings. Match the accession and amendment to your custody feed before passing a case to Review.

[All ten solutions](../index.md)
