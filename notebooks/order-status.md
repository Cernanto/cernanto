# Order status · Whose order is it?

Lena gives an order number. Erik asks for news without naming an order. A stranger asks the same question. How much can the shop tell each of them?

Use a [connected assistant](#/settings/assistant) and simulated orders. The agent drafts a reply. It sends nothing. Press **Shift+Enter** to step through.

## 1. Start Order status

The shop includes practice orders for Lena and Erik.

```
$ cernanto deploy examples/workflows/order-status
```

## 2. Ask as three customers

The shop recognizes Lena by email and returns the status of the order she named. It recognizes Erik by his chat handle. Since he didn’t give an order number, he gets his most recent order. The shop doesn’t recognize the third person, so the reply includes `"foundOrder":false`.

```
$ cernanto call examples/workflows/order-status orderStatus email=lena.fischer@example.com message="Where is my order A-1003?"
$ cernanto call examples/workflows/order-status orderStatus chatHandle=erik message="any news on my order?"
$ cernanto call examples/workflows/order-status orderStatus email=nobody@example.net message="where is my order?"
```

Compare `foundOrder` on Lena’s reply and the stranger’s. If you were writing a router, which field would you check before sending the reply? Open [the contract](#/agents/examples/workflows/order-status?tab=contract) and find the boolean that lets either router make that choice without interpreting the wording. [How a caller uses a contract](https://cernanto.com/docs/contracts#the-contract-derived-from-the-code)

---

## 3. Who sends the reply?

One sentence keeps it reusable: "Send nothing: whoever asked you sends the words, by mail or in chat."

```
$ cernanto source examples/workflows/order-status
```

The lookup starts with the caller’s identity. The desk then searches that customer’s orders.

```ts
const orders = await listCustomerOrders(mail, handle);
```

[See the surrounding TypeScript](#/agents/examples/workflows/order-status?tab=code&file=code/index.ts&line=50)

> Ask as the stranger again and include Lena’s order number. Check **Found Order**. A real app must supply a verified identity. The practice fields let you play each person.

---

**[Send these replies through a chat worker](chat-router.md)** · [All examples](index.md)
