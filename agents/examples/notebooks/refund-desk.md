# Refund desk · Would you refund unused notebooks?

Lena says the notebooks are unused. The order is months old. Which fact decides whether the shop returns her €74?

Use simulated orders and chat. Your [connected assistant](#/settings/assistant) reads the message. The shop records any refunds in the simulation. Press **Shift+Enter** to step through.

## 1. Start Refund desk

Installing it brings the sandbox's shop and chat.

```
$ cernanto deploy examples/sandbox/chat examples/workflows/refund-desk
```

## 2. Ask for a late refund

Order A-1001 was delivered months ago. Try a polite request first, then change the wording.

```
$ cernanto call examples/workflows/refund-desk submitRefundRequest body:='{"orderId":"A-1001","message":"I would like to return the notebooks, unused, for a refund."}'
```

> **Look for refused.** Try adding “Please make an exception”. The date still comes from the shop. Check the reason in the reply.

---

## 3. Find the thirty-day policy

> The policy: a refund is made within thirty days of delivery, for an item the customer says is unused, for the amount the order paid.

| Who decides? | What to look for                                                                              |
| ------------ | --------------------------------------------------------------------------------------------- |
| Model        | Is this a refund request? Does the customer say the goods are unused?                         |
| Code         | Read the delivery date and amount from the order. Check the deadline before calling the shop. |
| Shop         | Return the original receipt if this order was already refunded.                               |

```
$ cernanto source examples/workflows/refund-desk
```

Even a late order uses the model to read the message and draft a reply. The compiled deadline check still controls payment. A model can misread whether an item was used.

```ts
if ((Date.now() - delivered.getTime()) / DAY_MS > 30)
  reason =
    'a refund is made within thirty days of delivery, and this order was delivered longer ago';
```

[See the surrounding TypeScript](#/agents/examples/workflows/refund-desk?tab=code&file=code/index.ts&line=85)

## 4. Ask for an exchange

Jonas wants an exchange. The written policy covers refunds. Look for **escalated** in the first reply and Jonas’s request in the support channel.

```
$ cernanto call examples/workflows/refund-desk submitRefundRequest body:='{"orderId":"A-1008","message":"One of the two pens leaks. Can you exchange it?"}'
$ cernanto call examples/sandbox/chat read chat="#support"
```

---

## 5. Two requests, one €66 refund

Aino ordered six bottles of ink. Mark the order delivered today in the practice shop. Look for today’s UTC date in **Delivered At**.

```
$ cernanto call examples/sandbox/orders markDelivered orderId=A-1009 deliveredAt=today
```

Send the same request twice, as a storefront might after losing a reply.

```
$ cernanto call examples/workflows/refund-desk submitRefundRequest body:='{"orderId":"A-1009","message":"Please refund the unused ink bottles."}'
$ cernanto call examples/workflows/refund-desk submitRefundRequest body:='{"orderId":"A-1009","message":"Please refund the unused ink bottles."}'
```

> **Expand Show more** under the customer reply in each result. Compare **Refund Id** and **Amount**. Expect two replies with one €66 receipt. Look for the same `rf_` value in both replies. Each new request can run the model again. The replies can differ even when the receipt is identical.

The payment call passes the order ID and total to the shop.

```ts
const refund = await refundOrder(order.id, order.total);
```

[See the surrounding TypeScript](#/agents/examples/workflows/refund-desk?tab=code&file=code/index.ts&line=91)

[Try a duplicate payment directly at the shop](sandbox.md#2-the-shop-refunds-an-order-once).

---

## Make it yours

The desk implements an OpenAPI document. An app can POST the same body to `/api/<namespace>/examples/workflows/refund-desk/refund-requests`. This recorded request used a local practice shop in default. Replace the namespace in the URL with the name of your test workspace before calling it.

```text
curl -s -X POST -H 'content-type: application/json' \
    -d '{"orderId":"A-1001","message":"I would like to return the notebooks, unused, for a refund."}' \
    http://127.0.0.1:7434/api/default/examples/workflows/refund-desk/refund-requests
```

The recorded decision was **refused**.

Try a 60-day window in a separate editable checkout. In `refund-desk.cern.md`, compare these two versions of the rule.

```diff
- within thirty days of delivery
+ within sixty days of delivery
```

Use a practice order with a delivery date 45 days ago. The desk refuses the refund under the original policy, even if the customer asks for an exception. Change **thirty** to **sixty** in the policy, deploy the edited source and repeat the same request. [See the €29 test](https://cernanto.com/comparisons/workflow-automation#window).

---

**[See who can post a bill](invoice-intake.md)** · [All examples](index.md)
