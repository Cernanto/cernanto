# Would you pay half this invoice?

It’s the last payment run of the week. The supplier says €1,710. Your invoice reader says €855. You sometimes accept partial bills, so both amounts look plausible.

Open [invoice A](data/A.pdf). How many bags did the supplier actually bill?

Cernanto checks the reader’s suggestion against the page before it can post a bill.

**Shift+Enter** runs one cell. Use a fresh **Solutions** workspace with simulated providers. No company login or model needed for the main case.

## 1. Check what purchasing can accept

The beans cost €28.50 a bag. Ask purchasing how many bags remain on this order.

```
$ cernanto call solutions/supplier-invoices/receipt-balance checkLine orderId=PO-1043 lineNumber:=1
```

> **Received 60 · Allocated 0 · Remaining 60.** A 30-bag bill fits. So does a 60-bag bill. The receiving record alone can’t tell you which amount to post.

## 2. Submit the disputed bill

Run **Receive document** to put the PDF in the practice inbox. Then run **Handle billing message** to give the desk the message reference. In this test, the reader deliberately reports 30 bags for invoice A.

```
$ cernanto call solutions/shared/inbox receiveDocument --from notebooks/data/mail-a.json --file file=notebooks/data/A.pdf
$ cernanto call solutions/supplier-invoices/desk handleBillingMessage messageRef=bill-a
```

> **Held.** Check **Computed Total Cents** (85,500) against **Printed Total Cents** (171,000). That €855 difference stopped the posting.

Ask purchasing again. A hold must leave all 60 bags available.

```
$ cernanto call solutions/supplier-invoices/receipt-balance checkLine orderId=PO-1043 lineNumber:=1
```

---

## 3. A real partial bill arrives

Open [invoice H](data/H.pdf). Same supplier, same order, same price. What changed on the paper?

```
$ cernanto call solutions/shared/inbox receiveDocument --from notebooks/data/mail-h.json --file file=notebooks/data/H.pdf
$ cernanto call solutions/supplier-invoices/desk handleBillingMessage messageRef=bill-h
```

**Expect posted.** This time the invoice says 30 bags, which matches €855. The supplier emails the same bill again. The order has room for a second charge. Will the desk catch the duplicate?

```
$ cernanto call solutions/shared/inbox receiveDocument --from notebooks/data/mail-resend.json --file file=notebooks/data/H.pdf
$ cernanto call solutions/supplier-invoices/desk handleBillingMessage messageRef=resend-h
$ cernanto call solutions/supplier-invoices/receipt-balance checkLine orderId=PO-1043 lineNumber:=1
```

| Document                    | Desk decision | Bags still available |
| --------------------------- | ------------- | -------------------: |
| A · 60 printed, 30 proposed | Hold          |                   60 |
| H · 30 printed, 30 proposed | Post          |                   30 |
| H · forwarded again         | Duplicate     |                   30 |

**Check Allocations in the last reply.** Look for one allocation of 30 bags. The second email has a new message ID but carries the same bill.

**[Next · Can an order double in size?](sales-orders.md)**

---

## Optional · Follow the evidence

Open the [decision trace](#/agents/solutions/supplier-invoices/desk?tab=calls) for `bill-a`. Find the original page, then the reading. Which step introduced the 30?

```
$ cernanto source solutions/supplier-invoices/scripted-reader
$ cernanto config solutions/shared/purchase-evidence default
```

The first command shows the deliberate mistake at the end of the simulated reader. The second identifies the provider behind the purchase record. [Try a read-only pilot](index.md#try-a-pilot) with a test purchasing system and keep posting simulated.

---

Follow the evidence through the desk. Find the reader and the matching agent. Which one can make a mistake about the quantity, and which one checks it against the order?

```
$ cernanto map solutions/supplier-invoices/
```

## Inside the decision

The English says to check the line arithmetic against the page. The compiled rule multiplies quantity by unit price in cents. A separate agent owns the posting. Follow [the desk on the map](#/map?agent=solutions/supplier-invoices/desk) or [open the trace](#/agents/solutions/supplier-invoices/desk?tab=trace) to check its evidence.

```
$ cernanto source solutions/supplier-invoices/matching
```

Look for `l.quantity * l.unitPriceCents` [in the compiled code](#/agents/solutions/supplier-invoices/matching?tab=code&file=code/index.ts&line=578). The last cell displays the tests.

```
$ cernanto compiled solutions/supplier-invoices/matching
$ cernanto tests solutions/supplier-invoices/matching
```

---

## Try this with your system

Compare one goods receipt with your own records. ERPNext and PostgreSQL readers have packages. Keep posting on the practice ledger.

Inspect the [contract](#/agents/solutions/shared/purchase-evidence?tab=contract) and [current provider](#/agents/solutions/shared/purchase-evidence?tab=settings). [Check provider status](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/connections/BINDINGS.md#shared-company-records) before [trying a separate pilot](index.md#try-a-pilot).

---

## Try your own document

Choose a synthetic bill with the same layout and selectable text. In a fresh copy of the notebook, replace the PDF in **Receive document** with that bill. Give the email a new reference. Use that same reference in the desk call. Then check the receipt balance.

**Optional model call.** The next cell sends [the extracted invoice text](data/invoice-reader.json) to your [connected assistant](#/settings/assistant). It leaves the simulation’s reader and records unchanged. Use synthetic data only.

<!-- lab manual: asks your model to read this fictional input -->

```
$ cernanto call solutions/supplier-invoices/reader readSupplierDocument --from notebooks/data/invoice-reader.json
```

Compare the quantity and amount with invoice A. Your reader may get both right. We deliberately supplied the 30-bag mistake in the earlier simulation.

## Compare the same rule with a loop

Both agents receive [the same printed page, proposed numbers and receipt](data/check-coffee.json). Run the compiled rule first. The second cell uses your model.

```
$ cernanto call solutions/supplier-invoices/matching matchInvoice --from notebooks/data/check-coffee.json
```

<!-- lab manual: runs a read-only loop with your coding assistant -->

```
$ cernanto call solutions/supplier-invoices/matching-loop matchInvoice --from notebooks/data/check-coffee.json
```

> **Compare the answers.** Look for **held** with no allocation. The proposal says 30 bags but carries a line amount of €1,710. Neither version can post a bill.

The [original](#/agents/solutions/supplier-invoices/matching?tab=source) runs compiled code. The [loop](#/agents/solutions/supplier-invoices/matching-loop?tab=source) gives the same English to a model at call time.

```diff
- Type: module
+ Type: loop
```

Compare elapsed time on both calls. Check [the loop trace](#/agents/solutions/supplier-invoices/matching-loop?tab=trace) for model usage. Either version can get an answer wrong. One run cannot establish a failure rate.

---

**[Check an order before anyone reserves stock](sales-orders.md)** · [All solutions](index.md)
