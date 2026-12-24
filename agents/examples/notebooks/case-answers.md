# Case answers: a help desk with no loop

A customer can ask a question in their own words. A compiled desk decides which topics it supports. Here a model classifies the message. Code answers questions about order status, payment and invoice dates from the shop's records. Other questions go to a person. Use a sandbox namespace and connect a coding assistant in [Settings](#/settings/assistant).

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/workflows/case-answers
```

## 2. Read its source

```
$ cernanto source examples/workflows/case-answers
```

## 3. Three questions it lists

Each answer is a sentence made by code from the order and its invoice, and `answeredByDesk` is true.

```
$ cernanto call examples/workflows/case-answers answerCase orderId=A-1001 question="Where is my order?"
$ cernanto call examples/workflows/case-answers answerCase orderId=A-1006 question="Did my payment go through?"
$ cernanto call examples/workflows/case-answers answerCase orderId=A-1003 question="When is the invoice due?"
```

## 4. A question nobody listed

The desk does not guess: the case goes to a person, and the second cell reads the channel.

```
$ cernanto call examples/workflows/case-answers answerCase orderId=A-1012 question="I paid for three notebooks and only two arrived. What happened?"
$ cernanto call examples/sandbox/chat read chat="#support"
```

The desk can see the order. Why should it still ask a person? The customer is reporting a missing item, which falls outside the three supported topics.

## What this shows

- **Compiled code answers what was written down.** The dates and the amounts come from the shop, and the model decides only which question was asked.
- **Escalate unknown topics.** The compiled procedure keeps the customer conversation within the subjects the team chose to automate.

## Where to go next

- [Why did the uploads fail?](loop-finds-out.md) shows a different use of a model behind an internal IT desk.
- [Order status](order-status.md) is a handler of one question, for the routers.
- [Examples](index.md) is the list of every example, with what each one shows.
