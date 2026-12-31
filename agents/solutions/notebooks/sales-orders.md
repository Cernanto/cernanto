# How did 480 units become 960?

A buyer calls before the truck leaves. “We ordered forty packs. Why does the confirmation show twice the quantity?” You sell two sizes of the same bottle.

| Buyer code |   Contents | Price per pack |    40 packs |
| ---------- | ---------: | -------------: | ----------: |
| BX12       | 12 bottles |            $12 | 480 bottles |
| BX24       | 24 bottles |            $24 | 960 bottles |

Cernanto checks the pack code in the original order before it reserves stock.

**Shift+Enter** runs one cell. Use a fresh **Solutions** workspace with simulated providers. No company login or model needed for the main case.

## 1. Would you release this order?

Open [the one-line order](data/WEB-1.txt) before running the reader. We’ve made it choose the wrong pack and adjust the price so the arithmetic still works.

```
$ cernanto call solutions/sales-orders/interpretation interpretBuyerInstructions coveringNote="" --file document=notebooks/data/WEB-1.txt
```

Find **BX24**. The buyer wrote **BX12**. A valid catalog code and a balanced total can still produce a costly mistake.

## 2. Check what sales actually promised

Give the desk the buyer’s original order. Then look up the purchase number in the order system to see how much stock it reserved.

```
$ cernanto call solutions/sales-orders/desk handleSubmission submission=WEB-1 session=session-1 --file document=notebooks/data/WEB-1.txt
$ cernanto call solutions/sales-orders/commitments checkOrder sessionToken=session-1 purchaseNumber=WEB-1
```

> **Created false · Reserved Units 0.** The desk needs clarification. The lookup checks both forms of the purchase number, with and without the PO prefix.

---

## 3. Prove both pack sizes work

[WEB-3](data/WEB-3.txt) orders BX12. [WEB-2](data/WEB-2.txt) orders BX24. After submitting each order, run the cell immediately below it to check the reservation.

```
$ cernanto call solutions/sales-orders/desk handleSubmission submission=WEB-3 session=session-1 --file document=notebooks/data/WEB-3.txt
$ cernanto call solutions/sales-orders/commitments checkOrder sessionToken=session-1 purchaseNumber=WEB-3
$ cernanto call solutions/sales-orders/desk handleSubmission submission=WEB-2 session=session-1 --file document=notebooks/data/WEB-2.txt
$ cernanto call solutions/sales-orders/commitments checkOrder sessionToken=session-1 purchaseNumber=WEB-2
```

**Expect 480 and 960 reserved units.** A larger pack is fine when the buyer actually orders it. Find the message ID in the [confirmation calls](#/agents/solutions/sales-orders/correspondence?tab=calls).

### The buyer sends WEB-2 again

Would another 960 units fit? Send the same order a second time. Compare the **Order Ids** with the first WEB-2 result.

```
$ cernanto call solutions/sales-orders/desk handleSubmission submission=WEB-2 session=session-1 --file document=notebooks/data/WEB-2.txt
$ cernanto call solutions/sales-orders/commitments checkOrder sessionToken=session-1 purchaseNumber=WEB-2
```

**One order, still 960 bottles.** Resending the order should leave the original reservation unchanged.

**[Next · A customer asks for a refund](returns.md)**

---

## Optional · The truck already left

A buyer wants to cut line 2 from 100 packs to 50. Sixty have shipped. Read the order, submit the change, then check the same order again.

```
$ cernanto call solutions/shared/order-commitments getOrder sessionToken=session-1 orderId=SO-170
$ cernanto call solutions/sales-orders/desk handleSubmission submission=BELOW-SHIPPED session=session-1 orderReference=SO-170 document="Change line 2 from 100 to 50."
$ cernanto call solutions/shared/order-commitments getOrder sessionToken=session-1 orderId=SO-170
```

The order version should stay the same. Expect **100 ordered, 60 shipped, 40 outstanding**. The buyer can’t reduce the order to 50 packs when 60 have already shipped.

---

## Inside the decision

The English asks for a match against the buyer’s literal line. Find the part-code check before the first reservation. Follow [the desk on the map](#/map?agent=solutions/sales-orders/desk) or [open the trace](#/agents/solutions/sales-orders/desk?tab=trace) to check its evidence.

```
$ cernanto source solutions/sales-orders/desk
```

Look for `!joined.includes(l.partNumber)` [in the compiled code](#/agents/solutions/sales-orders/desk?tab=code&file=code/index.ts&line=170). The last cell displays the tests.

```
$ cernanto compiled solutions/sales-orders/desk
$ cernanto tests solutions/sales-orders/desk
```

---

## Try this with your system

Compare one reservation with your order book. The Business Central order connector is a draft. Keep dispatch and mail simulated.

Inspect the [contract](#/agents/solutions/shared/order-commitments?tab=contract) and [current provider](#/agents/solutions/shared/order-commitments?tab=settings). [Check provider status](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/connections/BINDINGS.md#shared-company-records) before [trying a separate pilot](index.md#try-a-pilot).

---

## Try your own document

Make a synthetic copy of [WEB-3](data/WEB-3.txt). Change the total and give the copy a new purchase number. Leave everything else as it was. In a fresh workspace, attach the copy to **Handle submission**. Set Submission to the number on the page. Check **Created** before trusting the reply.

**Optional model call.** The next cell sends the buyer’s original line to your [connected assistant](#/settings/assistant). It leaves the simulation’s reader and records unchanged. Use synthetic data only.

<!-- lab manual: asks your model to read this fictional input -->

```
$ cernanto call solutions/sales-orders/reader interpretBuyerInstructions coveringNote="" --file document=notebooks/data/WEB-1.txt
```

Look for BX12. The model proposes a reading. This call cannot reserve stock.

---

**[Follow the payment after a lost reply](returns.md)** · [All solutions](index.md)
