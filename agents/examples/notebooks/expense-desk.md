# Expense desk · Would you reimburse this coffee?

Ada asks for her money back. Her email never says how much she spent. Open the receipt and decide whether the claim falls under the €200 limit.

Use sandbox mail and a [connected assistant](#/settings/assistant) whose model can read images. Press **Shift+Enter** to step through.

## 1. Start Expense desk

```
$ cernanto deploy examples/sandbox/inbox examples/workflows/expense-desk
```

Follow the desk’s connection to **Email**. Which agent implements the mailbox in this namespace? Check that it’s the sandbox inbox before continuing.

```
$ cernanto map interfaces/email
```

## 2. Mail it a receipt

Run the `handleNextExpense` cell once. When you see **Wait for mail**, run the `deliverMail` cell. It sends [Ada’s email](data/coffee-mail.json) with [this photo](data/coffee.png). The email alone gives no amount.

```
$ cernanto call examples/workflows/expense-desk handleNextExpense &
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/coffee-mail.json --file mail.attachments.0=notebooks/data/coffee.png
$                                                       # the desk answers what it read and what it decided
{"status":"approved","merchant":"Hafen Kaffee","date":"2026-09-12","total":14.9}
```

---

## 3. Who sets the limit?

The code applies the rule "two hundred euros or less". The model reads all three values directly from the picture without first converting it to text.

```
$ cernanto source examples/workflows/expense-desk
```

## 4. See how it read the picture

Open [the coffee receipt](data/coffee.png). Find the merchant, purchase date and total in the picture, then match each to a question in the trace. Which question decided whether to approve the claim?

```
$ cernanto trace examples/workflows/expense-desk
```

---

## 5. Find the €200 rule

```
$ cernanto compiled examples/workflows/expense-desk
```

Look for the comparison with the limit. The model supplied three values. The code compared the total with €200. At a €10 limit the same €14.90 reading would lead to a refusal. At exactly €200 the current rule still approves. [Where a judgment ends and a rule begins](https://cernanto.com/docs/judgments#where-it-stops)

The company’s “two hundred euros or less” becomes a constant and a `<=` check.

```ts
const LIMIT_EUROS = 200;
```

[See the surrounding TypeScript](#/agents/examples/workflows/expense-desk?tab=code&file=code/index.ts&line=8)

## 6. Change the attachment

Now send [a picture without a receipt](data/blank.png). Start the waiting call again first. Can the desk justify paying an amount it can’t read?

```
$ cernanto call examples/workflows/expense-desk handleNextExpense &
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/coffee-mail.json --file mail.attachments.0=notebooks/data/blank.png
$ # the desk asks for a readable receipt
```

> **Look for asked-again** in the original call. Ada should receive a request for a readable receipt.

**Optional edit.** Change “two hundred” to “ten” in [your own copy](index.md#make-a-recipe-your-own). The same €14.90 receipt should now be refused.

---

**[Compare a PDF with a purchase order](invoice-approval.md)** · [All examples](index.md)
