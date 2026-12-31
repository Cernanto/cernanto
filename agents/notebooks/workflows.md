# 13 · Check a supplier’s bill

The buyer agreed to €28.50 per bag of espresso. Two PDFs name the same purchase order. One would cost €150 more. Can you spot it before the checker does?

## Read the rules

The checker reads the attached PDF locally with `pdf-parse`. It gets agreed prices from a separate practice order book. It can’t pay a supplier.

```
$ cernanto deploy examples/workflows/supplier-check
$ cernanto source examples/workflows/supplier-check
```

---

# 1. Check the first bill

Click [invoice INV-005](data/INV-005.pdf). Compare the price on line 1 with the agreement. What did the supplier charge for 60 bags?

```
$ cernanto call examples/workflows/supplier-check checkBill --file bill=notebooks/data/INV-005.pdf
```

> **INV-005.pdf → review.** That’s **€150 too much**. Look for **Difference Cents** 15000 and **Flagged Lines** 1. Each of the 60 bags cost €2.50 extra.

Find **Get order** in the trace. The bill and the order use different units for money. **2850** cents means €28.50.

---

# 2. Replace just the document

The supplier sent [a corrected invoice](data/INV-006.pdf). The call below supplies that file. Same function, same buyer, same order.

```
$ cernanto call examples/workflows/supplier-check checkBill --file bill=notebooks/data/INV-006.pdf
```

> **INV-006.pdf → match.** Billed and agreed totals should both be **191000** cents (€1,910). An empty **Flagged Lines** list means all five lines passed the quantity and price checks.

The order number comes from the PDF’s text. Code matches line numbers, quantities and prices. It doesn’t judge whether two descriptions mean the same thing. [Follow the order into the compiled check](#/agents/examples/workflows/supplier-check?tab=code&file=code/index.ts&line=155). This supplier’s layout has selectable text, so neither check needs a model.

---

# 3. What if the bill is already paid?

A separate review desk reads existing practice records. These two bills match their orders. Only the first is already in the ledger. Predict how many lines each call checks.

```
$ cernanto deploy examples/workflows/invoice-review
$ cernanto map examples/workflows/invoice-records
```

**Which agent needs the PDF?** Both desks can read the order book. Expand **supplier-check** to find the PDF library. The review desk can check records directly.

```
$ cernanto call examples/workflows/invoice-review reviewInvoice invoiceId=INV-POSTED
$ cernanto call examples/workflows/invoice-review reviewInvoice invoiceId=INV-OK
```

Expect **duplicate** and **0** lines for the first, **matched** and **5** for the second. [Find the early return](#/agents/examples/workflows/invoice-review?tab=code&file=code/index.ts&line=63).

---

Back to that first €150 difference. Who reviews a bill exactly at the limit?

**[Continue to 14 · Which bills need approval?](your-rule.md)**
