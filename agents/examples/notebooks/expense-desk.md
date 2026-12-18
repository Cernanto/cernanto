# Expense desk: read a receipt off its picture

A claimant mails a photo of a receipt. The desk reads the merchant, the date and the total off the picture itself, applies the policy, and replies. It runs on the sandbox, so it needs no account. It needs a coding assistant connected in [Settings](#/settings/assistant), one whose model reads pictures.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/workflows/expense-desk
```

## 2. Read its source

The policy is one sentence, "two hundred euros or less", and the code applies it. The three readings are of the picture. No step turns the picture into text first.

```
$ cernanto source examples/workflows/expense-desk
```

## 3. Mail it a receipt

The first call waits for the next mail with a picture in the expenses mailbox, so its cell stays open. The second delivers a claimant's mail with [this receipt](data/coffee.png) attached. The mail's own text names no merchant and no amount. The desk answers in about ten seconds.

```
$ cernanto call examples/workflows/expense-desk handleNextExpense &
$ cernanto call examples/sandbox/inbox deliverMail address=expenses@acmeledgers.example mail:='{"from":{"address":"ada@example.com","name":"Ada Lovelace"},"subject":"Expense claim: coffee with the client","text":"Please reimburse the attached receipt."}' --file mail.attachments.0=notebooks/data/coffee.png
$                                                       # the desk answers what it read and what it decided
{"status":"approved","merchant":"Hafen Kaffee","date":"2026-09-12","total":14.9}
```

## 4. See how it read the picture

Open [the coffee receipt](data/coffee.png). Find the merchant, purchase date and total in the picture, then match each to a question in the trace. Which question decided whether to approve the claim?

```
$ cernanto trace examples/workflows/expense-desk
```

## 5. Find the €200 rule

```
$ cernanto compiled examples/workflows/expense-desk
```

Look for the comparison with the limit. The model supplied three values. The code compared the total with €200. At a €10 limit the same €14.90 reading would lead to a refusal. At exactly €200 the current rule still approves. [Where a judgment ends and a rule begins](https://cernanto.com/docs/judgments#where-it-stops)

## What this shows

- **A file is a value.** The picture travels from the mail to the model as it arrived.
- **Three small questions.** The merchant, the date and the total are each asked alone, and each answer has a type: words, a date, a number.
- **The policy is code.** The model reads. Whether fourteen euros ninety is within two hundred is a comparison.

## Where to go next

- [The desk's own screen](#/agents/examples/workflows/expense-desk?tab=trace) keeps every claim it handled.
- [Invoice approval](invoice-approval.md) reads a PDF and matches it against an order.
- [Examples](index.md) is the list of every example, with what each one shows.
