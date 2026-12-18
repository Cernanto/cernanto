# Refund desk: a written policy, applied by code

A customer writes that they want their money back. The desk reads the message, looks up the order, and applies the refund policy: it refunds, refuses with the policy's reason, or hands the case to a person. The storefront reaches it through an API of its own. It runs on the sandbox's shop, so it needs no account. It asks a model to read the message, so it needs a coding assistant connected in [Settings](#/settings/assistant).

It listens on port 8085 of the machine the plane runs on, so one namespace of a plane runs it at a time.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

Installing it brings the sandbox's shop and chat.

```
$ cernanto deploy examples/workflows/refund-desk
```

## 2. Read its source

The policy is one sentence: "a refund is made within thirty days of delivery, for an item the customer says is unused, for the amount the order paid". The model is asked two things about the message: what the customer asks for, and whether they say the item is unused.

```
$ cernanto source examples/workflows/refund-desk
```

## 3. Outside the policy: a refusal

Order A-1001 was delivered months ago. The desk answers `"decision":"refused"`, and a reply to the customer that gives the policy's reason with the number of days.

```
$ cernanto call examples/workflows/refund-desk submitRefundRequest body:='{"orderId":"A-1001","message":"I would like to return the notebooks, unused, for a refund."}'
```

## 4. Not settled by the policy: a person

An exchange is not a refund, so the policy does not decide it. The desk answers `"decision":"escalated"`, tells the customer that a colleague will follow up, and posts the case on the support channel. The second cell reads the channel.

```
$ cernanto call examples/workflows/refund-desk submitRefundRequest body:='{"orderId":"A-1008","message":"One of the two pens leaks. Can you exchange it?"}'
$ cernanto call examples/sandbox/chat read chat="#support"
```

## 5. Inside the policy: a refund, made once

The shop's seeded orders were all delivered long ago, so place a new one. A shop that was just installed answers it as order `A-1013`.

```
$ cernanto call examples/sandbox/orders placeOrder customerName="Jonas Berg" customerEmail=jonas.berg@example.org items:='[{"name":"Ledger notebook","quantity":3}]' total:=87 cardLastFour=4242
```

Use the ID you received in **all three commands below**. Replace the delivery date with a day in the last thirty days. The desk reads the date and amount from the shop’s record.

<!-- lab manual: put a day within the last thirty days in place of the date -->

```
$ cernanto call examples/sandbox/orders markDelivered orderId=A-1013 deliveredAt=2026-01-01
```

Submit the same request twice. If both replies say `refunded`, how can you tell how many refunds the shop made?

```
$ cernanto call examples/workflows/refund-desk submitRefundRequest body:='{"orderId":"A-1013","message":"The notebooks arrived but I ordered the wrong size. They are unused, still in the box. Could I get a refund?"}'
$ cernanto call examples/workflows/refund-desk submitRefundRequest body:='{"orderId":"A-1013","message":"The notebooks arrived but I ordered the wrong size. They are unused, still in the box. Could I get a refund?"}'
```

Compare `refundId` and `amount` in the two results. Both should identify the same €87 refund, even if the wording differs. The shop recognizes the order ID. [Inspect the duplicate-request test](https://cernanto.com/examples/refund-desk#how-the-refund-key-is-tested).

## What this shows

- **The policy is code.** Thirty days and the amount are compared, the same on every run. The model reads the customer's words and decides nothing about money.
- **The shop enforces one refund per order.** The desk supplies the same order ID on a retry.
- **The agent serves an API of its own.** The storefront posts to `http://127.0.0.1:8085/refund-requests` as its OpenAPI document says, and gets the same answer as these cells.
- **The reply is drafted on a template.** `reply.md` beside the source is the form of every reply.

## Where to go next

- [The desk's own screen](#/agents/examples/workflows/refund-desk?tab=trace) shows each request: the order, the two judgments, the decision.
- [Change the refund window](https://cernanto.com/examples/refund-desk#change-the-refund-window) in a separate, editable checkout to see what happens to a 45-day-old order.
- [Chat router](chat-router.md) and [Mail router](mail-router.md) send refund requests to this desk.
- [Examples](index.md) is the list of every example, with what each one shows.
