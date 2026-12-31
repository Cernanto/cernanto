# Mail router · Which email belongs in billing?

An order question, a PDF invoice and a speaking invitation arrive at the same address. Predict which message gets forwarded before a model reads it.

Use a fresh sandbox with simulated mail and chat. Installing the worker starts it. The router can use your [connected assistant](#/settings/assistant). Press **Shift+Enter** to step through.

## 1. Start Mail router

The worker starts listening immediately. It can also read mail from the past day. Use an empty practice mailbox for this experiment.

```
$ cernanto deploy examples/sandbox/inbox examples/sandbox/chat examples/workflows/mail-router/desk
```

## 2. Read the two sources

In the router, look at the order: "Two rules come first, then one judgment, and no judgment when a rule decided."

```
$ cernanto source examples/workflows/mail-router
$ cernanto source examples/workflows/mail-router/desk
```

A matching invoice can go straight to billing before any classification.

```ts
if (await forwardToBilling(mail, billingAddress, account)) return 'forwarded';
```

[See the surrounding TypeScript](#/agents/examples/workflows/mail-router?tab=code&file=code/index.ts&line=267)

---

## 3. Deliver three messages

Open [Lena’s question](data/where-order.json), [the invoice email](data/forward-invoice.json) with its [PDF](data/NP-2026-0417.pdf), and [the speaking invitation](data/invite.json). Which message would you forward before reading its text?

```
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/where-order.json
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/forward-invoice.json --file mail.attachments.0=notebooks/data/NP-2026-0417.pdf
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/invite.json
```

## 4. See where each went

The first cell waits up to a minute for the invitation to appear in the triage channel. Check the company mailbox for the reply to Lena and the billing mailbox for the forwarded PDF. If the worker needs more time, repeat only the cells that read the mailboxes.

```
$ cernanto call examples/sandbox/chat transcript chat="#triage" minMessages:=1
$ cernanto call examples/sandbox/inbox listMails
$ cernanto call examples/sandbox/inbox listMails account=billing
```

Open [Calls](#/agents/examples/workflows/mail-router?tab=calls) and compare the invoice with the meetup invitation. Which trace contains a classification? The PDF alone satisfied the forwarding rule. For the invitation the code needed a judgment about the words. [How a decision picks a branch](https://cernanto.com/docs/how-it-works#decision-models-jev-and-llms)

> Try a fourth message with a different subject. In [Calls](#/agents/examples/workflows/mail-router?tab=calls), see whether the router needed a model. Check the recipient as well as the decision.

---

**[Process the invoice in billing](invoice-approval.md)** · [All examples](index.md)
