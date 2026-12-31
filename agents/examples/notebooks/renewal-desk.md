# Renewal desk · Will Henrik get two counteroffers?

Henrik quotes €27,500. Your limit is €25,000. Interrupt the negotiation after the counteroffer, then check his mailbox for duplicates.

Use simulated mail and chat in a fresh demo. Your [connected assistant](#/settings/assistant) reads each reply. Press **Shift+Enter** to step through.

## 1. Start Renewal desk

Installing the desk also sets up the sandbox’s customer records, mailboxes and chat. The contracts are in the customer records.

```
$ cernanto deploy examples/sandbox/inbox examples/sandbox/chat examples/workflows/renewal-desk
```

## 2. See which contracts are due

The sandbox includes four contracts. Their end dates depend on when you installed it, so the dates you see may differ.

```
$ cernanto call examples/workflows/renewal-desk contractsDueForRenewal days:=200
```

---

## 3. How high can the counteroffer go?

Follow the negotiation in order. The desk sends an email, waits for a quote and reads it. It accepts any quote at or below the target price. Otherwise it makes one counteroffer, waits for a reply and records the result.

```
$ cernanto source examples/workflows/renewal-desk
```

The model reads Henrik’s offer. Code compares it with the target in the contract.

```ts
} else if (first.price <= contract.targetPrice) {
  await email.reply(first.messageId, `Thank you. We accept your quote of ${first.price} ${contract.currency} for the renewal.`);
  outcome = { outcome: 'renewed', price: first.price };
```

[See the surrounding TypeScript](#/agents/examples/workflows/renewal-desk?tab=code&file=code/index.ts&line=169)

---

## 4. Crash the desk between two quotes

You play Henrik at Fjord Logistics. His first quote for `C-2025-003` is €27,500. The desk can accept €25,000. If it crashes after making a counteroffer, will Henrik get a second one?

1. Start the renewal once. The `&` leaves it open. Wait for the desk to send its request and start waiting for mail.
2. Deliver [Henrik’s first quote](data/quote.json) once. Repeat only `listMails` until you find the €25,000 counteroffer in the sent mail. Note its message ID.
3. Check [the desk’s trace](#/agents/examples/workflows/renewal-desk?tab=trace) for the second wait. **Run all** pauses before the crash. Run the crash cell yourself and wait for the new process to be ready.
4. Deliver [Henrik’s acceptance](data/accept.json) within the ten-minute window. The original call should finish at €25,000.

```
$ cernanto call examples/workflows/renewal-desk renewContract contractId=C-2025-003 replyWindowMinutes:=10 &
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/quote.json
$ cernanto call examples/sandbox/inbox listMails
$ cernanto crash examples/workflows/renewal-desk
$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/accept.json
$                                                       # the desk answers how the renewal ended
{"contractId":"C-2025-003","outcome":"renewed","price":25000}
```

---

## 5. See what it recorded

Check the sent mail for this negotiation. Expect one request, one counteroffer with the ID you noted, and one acceptance. Compare the price on the contract with the message to its owner.

```
$ cernanto call examples/sandbox/inbox listMails
$ cernanto call examples/sandbox/crm getContract id=C-2025-003
$ cernanto call examples/sandbox/chat read chat="#renewals"
```

> Look for one counteroffer in the sent mail and **25000** on the contract. Starting another negotiation creates new mail. A recovered call resumes the earlier conversation.

---

**[Recover a reminder after a crash](support-follow-up.md)** · [All examples](index.md)
