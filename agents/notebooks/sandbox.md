# 12 · Wait for a person

Ada’s coffee cost €14.90. Her company has a €200 limit. Your bakery needs a manager above €10. What if the manager is away?

---

# 1. Send the receipt by email

Now Ada sends the picture to her employer for reimbursement. Use simulated mail only. The practice company approves receipts of €200 or less. The model reads the merchant, date and amount. The program applies the limit.

```
$ cernanto deploy examples/sandbox/inbox examples/workflows/expense-desk
```

Run the `handleNextExpense` cell once. When you see **Wait for mail**, run the Map. Follow the active connection through **Email** to the simulated inbox. Run the `deliverMail` cell to send the sample to the practice inbox. Click the attachment to see what you sent. Reading the image uses your model.

```
$ cernanto call examples/workflows/expense-desk handleNextExpense &
$ cernanto map interfaces/email
$ cernanto call examples/sandbox/inbox deliverMail address=expenses@acmeledgers.example mail:='{"from":{"address":"ada@example.com","name":"Ada Lovelace"},"subject":"Expense claim: coffee with the client","text":"Please reimburse the attached receipt."}' --file mail.attachments.0=notebooks/data/coffee.png
$                                                       # The desk reads the picture and answers
```

> **Check the waiting cell.** Look for **Hafen Kaffee**, **2026-09-12** and **14.9**. That’s September 12 and €14.90. The desk should approve the claim. A missing field can trigger a request for a better picture.

In [the desk’s Compiled tab](#/agents/examples/workflows/expense-desk?tab=code), look for `LIMIT_EUROS`. Code used the company limit. Now play the bakery manager in a separate practice call.

---

# 2. Ask the manager

Use this lesson in a quiet demo. The approval agent records an answer for a waiting caller. It never transfers money.

```
$ cernanto deploy examples/basics/approval
```

The name `coffee-1490` connects the request to your decision. The **This call waits** message under the form means you can run another cell while the request stays open. `name=` supplies text. `timeLimitMinutes:=5` supplies a number. You have five minutes.

1. Run **Request approval** once. Leave it running. Run the table below it and check **Active in** for one pending request.
2. Run the **crash** command yourself. It ends the process, including any other calls it serves. Wait for a new process on the same version.
3. Run the `approve` cell with the same name. What will happen to the original call?

```
$ cernanto call examples/basics/approval requestApproval name=coffee-1490 timeLimitMinutes:=5 &
$ cernanto ls examples/basics/approval
$ cernanto crash examples/basics/approval
$ cernanto call examples/basics/approval approve name=coffee-1490
$                                                       # Original request
```

> **Scroll back to Request approval.** Look for **approved** on the first call. The counter remembered a number. This service recovered an unfinished call.

When the manager answers, watch **Active in** return to zero. If the request expired, choose a new name. Enter that name in both **Request approval** and **Approve** before you try again.

---

# 3. Can you approve too early?

Here’s a different claim. Run **Approve** first. When it says **Done**, run **Request approval**. A tenth of a minute is six seconds.

```
$ cernanto call examples/basics/approval approve name=early-coffee
$ cernanto call examples/basics/approval requestApproval name=early-coffee timeLimitMinutes:=0.1
```

> **Expect expired.** The first decision had no waiting request to answer. An answer given before the request cannot approve a future expense.

---

The supplier sends a bill for a much larger order. Can you spot what changed?

**[Continue to 13 · Check a supplier’s bill](workflows.md)**
