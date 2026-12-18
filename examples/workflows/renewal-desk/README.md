# Renewal desk

The person who renegotiates the yearly contracts: a vendor's support
contract in a company, the car insurance in a home. Given a contract
nearing its end, the desk mails the provider's contact for a renewal
quote and waits for the answer, up to a week; a quote at or below the
target price the CRM holds is accepted, a quote above it gets one
counter at the target and a second wait; the outcome, renewed at a
price, declined, or no answer, is recorded on the contract and the
owner is told on the renewals channel. The conversation an agent
starts, in order: send, wait, follow up, in the source and in the code.
The source is `../renewal-desk.cern.md`.

Everything below runs from the `agents/` folder against the dev
plane, on the sandbox CRM, inbox and chat, with no account.

## 1. Run it

```
$ cernanto deploy examples/workflows/renewal-desk
```

The contracts due, by the days asked for (thirty when none is given,
or the configuration's `examples/workflows/renewal-desk/notice-days`).
The sandbox CRM's four contracts end 30, 60, 120 and 180 days after
the day it starts, so the days you see follow your own; here it
started on 31 October 2026:

```
$ cernanto call examples/workflows/renewal-desk contractsDueForRenewal days:=200
[{"id":"C-2024-018","company":"Skandia Bygg AB","endAt":"2026-11-30","value":48000,"targetPrice":45000, ...},
 {"id":"C-2025-003","company":"Fjord Logistics AS","endAt":"2026-12-30","value":26500,"targetPrice":25000, ...}, ...]
```

Renew one, with a minute's reply window instead of a week; the call
parks on the provider's answer, which you play from a second terminal
by delivering the provider's mail into the sandbox inbox, in reply to
the quote request the desk sent:

```
$ cernanto call examples/workflows/renewal-desk renewContract contractId=C-2025-003 replyWindowMinutes:=1
                                                        # parks: the quote request is out, the desk waits
$ cernanto call examples/sandbox/inbox listMails
{"received":[...],"sent":[... {"messageId":"<c485458e-...@acmeledgers.example>","to":[{"address":"henrik.aas@fjordlogistics.example"}],"subject":"Renewal quote for contract C-2025-003", ...}]}
$ cernanto call examples/sandbox/inbox deliverMail --args '{"address":"office@acmeledgers.example","mail":{"from":{"address":"henrik.aas@fjordlogistics.example","name":"Henrik Aas"},"subject":"Re: Renewal quote for contract C-2025-003","text":"Hello, for the coming year we can offer 27500 EUR. Regards, Henrik","inReplyTo":"<c485458e-...@acmeledgers.example>"}}'
```

The quote is above the target, so the desk counters once and waits
again; answer at the target and the call returns:

```
$ cernanto call examples/sandbox/inbox listMails
{... "sent":[... {"messageId":"<7929f5b6-...@fjordlogistics.example>","subject":"Re: Renewal quote for contract C-2025-003","text":"Thank you for your quote. We can renew at 25000 EUR. Could you confirm that price?"}]}
$ cernanto call examples/sandbox/inbox deliverMail --args '{"address":"office@acmeledgers.example","mail":{"from":{"address":"henrik.aas@fjordlogistics.example","name":"Henrik Aas"},"subject":"Re: Renewal quote for contract C-2025-003","text":"Understood. We can do 25000 EUR for the year.","inReplyTo":"<7929f5b6-...@fjordlogistics.example>"}}'
$                                                       # the first terminal answers:
{"contractId":"C-2025-003","outcome":"renewed","price":25000}
$ cernanto call examples/sandbox/crm getContract id=C-2025-003
{"id":"C-2025-003", ..., "renewal":{"outcome":"renewed","price":25000}}
$ cernanto call examples/sandbox/chat read chat="#renewals"
[... {"from":{"name":"acme"},"text":"Ines Moreau: the renewal of contract C-2025-003 (Fjord Logistics AS) is renewed at 25000 EUR."}]
```

A second quote still above the target, or a refusal, declines the
renewal; no answer within the window is recorded as no answer. The
trace reads the whole call as a conversation: the contract read, the
mail sent, the wait from the position of that mail, the quote read by
one judgment, the counter, the second wait, the outcome recorded, the
post.

## 2. Interrupt it

Try the [Renewal desk notebook](../../notebooks/renewal-desk.md) or
start a negotiation in a fresh demo with sandbox mail and chat.
Run the first command in one terminal. In a second, deliver Henrik’s
first quote once the request has gone out. Repeat just `listMails`
until the €25,000 counteroffer appears. Note its message ID.

While the desk waits for a second quote, crash it. Wait for the
replacement to be ready, then deliver Henrik’s acceptance.

```
$ cernanto call examples/workflows/renewal-desk renewContract contractId=C-2025-003 replyWindowMinutes:=10
                                                        # parks waiting for the first quote
$ cernanto call examples/sandbox/inbox deliverMail address=office@acmeledgers.example mail:='{"from":{"address":"henrik.aas@fjordlogistics.example","name":"Henrik Aas"},"subject":"Re: Renewal quote for contract C-2025-003","text":"Hello, for the coming year we can offer 27500 EUR. Regards, Henrik"}'
$ cernanto call examples/sandbox/inbox listMails
$ cernanto crash examples/workflows/renewal-desk
$ cernanto call examples/sandbox/inbox deliverMail address=office@acmeledgers.example mail:='{"from":{"address":"henrik.aas@fjordlogistics.example","name":"Henrik Aas"},"subject":"Re: Renewal quote for contract C-2025-003","text":"Understood. We can do 25000 EUR for the year."}'
$                                                       # the original call answers
{"contractId":"C-2025-003","outcome":"renewed","price":25000}
$ cernanto call examples/sandbox/inbox listMails
$ cernanto call examples/sandbox/crm getContract id=C-2025-003
```

Check for one counteroffer with the same ID, one acceptance and a
renewed contract at €25,000.

## 3. The settings

The reply window is `examples/workflows/renewal-desk/reply-window-minutes` (a week when
unset), the notice days `examples/workflows/renewal-desk/notice-days` (thirty), the renewals
channel `examples/workflows/renewal-desk/channel` (`#renewals`), the mail provider
`interfaces/email/default` and the chat provider `interfaces/chat/default`.

## The real forms

The company's: `interfaces/email/default` to `examples/connections/google/gmail`,
`interfaces/chat/default` to `examples/connections/slack`, and the CRM to
`examples/connections/hubspot` behind the contracts. The homelab's: the
contracts are the person's subscriptions and insurances in a granted
JSON file, and the owner is told on their phone through
`examples/connections/ntfy`.
