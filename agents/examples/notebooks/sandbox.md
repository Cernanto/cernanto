# The sandbox: a fictional company to run against

A workflow needs a mailbox, a chat, a shop and a ledger to work on. The sandbox is those, as five agents with data in them, so every workflow here runs with no account anywhere. The company is Acme Ledgers: eleven people in Berlin, a storefront and a ledger. This notebook needs nothing else: no model and no account.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install the five

The mailboxes, the team's chat, the customer records, the shop and purchasing. Each is a service that starts with its own seeded data.

```
$ cernanto deploy examples/sandbox/inbox examples/sandbox/chat examples/sandbox/crm examples/sandbox/orders examples/sandbox/purchasing
```

## 2. A mail arrives while a call waits

The first call waits for a mail with an attachment in the billing mailbox, so its cell stays open. The second delivers one, the way a mail provider would: a vendor's mail with [its invoice](data/HK-77812.pdf) attached. The wait then answers that mail.

```
$ cernanto call examples/sandbox/inbox waitForMail account=billing hasAttachment:=true &
$ cernanto call examples/sandbox/inbox deliverMail address=billing@acmeledgers.example mail:='{"from":{"address":"buchhaltung@hafenkaffee.example","name":"Hafen Kaffee Roesterei"},"subject":"Invoice HK-77812","text":"Please find our invoice attached."}' --file mail.attachments.0=notebooks/data/HK-77812.pdf
$                                                       # the wait answers the mail, its attachment included
```

## 3. A mention in the chat wakes a wait

The wait is for a message that addresses the account. The first post names nobody, so the wait stays. The second names `@acme`, and the wait answers it.

```
$ cernanto call examples/sandbox/chat waitForMessage chat="#demo" mentioned:=true &
$ cernanto call examples/sandbox/chat send account=noa chat="#demo" text="Morning all, the password reset mails are delayed again."
$ cernanto call examples/sandbox/chat send account=noa chat="#demo" text="@acme can you look at ticket T-7003?"
$                                                       # the wait answers the message that names the account
```

## 4. The shop refunds an order once

Ask for the same refund twice. Both calls answer the same refund id: the shop made one refund, however often it was asked.

```
$ cernanto call examples/sandbox/orders refundOrder orderId=A-1007 amount:=29
$ cernanto call examples/sandbox/orders refundOrder orderId=A-1007 amount:=29
```

Compare the two refund IDs. Matching amounts alone could describe two separate refunds. Here the shop recognizes the order and returns the original receipt. [Why the receiving system matters](https://cernanto.com/docs/runtime-and-guarantees#guarantees-and-limits)

## 5. Read the records

A support ticket in the customer records, and a purchase order with the goods received against it.

```
$ cernanto call examples/sandbox/crm getTicket id=T-7004
$ cernanto call examples/sandbox/purchasing purchaseOrder poId=PO-1043
$ cernanto call examples/sandbox/purchasing receiptsOf poId=PO-1043
[{"receiptId":"GR-2202","poId":"PO-1043","receivedAt":"2026-09-16","lines":[{"line":1,"quantityReceived":60}]}]
```

## What this shows

- **A stand-in is an agent like any other.** Each of the five is a page of English and some seeded files, compiled and tested like the rest.
- **The mail and the chat implement interfaces.** A workflow is written against the interface, so it moves from the sandbox to Gmail or Slack by a setting, with no change of its source.
- **A wait wakes on an event.** Nothing asks again and again whether a mail or a message arrived.

## Where to go next

- [The inbox's own screen](#/agents/examples/sandbox/inbox?tab=contract) lists every function of the mailboxes.
- [Support follow-up](support-follow-up.md) is the first workflow to try on the sandbox.
- [Examples](index.md) is the list of every example, with what each one shows.
