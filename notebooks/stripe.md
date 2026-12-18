# Stripe: a service by its npm package

Stripe publishes a client library on npm. One line of this agent's source names that package, and your coding assistant writes the calls from Stripe's own documentation. It refunds a payment once for each order, answers a payment's status, and waits for the next payment event. It needs a Stripe account of your own, in Stripe's test mode.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/connections/stripe
```

## 2. Read its source

The line that connects it is `npm:stripe@^22`, under `Uses:`. Look for the sentence about refunds: a refund is made once for an order, however often it is asked for.

```
$ cernanto source examples/connections/stripe
```

## 3. See its functions

The contract lists what the compile wrote: each function with what it takes and what it answers.

```
$ cernanto contract examples/connections/stripe
```

## 4. Connect your account

Nothing is set up in advance. The first call that needs the key asks for it, and the ask carries the steps for Stripe's dashboard: create a restricted key in test mode, and paste it. The ask shows on [the agent's Settings tab](#/agents/examples/connections/stripe?tab=settings), and the Overview button in the rail counts it. From a terminal:

```text
cernanto auth login examples/connections/stripe
```

## 5. Use it

Use a disposable test payment in a Stripe sandbox. Replace the `pi_` placeholder in both cells. Try the status lookup first. If it waits, open [Settings](#/agents/examples/connections/stripe?tab=settings) and answer the request there. [Why the call waits for a key](https://cernanto.com/docs/accounts-and-sign-ins#the-call-parks-until-the-operator-answers)

<!-- lab manual: needs a test payment of your own Stripe account -->

```
$ cernanto call examples/connections/stripe paymentStatus id=pi_YOUR_PAYMENT
```

The next cell requests a real operation in test mode. It refunds 100 minor units, €1 for a euro payment. Use a fresh order ID for a new test payment. If you repeat the same request within the provider’s retry window, compare the refund IDs and check the payment in the sandbox.

<!-- lab manual: refunds part of a test payment of your own Stripe account -->

```
$ cernanto call examples/connections/stripe refundPayment paymentId=pi_YOUR_PAYMENT orderId=A-1007 amount:=100
```

## What this shows

- **The package is the connection.** Its version is pinned in the agent's own package, and the agent's tests ran against the real Stripe before it shipped.
- **The key stays out of the notebook.** The agent gets it from the plane’s auth agent to create the Stripe client.
- **The order ID identifies the request.** The provider can recognize a retry while it keeps that key.

## Where to go next

- [Refund desk](refund-desk.md) is the workflow that this agent serves in its real form.
- [Examples](index.md) is the list of every example, with what each one shows.
