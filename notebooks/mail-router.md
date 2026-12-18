# Mail router: the shared mailbox, sorted

Every company has an `office@` address that somebody has to read. A worker follows the mailbox and hands each mail to the router. Two rules come first: a reply to a mail that another agent sent is left to that agent, and a mail with a PDF is a vendor's invoice and is forwarded to billing. Everything else gets one judgment. It runs on the sandbox, so it needs no account. It asks a model, so it needs a coding assistant connected in [Settings](#/settings/assistant).

It brings the refund desk, which listens on port 8085 of the machine the plane runs on, so one namespace of a plane runs it at a time.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

Installing the worker brings the router, its three handlers and the sandbox's mailboxes, shop and chat, and starts the worker on the company's mailbox.

```
$ cernanto deploy examples/workflows/mail-router/desk
```

## 2. Read the two sources

In the router, look at the order: "Two rules come first, then one judgment, and no judgment when a rule decided."

```
$ cernanto source examples/workflows/mail-router
$ cernanto source examples/workflows/mail-router/desk
```

## 3. Three mails arrive

A customer asks about an order. A vendor sends [an invoice](data/NP-2026-0417.pdf) as a PDF. Someone invites the company to speak at a meetup.

```
$ cernanto call examples/sandbox/inbox deliverMail address=office@acmeledgers.example mail:='{"from":{"address":"lena.fischer@example.com","name":"Lena Fischer"},"subject":"Where is my order?","text":"Hi, could you tell me where order A-1003 is? Thanks, Lena"}'
$ cernanto call examples/sandbox/inbox deliverMail address=office@acmeledgers.example mail:='{"from":{"address":"invoices@nordwind-paper.example","name":"Nordwind Paper GmbH"},"subject":"Invoice NP-2026-0417","text":"Please find attached our invoice NP-2026-0417."}' --file mail.attachments.0=notebooks/data/NP-2026-0417.pdf
$ cernanto call examples/sandbox/inbox deliverMail address=office@acmeledgers.example mail:='{"from":{"address":"sam.ortiz@example.org","name":"Sam Ortiz"},"subject":"Speaking opportunity","text":"Would someone from Acme Ledgers speak at our bookkeeping meetup in November?"}'
```

## 4. See where each went

Give the desk about a minute. The first cell shows the company's mailbox: among the sent mails, the reply to Lena with her order's status. The second shows the billing mailbox: the forwarded invoice, with its PDF. The third shows the triage channel: the invitation, for a person.

```
$ cernanto call examples/sandbox/inbox listMails
$ cernanto call examples/sandbox/inbox listMails account=billing
$ cernanto call examples/sandbox/chat read chat="#triage"
```

Open [Calls](#/agents/examples/workflows/mail-router?tab=calls) and compare the invoice with the meetup invitation. Which trace contains a classification? The PDF alone satisfied the forwarding rule. For the invitation the code needed a judgment about the words. [How a decision picks a branch](https://cernanto.com/docs/how-it-works#decision-models-jev-and-llms)

## What this shows

- **Rules before judgments.** The invoice was forwarded with no model asked: a rule decided it.
- **A file travels as it arrived.** The PDF in the billing mailbox is the vendor's file, byte for byte.
- **Agents share a mailbox without colliding.** A reply to a mail that another agent sent is left for that agent.
- **The handlers know no channel.** The same three sit behind the chat router.

## Where to go next

- [The router's own screen](#/agents/examples/workflows/mail-router?tab=calls) lists every mail it routed.
- [Invoice approval](invoice-approval.md) is the desk that picks up the forwarded invoice.
- [Examples](index.md) is the list of every example, with what each one shows.
