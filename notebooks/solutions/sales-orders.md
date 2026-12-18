# How did 480 units become 960?

A buyer asks for 40 packs. Your catalog has two valid packs. A reader chooses the larger one and adjusts the price to match. Even the arithmetic checks out.

## 1. Catch the switch

Use a fresh [solutions namespace](../index.md) and press **Shift Enter**. Open [the buyer's order](data/WEB-1.txt) first. Then compare the scripted reading with the file.

```
$ cernanto call solutions/sales-orders/interpretation interpretBuyerInstructions coveringNote="" --file document=notebooks/solutions/data/WEB-1.txt
```

Find **BX24** in the proposal. The original names **BX12**. At 40 packs, that one field doubles both the units and the bill.

## 2. Give the desk the original

On [the map](#/map?agent=solutions/sales-orders/desk), look for the separate agent that confirms the accepted order to the registered buyer.

Pass the same file through the desk. Look up the buyer’s purchase number in sales both with and without the PO prefix.

```
$ cernanto call solutions/sales-orders/desk handleSubmission submission=WEB-1 session=session-1 --file document=notebooks/solutions/data/WEB-1.txt
$ cernanto call solutions/shared/order-commitments findOrders sessionToken=session-1 purchaseNumber=WEB-1
$ cernanto call solutions/shared/order-commitments findOrders sessionToken=session-1 purchaseNumber=PO-WEB-1
```

The desk should stop for clarification or review. There should be **no order** for WEB-1. Open the [decision trace](#/agents/solutions/sales-orders/desk?tab=trace) and compare the submitted part with the proposed one.

## 3. Sell both packs legitimately

**Inside the simulation**

[WEB-3](data/WEB-3.txt) explicitly asks for the smaller pack. [WEB-2](data/WEB-2.txt) explicitly asks for the larger one. Predict the number of units each buyer will receive. Open the simulated mailbox after both calls to check the actual messages.

```
$ cernanto call solutions/sales-orders/desk handleSubmission submission=WEB-3 session=session-1 --file document=notebooks/solutions/data/WEB-3.txt
$ cernanto call solutions/sales-orders/desk handleSubmission submission=WEB-2 session=session-1 --file document=notebooks/solutions/data/WEB-2.txt
$ cernanto call solutions/shared/inbox mailboxHistory mailbox=default
```

In **sent**, look for the two order confirmations. Earlier stories may have left other mail. One promises 480 units for $480, the other 960 for $960. The larger pack was perfectly valid once the buyer actually ordered it.

## 4. Try a change after shipping

On an older order, line **2** has 100 packs and 60 have already shipped. Reduce the whole order to 50. Check the version, shipped quantity and outstanding quantity before and after.

```
$ cernanto call solutions/shared/order-commitments getOrder sessionToken=session-1 orderId=SO-170
$ cernanto call solutions/sales-orders/desk handleSubmission submission=BELOW-SHIPPED session=session-1 orderReference=SO-170 document="Change line 2 from 100 to 50."
$ cernanto call solutions/shared/order-commitments getOrder sessionToken=session-1 orderId=SO-170
```

The original order should stand at **100**, with **40** still due. The desk cannot promise to undo ten packs that already left the dock.

## Try your catalog

Read how the desk checks the buyer's words and how a second agent verifies the current order before sending a confirmation.

```
$ cernanto source solutions/sales-orders/desk
$ cernanto source solutions/sales-orders/correspondence
$ cernanto tests solutions/sales-orders/desk
```

In a separate pilot, check two easily confused packs against real test shipments through [delivery evidence](#/agents/solutions/shared/delivery-evidence?tab=contract). Keep order changes and mail simulated. Adapt the pack rule, inspect its [compiled checks](#/agents/solutions/sales-orders/desk?tab=code) and repeat both orders.

The `solutions/connections/business-central-sales` draft reads posted shipments. Review one original buyer line against its test company record.

[All ten solutions](../index.md)
