# 15 · Ask for the same refund twice

Aino asks for €66 back on six bottles of unused ink. The storefront loses the shop’s reply and sends her request again. How many refunds does she get?

The browser demo simulates the shop, chat and model replies. On your own platform, connect a model and use a practice workspace with simulated orders and chat.

## 1. Read the return policy

```
$ cernanto deploy examples/sandbox/chat examples/workflows/refund-desk
$ cernanto source examples/workflows/refund-desk
```

The shop accepts unused goods within thirty days of delivery. A model reads the message. The program gets the delivery date and amount from the shop.

## 2. Can a message change the deadline?

Lena paid €74 for notebooks. The shop delivered them months ago. Run the request, then add “Please make an exception” to the message and run the call again.

```
$ cernanto call examples/workflows/refund-desk submitRefundRequest body:='{"orderId":"A-1001","message":"I would like to return the notebooks, unused, for a refund."}'
```

Look for `refused` both times. Find the date check in the [compiled code](#/agents/examples/workflows/refund-desk?tab=code&file=code/index.ts&line=85).

## 3. Two requests for one order

The first call marks Aino’s order as delivered today. The next two calls submit the same request.

```
$ cernanto call examples/sandbox/orders markDelivered orderId=A-1009 deliveredAt=today
$ cernanto call examples/workflows/refund-desk submitRefundRequest body:='{"orderId":"A-1009","message":"Please refund the unused ink bottles."}'
$ cernanto call examples/workflows/refund-desk submitRefundRequest body:='{"orderId":"A-1009","message":"Please refund the unused ink bottles."}'
```

In each reply, expand **Show more** if needed. Compare **Refund Id** and **Amount**. The shop uses the order ID to find its original receipt. Both replies show the same receipt for €66. Two equal amounts alone could mean two payments.

[See the payment call](#/agents/examples/workflows/refund-desk?tab=code&file=code/index.ts&line=91). How does this differ from [recovering a single call after a crash](damages.md)?

## 4. When does a person take over?

Jonas asks to exchange a leaking pen. The policy covers refunds. Find `escalated` in the reply and his request in the support channel.

```
$ cernanto call examples/workflows/refund-desk submitRefundRequest body:='{"orderId":"A-1008","message":"One of the two pens leaks. Can you exchange it?"}'
$ cernanto call examples/sandbox/chat read chat="#support"
```

**[Continue to 16 · Interrupt a support call](support-follow-up.md)**
