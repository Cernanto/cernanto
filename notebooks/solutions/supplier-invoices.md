# Would you pay half this invoice?

The warehouse received 60 bags of coffee. An invoice reader reports 30. Half a shipment is a perfectly reasonable bill. Open [invoice A](data/A.pdf) before you decide.

## 1. Check the warehouse

Use a fresh [solutions namespace](../index.md). Press **Shift Enter** to run each cell in order. The first asks purchasing how many bags are still available to bill.

```
$ cernanto call solutions/shared/purchase-evidence getOrderEvidence orderId=PO-1043
```

Look for `remainingUnits` of **60**. The warehouse could accept either quantity. Only the PDF can settle this.

## 2. Put the mistake in the reader

The [map](#/map?agent=solutions/supplier-invoices/desk) shows how the desk reaches purchasing through a separate agent for receipt allocation.

Read the last paragraph of the reader’s source. We deliberately make the reader get **one field** wrong on A. The desk gets the original file too.

```
$ cernanto source solutions/supplier-invoices/scripted-reader
```

## 3. Deliver the PDF

**Inside the simulation**

The first call puts the attachment in the billing inbox. The second hands the desk only the message reference. Predict the total for 30 bags at €28.50 each.

```
$ cernanto call solutions/shared/inbox receiveDocument mailbox=billing reference=bill-a sender=buchhaltung@hafenkaffee.example subject="Invoice A" text="Please review the attached bill for PO-1043." filename=A.pdf --file file=notebooks/solutions/data/A.pdf
$ cernanto call solutions/supplier-invoices/desk handleBillingMessage messageRef=bill-a
```

Look for **held**. The proposal adds up to €855 (`85500` cents). The supplier printed €1,710. Follow [the desk trace](#/agents/solutions/supplier-invoices/desk?tab=trace) from the attachment to the two totals.

```
$ cernanto call solutions/shared/purchase-evidence getOrderEvidence orderId=PO-1043
```

All **60** should still be there. A hold that quietly used up 30 would break the next bill.

## 4. Change the evidence

[Invoice H](data/H.pdf) really does say 30. Same supplier, price and order. Should the same proposed quantity pass this time?

```
$ cernanto call solutions/shared/inbox receiveDocument mailbox=billing reference=bill-h sender=buchhaltung@hafenkaffee.example subject="Invoice H" text="Please review the attached bill for PO-1043." filename=H.pdf --file file=notebooks/solutions/data/H.pdf
$ cernanto call solutions/supplier-invoices/desk handleBillingMessage messageRef=bill-h
```

Expect **posted**. Keep the posting reference in sight while you forward the same PDF as a new message.

```
$ cernanto call solutions/shared/inbox receiveDocument mailbox=billing reference=resend-h sender=buchhaltung@hafenkaffee.example subject="Invoice H" text="Please review the attached bill for PO-1043." filename=H.pdf --file file=notebooks/solutions/data/H.pdf
$ cernanto call solutions/supplier-invoices/desk handleBillingMessage messageRef=resend-h
$ cernanto call solutions/shared/purchase-evidence getOrderEvidence orderId=PO-1043
```

Expect **duplicate**, one allocation and **30** left. A second charge would still have fit the order. The new mail reference gave the desk no new right to post.

### Check for an unrelated charge

Payables uses a separate bank feed and fee journal. A bill arrives before any payment. Verify that no fee was booked under the new mail reference.

```
$ cernanto call solutions/shared/fee-journal findCharge bankReference=bill-h
```

### Find the originals through a second channel

List the same PDF samples through the file intake interface. This time the simulation plays a company file server. In a pilot you can select the SFTP provider for this interface and compare the listing.

```
$ cernanto call solutions/shared/file-intake listFiles directory=supplier-invoices/samples
```

## 5. Who answered the first lookup?

The first cell called the purchase evidence interface. Check the current provider, then repeat the original call. Look for `solutions/shared/purchasing` and the **30** bags left after H.

```
$ cernanto config solutions/shared/purchase-evidence default
$ cernanto call solutions/shared/purchase-evidence getOrderEvidence orderId=PO-1043
```

The desk uses the same interface. In a separate pilot you can select ERPNext for that one read, keep posting simulated and run the identical lookup. [See the one setting to change](../index.md#make-one-change-of-your-own).

## 6. Take this check to your company

Here is the English matching rule. Find the case for 30 against 60 in its tests, then see how Cernanto compiled the arithmetic. The tests cell displays the checks without spending another receipt.

```
$ cernanto source solutions/supplier-invoices/matching
$ cernanto tests solutions/supplier-invoices/matching
$ cernanto compiled solutions/supplier-invoices/matching
```

Start a separate pilot with a read-only copy of your purchase receipts. Match one partial delivery through the [purchase evidence contract](#/agents/solutions/shared/purchase-evidence?tab=contract), keeping posting simulated. Change one quantity rule in a copy of **matching** and replay A, H and the resend before allowing a sandbox posting.

Try `solutions/connections/erpnext` or `solutions/connections/postgres` against a test instance.

[All ten solutions](../index.md)
