# 10 · Would you approve €149?

Ada says breakfast cost €149. Her claim has a receipt attached. Would you approve it?

## What can the model see?

Install the checker. Its `Uses:` line lets it ask a model to read the receipt. Find the rule that decides whether to approve the claim.

```
$ cernanto deploy examples/basics/expense-check
$ cernanto source examples/basics/expense-check
```

---

# 1. Find the missing decimal

Open [Ada’s receipt](data/coffee.png) and read **Total EUR**. Click the link again to close it. The same picture is attached below with `--file`. Run the cell to send it to your vision model.

```
$ cernanto call examples/basics/expense-check checkExpense claimedEur:=149 --file receipt=notebooks/data/coffee.png
```

> **coffee.png → review.** In the last reply, compare **Receipt Eur** 14.90 and **Claimed Eur** 149. The claim is €134.10 higher. Click the picture in the request to check the reading yourself.

The model sees the picture. Code compares the amounts in cents. If a field is missing, the checker asks for review. This exercise moves no money.

## Correct just the amount

`:=` supplies a number. The next call changes 149 to 14.90 and keeps the same picture.

```
$ cernanto call examples/basics/expense-check checkExpense claimedEur:=14.90 --file receipt=notebooks/data/coffee.png
```

> **Approve** means the amount matches. A numeric reply of **14.9** is €14.90. Check **Hafen Kaffee** and **2026-09-12** too.

### The line that decides

Here’s the [compiled check](#/agents/examples/basics/expense-check?tab=code&file=code/index.ts&line=95). The model supplies the merchant, date and amount. The program checks all three.

```ts
merchant !== null && purchaseDate !== null && differenceCents === 0 ? 'approve' : 'review';
```

---

# 2. Same claim, different evidence

What if €149 was correct? Run this one with a catering receipt attached as a JPEG.

```
$ cernanto call examples/basics/expense-check checkExpense claimedEur:=149 --file receipt=notebooks/data/catering.jpg
```

> **Copper Lane Bakery** charged €149. Look for **approve** and a difference of **0**.

**Try your own sample.** Use fictional or redacted data. Uploads stay in the workspace and may appear in traces. When you run the call, Cernanto sends the file to your configured model.

Remove the current file with **×**. Use the paperclip → **Upload file** to choose a PNG or JPEG.

[Follow a ticket](people.md) or try a scanned PDF below.

### Optional · Read a scan

If you use Codex or OpenCode, use the JPEG above and go to the next lesson.

If your assistant accepts PDF input, [open the scanned copy](data/catering-scan.pdf) and try it below. This PDF contains a picture and no selectable text.

<!-- lab manual: sends a scanned PDF to a model that accepts PDF input -->

```
$ cernanto call examples/basics/expense-check checkExpense claimedEur:=149 --file receipt=notebooks/data/catering-scan.pdf
```

The vision model should read €149 from **catering-scan.pdf** too. A PDF with selectable text can also be read [locally without a model](external.md#3-npm-invoices).

---

How can you follow a request from one agent into another?

**[Continue to 11 · Follow a ticket](people.md)**
