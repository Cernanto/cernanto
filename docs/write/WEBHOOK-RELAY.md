# The webhook relay: receive webhooks with no public address

[Documentation](../README.md) · [Project README](../../README.md)

Say you want your agent to act the moment a payment succeeds, and send a concert ticket while the buyer is still looking at the confirmation page. The payment provider will tell you by posting a webhook, but only to a public address: a DNS record, a certificate, an open port in the firewall and a server that stays up to listen. After that comes code over the provider's SDK that registers the endpoint and checks each delivery's signature before it hands the event to whatever is waiting for it. So people often give up and poll: a timer asks the provider's API every minute whether anything happened, the buyer waits up to that minute, and the timer goes on asking all night when nothing does. A tunnel such as ngrok or Cloudflare Tunnel is the fair middle way: it gives you a public address in one command, and each delivery still lands in a web server you run, outside the code that's waiting for it.

In Cernanto, a new programming language written in plain English, the same job takes one grant, `Uses: cernanto/webhook`, and the sentences that say what a delivery does. The relay at `hooks.cernanto.com`, the URL, TLS and the socket belong to the platform. Your plane, the Cernanto runtime on your laptop or your servers, opens a socket out to the relay, so nothing inbound opens and your side needs no DNS record and no certificate. The delivery lands in a wait inside the agent's own code, and what that code answers is the provider's HTTP response. In the run recorded below, an example agent ran on a laptop while curl played the provider. It posted a `payment.succeeded` event to the agent's URL and got back `HTTP/1.1 200 OK` with the body `payment.succeeded`, which is also what the agent's wait answered. An agent shouldn't need a server of its own to hear that a payment went through.

## The source and the code it became

The basics' hook example is a complete webhook consumer. Here's its source without its license ([`hook.cern.md`](../../agents/examples/basics/hook.cern.md)):

```md
# Hook

Uses: cernanto/webhook

Take the deliveries a provider posts and answer each one's event. When
asked for the url, answer the url a provider posts its deliveries
to. When asked for the next delivery, wait for it and answer the value
of its body's "event" field, or "unknown" when the body has none or
that field is not text; the provider's own request gets the same
answer.

## Tests

Ask the agent for its url and for the next delivery, post one there
with a plain http request the way a provider would while the wait is
open, and check that the wait and the response both give the
delivery's event.
```

This is `code/index.ts` from its package, `agents/examples/basics/.cern/hook.cern`: the import and the function that waits, with the doc comments and debug lines left out.

```ts
import { ackEvent, sourceUrl, waitForEvent } from './agents/cernanto-webhook.js';
...
export async function nextDelivery(): Promise<string> {
  const delivery = await waitForEvent(undefined, 60 * 60 * 1000);
  if (delivery === null) throw new Error('no delivery arrived in time');
  const body = delivery.body;
  let event = 'unknown';
  if (typeof body === 'object' && body !== null && 'event' in body) {
    const field = (body as { event?: unknown }).event;
    if (typeof field === 'string') event = field;
  }
  await ackEvent(delivery.id, 200, 'text/plain', undefined, event);
  return event;
}
```

The `Uses:` line became the import. The other function, `url`, returns what the webhook agent's `sourceUrl` answers. The clause "the provider's own request gets the same answer" became the last two statements. `ackEvent` sends `event` to the provider with status 200 as a `text/plain` body, and `return` gives the same variable to whoever called. The compile made those choices once, including the hour-long wait where the source names no time. The package records the model that made them, `claude-sonnet-5-5` at `medium` effort.

A second session, which never saw this code, wrote the test the `## Tests` paragraph asks for. While a wait is open, the test posts `{"event":"order.created","id":7}` to the URL with `fetch`, the way a provider does. Then it checks that the wait and the response both carry `order.created`. The tester on the plane ran it through the relay, and the package records that it passed on 2026-11-11. When a test fails, the triage sends the failure back to whichever side is at fault, the code or the test, and the round runs again.

From then on, every delivery runs this code and asks no model anything. An agent whose source asks for a judgment does ask a model at run time, and a fresh judgment can still vary or be wrong. But that answer is typed and lands in a branch the code wrote, so it can't add a step or reach a tool the source didn't name.

## How a delivery travels

```text
provider        POST https://hooks.cernanto.com/c/<channel>/<segment>
   |
relay           holds the provider's request open, 30 seconds at most,
   |            and sends the delivery down the sockets your plane opened
webhook agent   hands it to the waits open for <segment>,
   |            or keeps it 30 seconds for the next wait
your agent      the wait answers, and your code acknowledges
   |
relay           answers the provider with that acknowledgement
```

The URL names your plane and your agent. Its channel is the SHA-256 hash of the plane's relay token. That token is a secret `cernanto/auth` mints the first time it's asked for and serves only to the webhook agent, so a plane has one channel. The URL's last segment is the agent's whole id with each slash written as two dashes: `examples/basics/hook` in the namespace `default` becomes `default--examples--basics--hook`. If that spelling is longer than the relay's limit of 64 characters, it becomes its first 29 characters, three dashes and the first 32 hex digits of the whole id's SHA-256 hash.

The webhook agent, [`cernanto/webhook`](../../cernanto/webhook.cern.md), is a job. Each copy of it holds a WebSocket out to `wss://hooks.cernanto.com/connect` and presents the token. When a socket closes, the copy opens another. The relay sends each delivery down the plane's sockets, and the webhook agent hands it to every wait open for the agent the delivery names.

Two clocks are at work. The hour in the hook's code is how long its wait stays open for a delivery to arrive. The thirty seconds start when a provider posts. The relay holds the provider's request that long. The webhook agent also keeps a delivery that no wait has taken for that long, in its memory, and hands it to the next wait that opens, oldest first. The first acknowledgement is the one the provider gets. When nothing acknowledges within the thirty seconds, the relay answers 503, its word to retry. When no socket of the channel is attached at all, as when your plane is off, the relay answers 503 at once. Most providers wait only a few seconds for an answer (the webhook agent's source counts three for Slack and ten for GitHub). So an agent that takes every delivery acknowledges each one before any slow work, and opens its next wait before that work too.

## Recorded: one delivery through the real relay

On 2026-12-05 we landed the hook example as it stands, with no compile, in a namespace of its own on our development plane, which runs on a laptop. We deleted it afterwards. Asked for its URL, it answered `https://hooks.cernanto.com/c/38028d8f…/docs-demo--examples--basics--hook`, and the last segment carries the namespace, `docs-demo`. The channel is shortened here because it's the plane's channel: it's 64 hex characters long, and anyone who has it can post to that plane. One terminal opened a wait, and in another, curl played the provider:

```sh
cernanto call -n docs-demo examples/basics/hook nextDelivery
```

```sh
curl -X POST -H 'content-type: application/json' \
  --data '{"event":"payment.succeeded","id":"evt_docs_demo_1"}' \
  https://hooks.cernanto.com/c/38028d8f…/docs-demo--examples--basics--hook
```

The provider's side got this response, as recorded:

```text
HTTP/1.1 200 OK
content-type: text/plain
Date: Sat, 05 Dec 2026 08:32:13 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

payment.succeeded
```

The waiting call answered `"payment.succeeded"`. Here is its trace as recorded, without its two header lines:

```text
10:32:08  ← Gateway
            Next delivery

10:32:08  → Webhook
            Wait for event
            Timeout Ms: 3600000
10:32:13  ← Webhook  4.5s
            Id:          e321e80f-4fb9-42f6-91f4-7e55eeeb3916
            Delivery Id: e321e80f-4fb9-42f6-91f4-7e55eeeb3916
            Method:      post
            Query:       {}
            Headers:
              Host:           hooks.cernanto.com
              User Agent:     curl/8.7.1
              Accept:         */*
              Content Type:   application/json
              Content Length: 52
            Raw Body:    eyJldmVudCI6InBheW1lbnQuc3VjY2VlZGVkIiwiaWQiOiJldnRfZG9jc19kZW1vXzEifQ==
            Body:
              Event: payment.succeeded
              Id:    evt_docs_demo_1

10:32:13  → Webhook
            Ack event
            Event Id:     e321e80f-4fb9-42f6-91f4-7e55eeeb3916
            Status:       200
            Content Type: text/plain
            Body:         payment.succeeded
10:32:13  ← Webhook  9ms
            Done

10:32:13  → Gateway  4.6s
            payment.succeeded
```

The wait opened at 10:32:08 with the hour the code asks for, and answered 4.5 seconds later, when the post arrived. `Raw Body` holds the provider's exact bytes in base64, which is what a signature check reads. `Body` holds the same bytes parsed. The id the wait received comes back in `Ack event`, and the relay uses it to match the answer to the provider's open request. The acknowledgement call took 9 ms, and its status, content type and body are the response shown above. The last lines send the same `payment.succeeded` back to the call's caller, 4.6 seconds after the call began.

## A real provider, registered and checked by compiled code

The hook believes whatever is posted to it. Stripe's example registers its own endpoint and checks every delivery before it believes it, and the coding assistant wrote both from one sentence. Its source asks for one restricted key, then goes on ([`stripe.cern.md`](../../agents/examples/connections/stripe.cern.md)):

> nothing else is pasted, because this agent registers a webhook endpoint of its own at its own url for the payment and refund events, keeps it registered, and believes a delivery only after checking it against that endpoint's signing secret.

These lines are from `code/index.ts` in its package, `agents/examples/connections/.cern/stripe.cern`. `...` marks lines that are cut, and the debug lines are left out.

```ts
  const url = await sourceUrl();
  ...
  const created = await stripe.webhookEndpoints.create({
    url,
    enabled_events: [...EVENT_TYPES],
    description: 'payment and refund events',
  });
...
function signatureValid(event: WebhookEvent, secret: string): boolean {
  const header = event.headers['stripe-signature'] ?? '';
  ...
  const rawBody = Buffer.from(event.rawBody, 'base64').toString('utf8');
  const expected = Buffer.from(createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex'), 'hex');
  return signatures.some((sig) => {
    const given = Buffer.from(sig, 'hex');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
...
    const valid = signatureValid(delivery, secret.endpointSecret);
    await ackEvent(delivery.id, valid ? 200 : 400);
    if (!valid) continue;
```

The agent registers an endpoint at its own URL. It keeps the signing secret Stripe returns, sealed by `cernanto/auth` as a second account named `webhook`. The code checks each delivery's `stripe-signature` header against an HMAC of the delivery's timestamp and raw bytes (the field the trace above shows as `Raw Body`), compared in constant time. A timestamp more than ten minutes off fails the check too. A delivery that fails gets a 400 from the agent's own code, and `if (!valid) continue` sends the agent back to waiting before anything reads the body.

Say a model in a loop did this job instead, with a tool that sends tickets and an instruction to check the signature first. It might check 999 times in 1,000, and the one time it didn't, a forged post would be enough for a ticket nobody paid for. Here the check is a line of code the compile wrote once, with the same model as the hook's, and every delivery goes through it. Its tests, written by a second session, open a wait and refund one unit of a sandbox payment. They then check that the wait answers a `refund_made` event for one unit in the refund's currency. The package records that they passed on 2026-12-03.

A provider that takes its URL in a dashboard is handed the URL the agent answers instead. Slack's example prints the URL in its setup ask, and the operator pastes it in as the app's Request URL ([Slack's setup](../../agents/examples/connections/slack/README.md#connect)). The agent answers Slack's url verification the moment it arrives, even while its sign-in is still under way.

## What the relay sees and keeps

A payload stays in the relay's memory while the provider's request is held, thirty seconds at most, and is stored nowhere. TLS ends at the relay's network load balancer, under a regional ACM certificate, and the balancer passes plain TCP to two Fargate tasks. So the relay reads a delivery as the provider sent it, and it checks no signature. That's your agent's work, as in Stripe's code above.

The URL is write-only. Anyone who has it can deliver into your channel, within the limits below, but nobody can read from it. A socket that receives must present the token whose hash the URL carries, and only your plane holds the token. There's no account with the relay: of a socket it keeps the channel the token names, and, in memory while the socket is open, the peer's address, to count live connections.

The relay's log holds no payload and is kept for two weeks. It names a channel by its first 12 characters in two kinds of line. One is written when a plane attaches: `attach channel=<first 12> connections=<n>`. The other is written when an agent answers a delivery with a status of 400 or more, and carries the delivery's id and that status.

Each of the relay's tasks counts the limits below on its own, and answers 429 to a request over them. A body can be 5 MiB at most, and a larger one gets 413.

| Counted on each relay task | Deliveries a second | Burst | Deliveries a day |
| -------------------------- | ------------------: | ----: | ---------------: |
| One channel                |                  20 |   100 |           50,000 |
| One sending address        |                  50 |   200 |          200,000 |

## Where it stops

Past thirty seconds, the provider's retry is the durability. A delivery that no wait takes within the hold gets the relay's 503, and so does a delivery posted while your plane is off. Whether and when such a delivery comes back is up to the provider's own retry policy. The queue lives in the webhook agent's memory, 64 MiB at most in all, so it's lost when the process goes. A burst large enough to fill it pushes the oldest delivery out before its thirty seconds are up. Polling does better here when the provider's API serves its past events, as Stripe's does, and the Stripe example uses both. Given the id of the last event it saw, its wait first reads Stripe's event list for anything that came after.

A delivery can also arrive twice: a provider's retry is a new delivery, and two waits open at the same time each receive the same one. The delivery id changes with every retry, so an action that must not repeat keys on the provider's own event id, `evt_docs_demo_1` above. [Events, waiting, and time](../WRITING-AGENTS.md#events-waiting-and-time) has the sentence to write for that. Finally, the relay is our hosted service. It's free for the planes you run on Cernanto, under its own terms, and its code is closed.

## Try it

Work from the `agents/` folder of a clone, with `cernanto dev` running ([Quickstart](../../README.md#quickstart)). The hook deploys from its package with no compile and no model sign-in. In one terminal, deploy it and save its URL in a variable, as [the basics tour](../../agents/examples/basics/README.md#hook-a-webhook-consumer-an-alert-from-a-system-that-posts) does:

```sh
cernanto deploy examples/basics/hook
URL=$(cernanto call examples/basics/hook url -q | tr -d '"')
```

In a second terminal, open a wait:

```sh
cernanto call examples/basics/hook nextDelivery
```

Back in the first terminal, play the provider by posting the delivery from the recording:

```sh
curl -i -X POST -H 'content-type: application/json' --data '{"event":"payment.succeeded","id":"evt_docs_demo_1"}' "$URL"
```

curl prints `HTTP/1.1 200 OK` and the body `payment.succeeded`. The second terminal shows the call as it runs and ends with the same `payment.succeeded`, and `cernanto trace examples/basics/hook` shows the call again afterwards. You can also post first: if you open the wait within thirty seconds, the post waits for it. If you wait longer, curl prints the 503 with the relay's message, `{"error":"the channel did not answer, retry later"}`.

With Claude Code, Codex, Antigravity or Grok Build signed in, change `"unknown"` to `"no event"` in the source and deploy again. The compile amends the code, a body with no `event` field now answers `no event`, and the URL stays the same, because the agent's id hasn't changed. With no plane and no account, `cernanto compiled examples/connections/.cern/stripe.cern` prints all the code the compile wrote for Stripe, including the registration and the signature check.

## Where to go next

- [Events, waiting, and time](../WRITING-AGENTS.md#events-waiting-and-time) and [the built-in agents](../WRITING-AGENTS.md#the-built-in-agents): the author's rules for a wait and a delivery.
- [How the agent lives](../WRITING-AGENTS.md#how-the-agent-lives): what it means that the webhook agent is a job and the hook a task.
- [Testing, and when it is wrong](../HOW-IT-WORKS.md#testing-and-when-it-is-wrong): the second session's tests, and the triage when one fails.
- [Watching the plane](../RUNTIME-AND-GUARANTEES.md#watching-the-plane): `cernanto trace` and the other ways to read a call like the one above.
- The [Stripe](../../agents/examples/connections/stripe/README.md) and [Slack](../../agents/examples/connections/slack/README.md) examples: one provider the agent registers with itself, and one where the operator pastes the URL.
- [Where it runs](../RUNTIME-AND-GUARANTEES.md#where-it-runs) and [Does my data leave my machine?](../FAQ.md#does-my-data-leave-my-machine): the relay as one of the two hosted services.
- [Namespaces](../NAMESPACES.md): a separate URL for each namespace's copy of an agent.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
