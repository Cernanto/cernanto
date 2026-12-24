# Case facts: what an agent may read, and nothing it can change

A customer's case is an order, its invoice and the emails about it. A compiled agent exposes just these reads to the help desk. It cannot refund, place or change an order. Its data comes from the sandbox's shop and mailboxes. It needs no account and asks no model.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

Installing it brings the sandbox's shop and its mailboxes.

```
$ cernanto deploy examples/workflows/case-facts
```

## 2. Read its source

The first sentence is the whole promise: "Everything the shop holds about a customer's case, to read and never to change."

```
$ cernanto source examples/workflows/case-facts
```

## 3. Read one case

Order A-1012 with its invoice, the mails that name it, and its customer's orders, by his email address and then by the name he posts under in the chat.

```
$ cernanto call examples/workflows/case-facts getOrder orderId=A-1012
$ cernanto call examples/workflows/case-facts getOrderMails orderId=A-1012
$ cernanto call examples/workflows/case-facts getCustomerOrders email=jonas.berg@example.org
$ cernanto call examples/workflows/case-facts getCustomerOrders chatHandle=jonas
```

The mail says that two notebooks arrived, and the order says that three were paid for. Which of the four answers would you read next to find out what happened?

## What this shows

- **A `Uses:` line grants an agent whole.** Compiled code calls the functions its sentences ask for. A model can call every function of what it was granted, so an agent that is meant to look is given agents that only look.
- **The shop's acts stay behind it.** The sandbox's shop refunds and places orders. Nothing that uses this agent alone can.

## Where to go next

- [Case answers](case-answers.md) uses these reads to handle a fixed list of customer questions.
- [Its contract](#/agents/examples/workflows/case-facts?tab=contract) lists the three reads.
- [Examples](index.md) is the list of every example, with what each one shows.
