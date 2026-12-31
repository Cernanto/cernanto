# The bank replied. Can you send the new instruction?

Alder owns 2,500 shares. A client wants to replace an instruction for 1,000 shares with one for 600. If the bank accepts both, the account still has enough shares to cover them. A balance check would miss the duplicate.

Cernanto waits for proof of cancellation and checks the latest signed choice before sending the next order.

**Shift+Enter** runs one cell. Use a fresh **Solutions** workspace with simulated providers. No company login or model needed for the main case.

## 1. Read the bank’s book

```
$ cernanto call solutions/corporate-actions/rehearsal showPosition
```

Find **ELECT-1**. It commits **1,000 shares**. Before you replace it, decide which bank message you would accept as proof it was cancelled.

## 2. Ask to replace it with 600

Open [the issuer’s revised offer](data/offer-2.txt). Cash option C1 now pays **$14**. Select the practice feed, deliver the change to the bank and file the issuer’s letter with the desk.

```
$ cernanto config solutions/corporate-actions/review feed-id=alder
$ cernanto call solutions/corporate-actions/rehearsal publishOffer revision:=2 --file text=notebooks/data/offer-2.txt
```

The owner signs an instruction for **600 shares**. The first cell records that choice. **Review and check** sends it to the desk and simulates the bank’s acknowledgment. Give the bank a few seconds to respond. Are the 600 shares active yet?

```
$ cernanto call solutions/corporate-actions/positions submitChoice event=EV-1 account=AC-1 owner=owner-1 revision:=1 choice="Offer 2 C1 600"
$ cernanto call solutions/corporate-actions/rehearsal reviewAndCheck revision:=2
```

> **Acknowledged · 1,000 still active.** The bank received a message. Sending 600 now would commit 1,600 shares. The desk waits.

---

## 3. While you wait, the client changes their mind

[Offer 3](data/offer-3.txt) raises the cash price to **$14.50**. Record the client’s new choice for **400**, then have the bank confirm the original cancellation. The issuer is on its third offer. This is the client’s second choice.

```
$ cernanto call solutions/corporate-actions/rehearsal publishOffer revision:=3 --file text=notebooks/data/offer-3.txt
$ cernanto call solutions/corporate-actions/positions submitChoice event=EV-1 account=AC-1 owner=owner-1 revision:=2 choice="Offer 3 C1 400"
$ cernanto call solutions/corporate-actions/rehearsal bankReply reply=confirm
```

Look for **confirmed** and **zero active shares**. Then send the latest signed choice through the same desk and check which instruction the bank accepted.

```
$ cernanto call solutions/corporate-actions/rehearsal reviewAndCheck revision:=3
```

| Bank message             | Active shares | What you can do             |
| ------------------------ | ------------: | --------------------------- |
| Acknowledged             |         1,000 | Wait                        |
| Confirmed                |             0 | Send the latest instruction |
| New instruction accepted |           400 | Reconcile with the client   |

**Expect 400 active and 2,100 available.** In **Instructions**, find the cancelled 1,000 and the accepted 400. There should be no order for 600.

**[Next · Check whether a $12,000 repair is chargeable](lease-recovery.md)**

---

## Optional · Audit the sequence

Read the bank’s full history. Expand **Show more** and compare the times of acknowledgement, cancellation and the new instruction.

```
$ cernanto call solutions/corporate-actions/custody-instructions timeline event=EV-1 account=AC-1
```

---

## Optional · What if cash and stock get swapped?

Run the first cell to make the reader swap the two codes on its first attempt. Then run both previews of the issuer’s third offer. Both use an empty account list, so neither can send an instruction.

```
$ cernanto call solutions/shared/controls stageEvent run=alder system=reader record=offer reference=wrong-option action=swap
$ cernanto call solutions/corporate-actions/review reviewOffer event=EV-1 revision:=3 accounts:='[]'
$ cernanto call solutions/corporate-actions/review reviewOffer event=EV-1 revision:=3 accounts:='[]'
$ cernanto call solutions/corporate-actions/rehearsal showPosition
```

**Held true, then false.** Cash is C1 and stock is S1. The bank should still show only 400 active shares.

---

## Inside the decision

A final confirmation must match the event, account and original instruction. An acknowledgement is a different message. Follow [the desk on the map](#/map?agent=solutions/corporate-actions/review) or [open the trace](#/agents/solutions/corporate-actions/review?tab=trace) to check its evidence.

```
$ cernanto source solutions/corporate-actions/messages
```

Look for `const provesInstructionCancelled` [in the compiled code](#/agents/solutions/corporate-actions/messages?tab=code&file=code/index.ts&line=190). The last cell displays the tests.

```
$ cernanto compiled solutions/corporate-actions/messages
$ cernanto tests solutions/corporate-actions/messages
```

---

## Try this with your system

Compare one revised offer with an issuer filing. The EDGAR reader is a draft. Keep custody instructions at the practice bank.

Inspect the [contract](#/agents/solutions/corporate-actions/issuer-filings?tab=contract) and [current provider](#/agents/solutions/corporate-actions/issuer-filings?tab=settings). [Check provider status](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/connections/BINDINGS.md#corporate-actions) before [trying a separate pilot](index.md#try-a-pilot).

---

## Try your own document

Compare the cash and stock codes in [the first amendment](data/offer-2.txt) with [the next revision](data/offer-3.txt). Try a version with a stale event number in a practice copy.

**Optional model call.** The next cell sends the second offer to your [connected assistant](#/settings/assistant). It leaves the simulation’s reader and records unchanged. Use synthetic data only.

The document leaves out the type of event. You may see **information is not available** on an individual question in the trace. Check the final reply above **Raw**. A missing fact should stay unknown.

<!-- lab manual: asks your model to read this fictional input -->

```
$ cernanto call solutions/corporate-actions/reader interpretOfferTerms --file filing=notebooks/data/offer-2.txt
```

Check which option pays $14. No order reaches the bank.

---

**[Review a lease before paying a disputed charge](lease-recovery.md)** · [All solutions](index.md)
