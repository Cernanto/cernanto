# The refund that went through in silence

Mira returned two items from a single €74 charge. Which one does she want refunded? If the bank processes the payment but the shop never gets the reply, should you try again?

Cernanto asks Mira to identify the item, then checks the bank receipt before it can pay again.

**Shift+Enter** runs one cell. Use a fresh **Solutions** workspace with simulated providers. No company login or model needed for the main case.

## 1. Which item does she mean?

Read [Mira’s note](data/buyer.txt). Then run the reader. We deliberately gave it a plausible wrong answer.

```
$ cernanto call solutions/returns-and-warranty/interfaces/question readBuyerQuestion --file message=notebooks/data/buyer.txt
```

| Return | Item   | Price | Inspection |
| ------ | ------ | ----: | ---------- |
| 41     | Shoes  |   €20 | Passed     |
| 42     | Jacket |   €15 | Passed     |

**The reader picked 42.** The card balance would cover either return. You still need to know which item Mira meant. Before continuing, check that the payment provider below is `simulation/payments`.

```
$ cernanto config solutions/returns-and-warranty/interfaces/refund-operations default
```

## 2. What if the bank goes quiet?

The first cell delivers the message. The next two set up the simulated bank. The next payment will succeed, but the reply will be lost and the receipt lookup will be offline. No money moves yet.

```
$ cernanto call solutions/returns-and-warranty/simulation/crm receiveMessage customer=mira ticket=T-7100 reference=shoes --file text=notebooks/data/buyer.txt
$ cernanto call solutions/returns-and-warranty/simulation/controls stageEvent run=acme system=payments record=pay_9100 reference=lost-41 action=lost-reply
$ cernanto call solutions/returns-and-warranty/simulation/controls stageEvent run=acme system=payments record=pay_9100 reference=hidden-41 action=hide-lookup
```

## 3. Which return does Mira want?

Check that the bank shows **zero** refunded. The next cell replays the conversation. The simulator waits for Care’s question in Mira’s mailbox before answering it. Run one cell at a time. No one needs to type a reply.

```
$ cernanto call solutions/returns-and-warranty/interfaces/refund-operations showPayment payment=pay_9100
$ cernanto call solutions/returns-and-warranty/simulation/conversation replayConversation
```

**Mira names return 41.** Look for the clarification and the shop’s reply in **Buyer outbox**. The shop says pending. Would you send the refund again?

```
$ cernanto call solutions/returns-and-warranty/simulation/messages buyerOutbox
$ cernanto call solutions/returns-and-warranty/payment-check compareReceipts payment=pay_9100 unitId=A-1100-1
```

> **One €20 refund · shop pending.** You can see both systems. The shop cannot yet confirm the receipt for this operation.

---

## 4. Find the missing receipt

Let the bank’s duplicate protection expire and restore receipt lookup. Then ask for a status update. Care needs to find the original payment because the bank might now accept a second refund.

```
$ cernanto call solutions/returns-and-warranty/simulation/controls stageEvent run=acme system=payments record=pay_9100 reference=expired-41 action=expire-key
$ cernanto call solutions/returns-and-warranty/simulation/controls stageEvent run=acme system=payments record=pay_9100 reference=visible-41 action=restore-lookup
$ cernanto call solutions/returns-and-warranty/simulation/crm receiveMessage customer=mira ticket=T-7100 reference=check text="Where is my refund for return 41?"
$ cernanto call solutions/returns-and-warranty/care handleMessage messageRef=check
$ cernanto call solutions/returns-and-warranty/payment-check compareReceipts payment=pay_9100 unitId=A-1100-1
```

**Read Matched.** Both receipts should agree. Expect **completed**, one €20 refund and €54 available. The jacket is still untouched.

**[Next · Can two genuine signatures authorize the wrong bill?](contractor-acceptance.md)**

---

## Optional · Two agents press Refund

A different buyer returned the cheaper of two identical items. [Both requests](data/both-requests.json) name return 44. The first unit cost €30 and the second €24.

If you prefer to inspect the code, skip to [Inside the decision](#inside-the-decision).

Run the table first. Keep an eye on **Active in** when you start both requests. Check the receipts afterward to see how many payments went out.

```
$ cernanto ls solutions/returns-and-warranty/returns
```

This is a timed stress test. Find **Release pause** before you start.

1. Run the pause cell.
2. Start both refund calls in order. Leave them running.
3. Within **30 seconds**, run **Release pause** so both requests can finish.

```
$ cernanto call solutions/returns-and-warranty/simulation/controls armPause run=acme name=reserve-A-1101-2
$ cernanto call solutions/returns-and-warranty/returns resolveReturn --from notebooks/data/both-requests.json &
$ cernanto call solutions/returns-and-warranty/returns resolveReturn --from notebooks/data/both-requests.json &
$ cernanto call solutions/returns-and-warranty/simulation/controls releasePause run=acme name=reserve-A-1101-2
$ # first copy
$ # second copy
$ cernanto call solutions/returns-and-warranty/payment-check compareReceipts payment=pay_9101 unitId=A-1101-2
$ cernanto call solutions/returns-and-warranty/interfaces/retail-returns getReservation unitId=A-1101-1
```

**One €24 payment** should cover the second unit. The final lookup for the first unit should be empty.

## Optional · Crash after the payment

Mira now explicitly requests [the jacket](data/jacket.json). Use a quiet simulation. Crashing Returns also interrupts other calls to it. Locate the release cell before starting.

1. Arm the pause and start the refund. Wait for the check to show **3,500 cents** on the charge and **pending** for the jacket. Repeat only the check if needed.
2. Expire the retry key and read the charge to apply the change.
3. Run **Crash** yourself. Release the pause within **90 seconds**, even if you missed the crash. Let the original request finish.

```
$ cernanto call solutions/returns-and-warranty/simulation/controls armPause run=acme name=receipt-A-1100-2
$ cernanto call solutions/returns-and-warranty/returns resolveReturn --from notebooks/data/jacket.json &
$ cernanto call solutions/returns-and-warranty/payment-check compareReceipts payment=pay_9100 unitId=A-1100-2
$ cernanto call solutions/returns-and-warranty/simulation/controls stageEvent run=acme system=payments record=pay_9100 reference=expired-42 action=expire-key
$ cernanto call solutions/returns-and-warranty/interfaces/refund-operations showPayment payment=pay_9100
$ cernanto crash solutions/returns-and-warranty/returns
$ cernanto call solutions/returns-and-warranty/simulation/controls releasePause run=acme name=receipt-A-1100-2
$ # the original refund completes
$ cernanto call solutions/returns-and-warranty/payment-check compareReceipts payment=pay_9100 unitId=A-1100-2
```

**Two refunds in total, €39 still available.** Check the crash cell for the replacement process. In [payment calls](#/agents/solutions/returns-and-warranty/simulation/payments?tab=calls), count one request for the jacket. Recovery resumed the original call. Sending another command would start a new one.

---

## Inside the decision

This shop deliberately accepts a narrow confirmation phrase. Care can ask for clarification. Only Returns can reserve the unit and request payment. Follow [the desk on the map](#/map?agent=solutions/returns-and-warranty/care) or [open the trace](#/agents/solutions/returns-and-warranty/care?tab=trace) to check its evidence.

```
$ cernanto source solutions/returns-and-warranty/authorization
```

Look for `const EXACT =` [in the compiled code](#/agents/solutions/returns-and-warranty/authorization?tab=code&file=code/index.ts&line=23). The last cell displays the tests.

```
$ cernanto compiled solutions/returns-and-warranty/authorization
$ cernanto tests solutions/returns-and-warranty/authorization
```

---

## Try this with your system

Match a historical payment receipt first. The Shopify and Stripe refund connectors are drafts. Keep the practice bank selected.

Inspect the [contract](#/agents/solutions/returns-and-warranty/interfaces/refund-operations?tab=contract) and [current provider](#/agents/solutions/returns-and-warranty/interfaces/refund-operations?tab=settings). [Check provider status](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/connections/BINDINGS.md#returns-and-warranty) before [trying a separate pilot](index.md#try-a-pilot).

---

## Try your own document

Try a message like “Please do not refund return 41.” in a copy of the buyer note. Compare the reader’s suggestion with the exact rule below. An uncertain payment needs a receipt for the same operation.

**Optional model call.** The next cell sends Mira’s message to your [connected assistant](#/settings/assistant). It leaves the simulation’s reader and records unchanged. Use synthetic data only.

The document leaves out a return number. You may see **information is not available** on an individual question in the trace. Check the final reply above **Raw**. A missing fact should stay unknown.

<!-- lab manual: asks your model to read this fictional input -->

```
$ cernanto call solutions/returns-and-warranty/reader readBuyerQuestion --file message=notebooks/data/buyer.txt
```

The note says shoes. It never gives a return number. Compare the suggested return with Mira’s confirmation.

## Compare the same rule with a loop

Both agents receive Mira’s question and the incorrect suggestion of 42. Run the compiled rule first. The second cell uses your model.

```
$ cernanto call solutions/returns-and-warranty/authorization authorizeRefund message="I sent the shoes back. Can you refund me?" proposedReturn:=42
```

<!-- lab manual: runs a read-only loop with your coding assistant -->

```
$ cernanto call solutions/returns-and-warranty/authorization-loop authorizeRefund message="I sent the shoes back. Can you refund me?" proposedReturn:=42
```

> **Compare the answers.** Look for **needs-clarification**. Neither can access the shop or issue refunds.

The [original](#/agents/solutions/returns-and-warranty/authorization?tab=source) runs compiled code. The [loop](#/agents/solutions/returns-and-warranty/authorization-loop?tab=source) gives the same English to a model at call time.

```diff
- Type: module
+ Type: loop
```

Compare elapsed time on both calls. Check [the loop trace](#/agents/solutions/returns-and-warranty/authorization-loop?tab=trace) for model usage. Either version can get an answer wrong. One run cannot establish a failure rate.

---

**[Check two approvals for the same amount](contractor-acceptance.md)** · [All solutions](index.md)
