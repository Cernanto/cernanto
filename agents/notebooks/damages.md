# 5 · The broken mugs

A customer bought six mugs at €12 each. What if they claim seven broke? What if two broke and the server crashes after the refund?

## Meet the shop

This practice shop has one current order. Use it on your own. Step through the cells individually to catch the refund in progress. The provider, order book and email outbox are all simulated. No money or mail leaves the demo.

```
$ cernanto deploy examples/workflows/mug-refund
$ cernanto call examples/sandbox/mug-shop newOrder
```

Find **6** mugs at **€12** each. The outbox starts paused so you can take your time.

---

# 1. Seven broken, six bought

Run the customer’s message. The model reads what they want and how many broke. Which check must still happen in code?

```
$ cernanto call examples/workflows/mug-refund claim message="Seven mugs arrived broken. Please don’t send replacements. Just credit my card."
$ cernanto call examples/sandbox/mug-shop status
```

> **Declined.** The shop should show **Payment Requests 0**. No money moved.

Look for `count > order.mugs` in [the compiled guard](#/agents/examples/workflows/mug-refund?tab=code&file=code/index.ts&line=73). The model can misread the message. It cannot change the quantity in the order.

---

# 2. Two broken. Stop after payment.

For **Map** and **crash**, select the command and press **Shift+Enter** or the orange play button in the toolbar.

1. Submit the two-mug claim **once**. At **Wait for outbox**, leave the call running.
2. Run the Map. Select the orange line between **mug-refund** and **mug-shop**. One **1** marks your claim. The other marks its call to the shop.
3. Run **Status**. Remember the payment receipt. The provider has paid €24, but the shop hasn’t recorded it yet.
4. Crash the refund agent and wait for the new process. Run **Open outbox** once. The original claim can now finish.

```
$ cernanto call examples/workflows/mug-refund claim message="Two mugs arrived broken. Please don’t send replacements. Just credit my card." &
$ cernanto map examples/workflows/mug-refund
$ cernanto call examples/sandbox/mug-shop status
$ cernanto crash examples/workflows/mug-refund
$ cernanto call examples/sandbox/mug-shop openOutbox
$ # expand Raw below to see the receipt
```

## Did the customer get paid twice?

Scroll up to the two-mug claim. Wait for **refunded**, then run **Status** below. Compare the two receipts.

**Used Run all?** The Map shows the agents now, so the active badges will be gone. Each **Status** reply is a snapshot. The first shows the moment just after payment. The second shows the recovered order. To see the call waiting, start a new order and step through section 2 by hand.

```
$ cernanto call examples/sandbox/mug-shop status
```

> **The proof is Payment Requests.** If it stayed at **1**, the recovered call didn’t ask for the money again.

| Check both Status replies | Before the crash | After recovery         |
| ------------------------- | ---------------- | ---------------------- |
| Payment requests          | 1                | 1                      |
| Refunded                  | €24              | €24                    |
| Payment receipt           | Note the ID      | Same ID                |
| Recorded receipt          | none             | Same ID as the payment |
| Emails sent               | 0                | 1                      |

In the original conversation, find the recovery step and count the refund requests. Cernanto recorded the payment reply in the journal. The new process reused that reply.

**Optional.** If the provider acts but the reply is lost **before** it is recorded, a retry can reach the provider. This shop also uses the order number as a retry key. On the Map, select **mug-shop** and choose **Source** to inspect the rule.

## Optional · What did both claims cost?

Check **Active in**. If it still shows 1, the claim is still running. Watch for it to return to zero. **AI cost** is the running total for this agent, including the first claim. The website estimates it for practice. The shop’s receipt tells you how much was refunded.

```
$ cernanto ls examples/workflows/mug-refund
```

To test a second request, open the simulated mug shop and call `refund` with the same order number and €24. Read the status again. The shop now shows two requests, one payment and the original receipt.

To try a different amount, change “Two” to “Three” in the second claim and choose **Run → Run all cells**. The shop starts a new order. Look for €36 in its last status reply. The table above shows the original two-mug claim.

If a paid claim is still waiting, run **Open outbox** once. Wait for the original claim to finish. To repeat the experiment, run **New order**.

---

# Where do you want to go?

You’ve read English, inspected TypeScript, tested a price rule and recovered a payment.

- **Write an agent.** [Try a small rule of your own](mine.md) or [choose a project](menu.md).
- **Keep exploring.** Connect to a web API, call an MCP tool and read actual PDFs in the next lesson.

**[Continue to 6 · Connect to other services](external.md)**
