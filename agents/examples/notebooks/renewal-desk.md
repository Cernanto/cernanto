# Renewal desk: a negotiation by mail that can take a week

A yearly contract is about to end. Someone mails the provider for a quote, waits for the answer, counters when it is too high, and records how it ended. This agent does that. Each wait is up to a week. It runs on the sandbox, so it needs no account. It asks a model to read each answer, so it needs a coding assistant connected in [Settings](#/settings/assistant).

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

Installing it brings the sandbox's customer records, which hold the contracts, and its mailboxes and chat.

```
$ cernanto deploy examples/workflows/renewal-desk
```

## 2. Read its source

It is the conversation in order: mail, wait, read the quote, accept or counter once, wait again, record. The rule is in it too: a quote at or below the target price is accepted.

```
$ cernanto source examples/workflows/renewal-desk
```

## 3. See which contracts are due

Four contracts are seeded. Each ends a number of days after the day the sandbox was installed, so the dates you see follow your own.

```
$ cernanto call examples/workflows/renewal-desk contractsDueForRenewal days:=200
```

## 4. Crash the desk between two quotes

Use a fresh demo namespace with sandbox mail and chat. You play Henrik at Fjord Logistics. His first quote for `C-2025-003` is €27,500. The desk can accept €25,000. If it crashes after making a counteroffer, will Henrik get a second one?

1. Start the renewal once. The `&` leaves it open. Wait for the desk to send its request and start waiting for mail.
2. Deliver Henrik’s first quote once. Repeat only `listMails` until you find the €25,000 counteroffer in the sent mail. Note its message ID.
3. Check [the desk’s trace](#/agents/examples/workflows/renewal-desk?tab=trace) for the second wait. **Run all** pauses before the crash. Run the crash cell yourself and wait for the new process to be ready.
4. Deliver Henrik’s acceptance within the ten-minute window. The original call should finish at €25,000.

```
$ cernanto call examples/workflows/renewal-desk renewContract contractId=C-2025-003 replyWindowMinutes:=10 &
$ cernanto call examples/sandbox/inbox deliverMail address=office@acmeledgers.example mail:='{"from":{"address":"henrik.aas@fjordlogistics.example","name":"Henrik Aas"},"subject":"Re: Renewal quote for contract C-2025-003","text":"Hello, for the coming year we can offer 27500 EUR. Regards, Henrik"}'
$ cernanto call examples/sandbox/inbox listMails
$ cernanto crash examples/workflows/renewal-desk
$ cernanto call examples/sandbox/inbox deliverMail address=office@acmeledgers.example mail:='{"from":{"address":"henrik.aas@fjordlogistics.example","name":"Henrik Aas"},"subject":"Re: Renewal quote for contract C-2025-003","text":"Understood. We can do 25000 EUR for the year."}'
$                                                       # the desk answers how the renewal ended
{"contractId":"C-2025-003","outcome":"renewed","price":25000}
```

## 5. See what it recorded

Check the sent mail for this negotiation. Expect one request, one counteroffer with the ID you noted, and one acceptance. Compare the price on the contract with the message to its owner.

```
$ cernanto call examples/sandbox/inbox listMails
$ cernanto call examples/sandbox/crm getContract id=C-2025-003
$ cernanto call examples/sandbox/chat read chat="#renewals"
```

## What this shows

- **A week's wait is one sentence.** The call waits on the mail, and nothing runs meanwhile.
- **Recovery resumes the negotiation.** The journal supplies the first quote and the recorded answers to the earlier sends. The desk can continue with its [second wait](https://cernanto.com/docs/waiting#which-kind-holds-a-wait). Starting a new renewal would send a new request.
- **The model reads the answer.** Whether a mail quotes a price or refuses. What to do with the price is a comparison with the target.

## Where to go next

- [The desk's own screen](#/agents/examples/workflows/renewal-desk?tab=trace) shows the whole negotiation as one conversation.
- [Approval](approval.md) is the smallest call that waits for a person.
- [Examples](index.md) is the list of every example, with what each one shows.
