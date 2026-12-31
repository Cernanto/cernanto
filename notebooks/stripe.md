# Stripe · Have we already refunded this order?

Check a test payment, request a refund and compare the receipt on a retry. Which identifier does Stripe use to recognize it?

You can inspect the source and contract without credentials. For the last two calls use a Stripe test account in a separate namespace. You’ll refund part of a test payment. Press **Shift+Enter** to step through.

## 1. Start Stripe

```
$ cernanto deploy examples/connections/stripe
```

## 2. Read the English

Find `npm:stripe@^22` under `Uses:`. Then find the rule that limits each order to one refund, even if the request arrives several times.

```
$ cernanto source examples/connections/stripe
```

---

## 3. Inspect the contract

Read the contract to see what each function takes and what it returns.

```
$ cernanto contract examples/connections/stripe
```

The refund call uses the order as its idempotency key.

```ts
{ idempotencyKey: order },
```

[See the surrounding TypeScript](#/agents/examples/connections/stripe?tab=code&file=code/index.ts&line=121)

## 4. Check the test payment

Have a disposable, captured payment from your Stripe sandbox ready. The first lookup asks for a restricted test key. Follow the live prompt in [Stripe settings](#/agents/examples/connections/stripe?tab=settings). Enter the key there and put only the payment ID in the cell.

---

## 5. Try the test account

Replace `pi_YOUR_PAYMENT` in both cells. Confirm the payment succeeded before trying the refund. [Why a call waits for a key](https://cernanto.com/docs/accounts-and-sign-ins#the-call-parks-until-the-operator-answers)

<!-- lab manual: needs a test payment of your own Stripe account -->

```
$ cernanto call examples/connections/stripe paymentStatus id=pi_YOUR_PAYMENT
```

The next cell requests a real operation in test mode. It refunds 100 minor units, €1 for a euro payment. Use a fresh order ID for a new test payment.

<!-- lab manual: refunds part of a test payment of your own Stripe account -->

```
$ cernanto call examples/connections/stripe refundPayment paymentId=pi_YOUR_PAYMENT orderId=A-1007 amount:=100
```

> Retry promptly with identical arguments. Compare the two refund IDs in the Stripe test dashboard. Changing the order changes the key. A provider’s duplicate protection has limits.

## Verify an edit

**Only if you recompile.** The live tests refund two minor units on a captured test payment and exercise webhook delivery. Use synthetic `order_id` metadata. Before you deploy the edited source, replace `PILOT` with your test namespace and specify the payment.

```text
cernanto config -n PILOT examples/connections/stripe/tests payment=pi_YOUR_PAYMENT
```

---

**[Try duplicate refunds with no account](sandbox.md)** · [All examples](index.md)
