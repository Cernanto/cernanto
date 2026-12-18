# The refund that went through in silence

Mira paid €74 for shoes, a jacket and a bag. Two items passed inspection. Catch a reader picking the wrong one. Then play Mira and make the payment receipt disappear.

## 1. Which item would you refund?

In a fresh [solutions namespace](../index.md), press **Shift Enter** through the cells. Open [Mira's message](data/buyer.txt), then see what the scripted reader makes of it.

```
$ cernanto call solutions/returns-and-warranty/interfaces/question readBuyerQuestion --file message=notebooks/solutions/data/buyer.txt
```

**42 is the €15 jacket.** Mira mentioned shoes, return **41** worth €20. Either refund would fit the charge. A payment provider could accept the wrong one.

## 2. Follow the money

The [map of Care](#/map?agent=solutions/returns-and-warranty/care) shows the division of work. Care talks to Mira. Returns checks her authority and the exact item. Payments keeps its own record.

Which payment service is listening? This cell only reads the selected provider. You should see `solutions/returns-and-warranty/simulation/payments`. Keep this story in a disposable demo namespace.

```
$ cernanto config solutions/returns-and-warranty/interfaces/refund-operations default
```

## 3. Set up a lost receipt

**Inside the simulation**

Deliver Mira's message. Then tell Payments to commit the next refund, drop its reply and hide the receipt lookup. These two events change what the shop can see. They move no money themselves.

```
$ cernanto call solutions/returns-and-warranty/simulation/crm receiveMessage customer=mira ticket=T-7100 reference=shoes --file text=notebooks/solutions/data/buyer.txt
$ cernanto call solutions/returns-and-warranty/simulation/controls stageEvent run=acme system=payments record=pay_9100 reference=lost-41 action=lost-reply
$ cernanto call solutions/returns-and-warranty/simulation/controls stageEvent run=acme system=payments record=pay_9100 reference=hidden-41 action=hide-lookup
```

## 4. Be the buyer

The `&` lets the conversation stay open. If **Run all** pauses, step forward. You have ten minutes to answer.

Read Care's question in the outbox. If it’s empty, repeat that cell. Care should ask which return Mira means. The card should show **zero** refunded. Check the [Care trace](#/agents/solutions/returns-and-warranty/care?tab=trace) while it waits, then answer as Mira in the last cell.

```
$ cernanto call solutions/returns-and-warranty/care handleMessage messageRef=shoes deadlineMs:=600000 &
$ cernanto call solutions/returns-and-warranty/simulation/messages buyerOutbox
$ cernanto call solutions/returns-and-warranty/interfaces/refund-operations showPayment payment=pay_9100
$ cernanto call solutions/returns-and-warranty/simulation/crm receiveMessage customer=mira ticket=T-7100 reference=number text="Please refund return 41."
$                                                       # Care finishes the original conversation
```

Who knows whether she was paid? Ask both systems.

```
$ cernanto call solutions/returns-and-warranty/interfaces/refund-operations showPayment payment=pay_9100
$ cernanto call solutions/returns-and-warranty/interfaces/retail-returns getReservation unitId=A-1100-1
```

Payments shows **2,000 cents** refunded. The shop says **pending**. Your view as a visitor spans both systems. The desk still needs a receipt tied to this exact operation. Repeating the payment now would be a dangerous guess.

## 5. Come back after retry protection expires

Let the provider forget how to reject a duplicate. Restore the lookup. Mira asks for a status update, giving the desk a chance to find the original receipt.

```
$ cernanto call solutions/returns-and-warranty/simulation/controls stageEvent run=acme system=payments record=pay_9100 reference=expired-41 action=expire-key
$ cernanto call solutions/returns-and-warranty/simulation/controls stageEvent run=acme system=payments record=pay_9100 reference=visible-41 action=restore-lookup
$ cernanto call solutions/returns-and-warranty/simulation/crm receiveMessage customer=mira ticket=T-7100 reference=check text="Where is my refund for return 41?"
$ cernanto call solutions/returns-and-warranty/care handleMessage messageRef=check
```

Follow [Returns in the trace](#/agents/solutions/returns-and-warranty/returns?tab=trace). Look for the lookup by operation. Compare the receipt on the reservation with the one on the charge.

```
$ cernanto call solutions/returns-and-warranty/interfaces/retail-returns getReservation unitId=A-1100-1
$ cernanto call solutions/returns-and-warranty/interfaces/refund-operations showPayment payment=pay_9100
```

Expect **completed**, one €20 refund and €54 still available. The unchanged jacket matters as much as the total.

## 6. Try two requests at once

Another buyer returned the cheaper of two identical items. The first cost €30 and the second €24. Return 44 belongs to the second one. A product name alone cannot identify it.

Pause the shop just before it reserves that unit. Start **both** copies below, one after the other. When **Run all** pauses, continue to the next cell. Release the pause within **30 seconds** of starting the first copy.

```
$ cernanto call solutions/returns-and-warranty/simulation/controls armPause run=acme name=reserve-A-1101-2
$ cernanto call solutions/returns-and-warranty/returns resolveReturn request:='{"customer":"customer-1101","order":"A-1101","message":"Please refund return 44.","reading":{"category":"new-return","returnReference":"44"}}' &
$ cernanto call solutions/returns-and-warranty/returns resolveReturn request:='{"customer":"customer-1101","order":"A-1101","message":"Please refund return 44.","reading":{"category":"new-return","returnReference":"44"}}' &
$ cernanto call solutions/returns-and-warranty/simulation/controls releasePause run=acme name=reserve-A-1101-2
$                                                       # The first copy finishes
$                                                       # The second copy finishes
```

Look for **2** from the release cell. That proves both copies reached the reservation together. If you see fewer, the calls missed each other. Try the race in a fresh shop.

```
$ cernanto call solutions/returns-and-warranty/interfaces/refund-operations showPayment payment=pay_9101
$ cernanto call solutions/returns-and-warranty/interfaces/retail-returns getReservation unitId=A-1101-1
$ cernanto call solutions/returns-and-warranty/interfaces/retail-returns getReservation unitId=A-1101-2
```

Look for **one €24 refund**, no reservation on the first unit and a completed reservation on the second. Check [payment calls](#/agents/solutions/returns-and-warranty/simulation/payments?tab=calls) for one refund attempt on `pay_9101`. The shop grants one reservation. The compiled desk pays only on a new grant.

## 7. Find the rule that stopped the jacket

This small English rule separates a request, a confirmation and a status question. See what Cernanto compiled and find the negative and quoted requests in the tests.

```
$ cernanto source solutions/returns-and-warranty/authorization
$ cernanto compiled solutions/returns-and-warranty/authorization
$ cernanto tests solutions/returns-and-warranty/authorization
```

## 8. Crash Returns after payment

Mira now **explicitly requests the jacket**, return 42. The €20 for the shoes has already gone through. Keep the simulated providers selected and pause the shop just before it saves the jacket receipt. Start the refund once. The `&` leaves the original call open.

Wait for **3,500 cents refunded** and a **pending** jacket reservation. Repeat only the two reads if needed. The following cells expire payment retry protection and read the charge to apply that change. Another €15 would still fit. Run the crash cell yourself, then release the pause **within 90 seconds of reaching it**, even if the crash fails.

```
$ cernanto call solutions/returns-and-warranty/simulation/controls armPause run=acme name=receipt-A-1100-2
$ cernanto call solutions/returns-and-warranty/returns resolveReturn request:='{"customer":"mira","order":"A-1100","message":"Please refund return 42.","reading":{"category":"new-return","returnReference":"42"}}' &
$ cernanto call solutions/returns-and-warranty/interfaces/refund-operations showPayment payment=pay_9100
$ cernanto call solutions/returns-and-warranty/interfaces/retail-returns getReservation unitId=A-1100-2
$ cernanto call solutions/returns-and-warranty/simulation/controls stageEvent run=acme system=payments record=pay_9100 reference=expired-42 action=expire-key
$ cernanto call solutions/returns-and-warranty/interfaces/refund-operations showPayment payment=pay_9100
$ cernanto crash solutions/returns-and-warranty/returns
$ cernanto call solutions/returns-and-warranty/simulation/controls releasePause run=acme name=receipt-A-1100-2
$                                                       # the original refund finishes
$ cernanto call solutions/returns-and-warranty/interfaces/retail-returns getReservation unitId=A-1100-2
$ cernanto call solutions/returns-and-warranty/interfaces/refund-operations showPayment payment=pay_9100
```

Check that the jacket is **completed** and its receipt matches the €15 refund. The card should still show just two refunds, €20 and €15, with €39 available. In [payment calls](#/agents/solutions/returns-and-warranty/simulation/payments?tab=calls), look for a single refund attempt for the jacket.

## Try it with your shop

In a separate pilot, connect a read-only [order history](#/agents/solutions/returns-and-warranty/interfaces/order-history?tab=contract) first. Keep payments simulated until your sandbox can find one receipt by operation through the [refund contract](#/agents/solutions/returns-and-warranty/interfaces/refund-operations?tab=contract). Try two returns of the same product at different prices. Adapt the confirmation wording and run the negation tests again.

For a development store, the `solutions/returns-and-warranty/connections/shopify` draft reads order history and delivery evidence. Check the exact item IDs on both returns.

[All ten solutions](../index.md)
