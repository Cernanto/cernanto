# Sandbox · Did the shop refund €29 twice?

Grace wants €29 back. Submit the same request twice and compare the receipts. The rest of the recipe is optional. You can also deliver an invoice and wake a team chat in this fictional company.

You’re working with Acme Ledgers, a simulated company with a shop, mailboxes, chat, customer records and purchasing. No model or account is needed. Press **Shift+Enter** to step through.

## 1. Start the simulated company

Start the five services in a quiet namespace. The shop already knows Grace’s order, `A-1007`. No real money moves.

```
$ cernanto deploy examples/sandbox/inbox examples/sandbox/chat examples/sandbox/crm examples/sandbox/orders examples/sandbox/purchasing
```

## 2. The shop refunds an order once

Both calls ask the shop to refund the same €29 desk pad. Run the first call and note the receipt ID. Then run the second call.

```
$ cernanto call examples/sandbox/orders refundOrder orderId=A-1007 amount:=29
$ cernanto call examples/sandbox/orders refundOrder orderId=A-1007 amount:=29
```

Compare the two refund IDs. Matching amounts alone could describe two separate refunds. Here the shop recognizes the order and returns the original receipt. [Why the receiving system matters](https://cernanto.com/docs/runtime-and-guarantees#guarantees-and-limits)

```
$ cernanto source examples/sandbox/orders
```

**Who prevented the second payment?** You made two separate calls. The shop stored the receipt for this order and returned it on the second call. No process crashed. In the next recipe you’ll interrupt one call and see how Cernanto resumes it.

```ts
if (existing !== undefined) return { ...existing };
```

[See the surrounding TypeScript](#/agents/examples/sandbox/orders?tab=code&file=code/index.ts&line=464)

---

**Next, [crash the support desk](support-follow-up.md)** or keep exploring the simulated company below.

## Meet the rest of the company

The slash selects the sandbox group. Find the shop you just called. Which services could receive an email or a chat message? Sort by **Calls in** and compare the rows again after the waits below.

```
$ cernanto ls examples/sandbox/
```

## 3. Optional · Wake a waiting mailbox

The first cell waits for a message with an attachment in the billing mailbox. Leave it open and run the second cell to deliver the vendor’s email with [its invoice](data/HK-77812.pdf) attached. The first cell should now return that email.

```
$ cernanto call examples/sandbox/inbox waitForMail account=billing hasAttachment:=true &
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/beans-mail.json --file mail.attachments.0=notebooks/data/HK-77812.pdf
$                                                       # the wait answers the mail, its attachment included
```

## 4. A mention in the chat wakes a wait

The first post mentions nobody, so the call keeps waiting. The second mentions `@acme`. That’s the message the waiting call should return.

```
$ cernanto call examples/sandbox/chat waitForMessage chat="#demo" mentioned:=true &
$ cernanto call examples/sandbox/chat send account=noa chat="#demo" text="Morning all, the password reset mails are delayed again."
$ cernanto call examples/sandbox/chat send account=noa chat="#demo" text="@acme can you look at ticket T-7003?"
$                                                       # the wait answers the message that names the account
```

---

## 5. Read the records

Look up a support ticket in the customer records, then compare a purchase order with the goods received.

```
$ cernanto call examples/sandbox/crm getTicket id=T-7004
$ cernanto call examples/sandbox/purchasing purchaseOrder poId=PO-1043
$ cernanto call examples/sandbox/purchasing receiptsOf poId=PO-1043
[{"receiptId":"GR-2202","poId":"PO-1043","receivedAt":"2026-09-16","lines":[{"line":1,"quantityReceived":60}]}]
```

> The shop recognized a second request. What happens if the original request is still running when its process stops?

---

**[Interrupt a call after a message is posted](support-follow-up.md)** · [All examples](index.md)
