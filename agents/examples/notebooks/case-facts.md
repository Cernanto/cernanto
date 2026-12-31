# Case facts · What happened to the third notebook?

Jonas says only two notebooks arrived. Compare the order, the invoice and his email. What can the support desk establish without changing anything in the shop?

The shop and mailboxes are simulated. You don’t need a model or an account. Press **Shift+Enter** to step through.

## 1. Start Case facts

The practice shop has Jonas’s order. Its inbox holds his complaint. You can inspect both without changing them.

```
$ cernanto deploy examples/workflows/case-facts
```

## 2. Read one case

Read the order and the messages about it first. Compare the quantities. Then find Jonas’s orders by email and by chat handle.

```
$ cernanto call examples/workflows/case-facts getOrder orderId=A-1012
$ cernanto call examples/workflows/case-facts getOrderMails orderId=A-1012
$ cernanto call examples/workflows/case-facts getCustomerOrders email=jonas.berg@example.org
$ cernanto call examples/workflows/case-facts getCustomerOrders chatHandle=jonas
```

Jonas says two notebooks arrived. The order shows he paid for three. Did the email and chat lookups find the same orders? Now change the order ID in the first two cells to `A-1002`. Can you retrieve an order that no message mentions?

---

## 3. What can the desk change?

The first sentence sets the limit on what the agent can do. "Everything the shop holds about a customer's case, to read and never to change."

```
$ cernanto source examples/workflows/case-facts
```

The desk can read orders and mail. Its contract shows exactly what another agent can ask it to do.

```ts
export async function getOrderMails(orderId: string): Promise<OrderMail[]> {
```

[See the surrounding TypeScript](#/agents/examples/workflows/case-facts?tab=code&file=code/index.ts&line=181)

> Try giving an investigator just this read access. Inspect [the contract](#/agents/examples/workflows/case-facts?tab=contract) for a way to issue a refund.

---

**[See a loop investigate with read-only tools](loop-finds-out.md)** · [All examples](index.md)
