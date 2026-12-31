# The webhook relay: receive webhooks with no public address

[Documentation](../README.md) · [Project README](../../README.md)

You want your agent to send a concert ticket as soon as the payment clears, while the buyer is still looking at the confirmation page. The payment provider can notify you with a webhook, but it needs a public address. Hosting that endpoint yourself means setting up DNS, a certificate, an open firewall port and a server that stays up to listen. After that comes code over the provider's SDK that registers the endpoint and checks each delivery's signature before it hands the event to whatever is waiting for it. You could poll the provider's API every minute. The buyer might wait up to a minute, and the timer keeps running all night even if nobody buys a ticket. A tunnel such as ngrok or Cloudflare Tunnel is the fair middle way: it gives you a public address in one command, and each delivery still lands in a web server you run, outside the code that's waiting for it.

Grant `cernanto/webhook` and describe what each delivery should do. The plane opens an outbound connection to `hooks.cernanto.com`, so you need no public address or certificate on your machine. The agent waits for a delivery and supplies the provider's HTTP response. In the [example below](#recorded-one-delivery-through-the-real-relay), curl plays the provider and receives `payment.succeeded`.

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

The `Uses:` line becomes the import. The `url` function returns the result of `sourceUrl`. The `ackEvent` call sends the provider a `text/plain` response with status 200, and `return` gives the same value to the caller. The example waits up to an hour for an event.

A separate session wrote the test described under `## Tests`. While the wait is open, the test posts `{"event":"order.created","id":7}` to the URL and checks that both the wait and the HTTP response carry `order.created`.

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

The hook waits up to an hour for a delivery. A separate thirty-second clock starts when the provider posts. The relay holds the provider’s request open for that long. If no wait takes the delivery, the webhook agent keeps it in memory for the same thirty seconds. It hands pending deliveries to new waits, oldest first.

The provider gets the first acknowledgment. If none arrives within thirty seconds, the relay returns 503 to signal a retry. If the channel has no socket connected, for example when the plane is off, the relay returns 503 immediately.

Most providers wait only a few seconds for an answer. The webhook agent’s source allows three seconds for Slack and ten for GitHub. To receive every delivery, acknowledge each one and open the next wait before you start slow work.

## Recorded: one delivery through the real relay

In [the exercise](#try-it), the example opens a wait and a second terminal posts a sample event. Use the URL returned by your own agent. Treat it as private because anyone with that URL can submit a delivery.

Here are the relevant fields from the exchange. The provider's event ID is sample data. The relay assigns a separate ID to each delivery.

```text
POST body      {"event":"payment.succeeded","id":"evt_example_1"}
Wait for event payment.succeeded
Ack event      HTTP 200, text/plain, payment.succeeded
Call result    "payment.succeeded"
```

In a trace, `Raw Body` contains the exact bytes encoded as base64 and `Body` contains the parsed event. Use the original bytes for signature verification. Pass the delivery ID to `ackEvent` so the relay can answer the correct HTTP request. Use the provider's event ID to detect duplicates.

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

Keep signature checks in code before taking any action on the delivery. The Stripe example's tests open a wait, refund one unit of a sandbox payment and check that the reported event has the expected amount and currency.

A provider that takes its URL in a dashboard is handed the URL the agent answers instead. Slack's example prints the URL in its setup ask, and the operator pastes it in as the app's Request URL ([Slack notebook](../../agents/examples/notebooks/slack.md#3-choose-a-test-channel)). The agent answers Slack's url verification the moment it arrives, even while its sign-in is still under way.

## What the relay sees and keeps

The hosted relay terminates TLS and can read the delivery. It holds the payload in memory while the request waits, for up to thirty seconds. It does not persist the payload or verify the provider's signature. The receiving agent is responsible for verification.

The URL is write-only. Anyone who has it can deliver into your channel, within the limits below, but nobody can read from it. A socket that receives must present the token whose hash the URL carries, and only your plane holds the token. There's no account with the relay: of a socket it keeps the channel the token names, and, in memory while the socket is open, the peer's address, to count live connections.

The relay keeps operational logs for two weeks. These can include a shortened channel identifier, connection counts, a delivery ID and an error status. They exclude payloads.

Each of the relay's tasks counts the limits below on its own, and answers 429 to a request over them. A body can be 5 MiB at most, and a larger one gets 413.

| Counted on each relay task | Deliveries a second | Burst | Deliveries a day |
| -------------------------- | ------------------: | ----: | ---------------: |
| One channel                |                  20 |   100 |           50,000 |
| One sending address        |                  50 |   200 |          200,000 |

## Where it stops

Past thirty seconds, the provider's retry is the durability. A delivery that no wait takes within the hold gets the relay's 503, and so does a delivery posted while your plane is off. Whether and when such a delivery comes back is up to the provider's own retry policy. The queue lives in the webhook agent's memory, 64 MiB at most in all, so it's lost when the process goes. A burst large enough to fill it pushes the oldest delivery out before its thirty seconds are up. Polling does better here when the provider's API serves its past events, as Stripe's does, and the Stripe example uses both. Given the id of the last event it saw, its wait first reads Stripe's event list for anything that came after.

A delivery can also arrive twice: a provider's retry is a new delivery, and two waits open at the same time each receive the same one. The delivery id changes with every retry, so an action that must not repeat keys on the provider's own event id, `evt_example_1` above. [Events, waiting, and time](../WRITING-AGENTS.md#events-waiting-and-time) has the sentence to write for that. Finally, the relay is our hosted service. It's free for the planes you run on Cernanto, under its own terms, and its code is closed.

## Try it

Work from the `agents/` folder of a clone, with `cernanto dev` running ([Quickstart](../../README.md#quickstart)). The hook deploys from its package with no compile and no model sign-in. In one terminal, deploy it and save its URL in a variable, as [the example collection](../../agents/examples/notebooks/hook.md) does:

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
curl -i -X POST -H 'content-type: application/json' --data '{"event":"payment.succeeded","id":"evt_example_1"}' "$URL"
```

curl prints `HTTP/1.1 200 OK` and the body `payment.succeeded`. The second terminal shows the call as it runs and ends with the same `payment.succeeded`, and `cernanto trace examples/basics/hook` shows the call again afterwards. You can also post first: if you open the wait within thirty seconds, the post waits for it. If you wait longer, curl prints the 503 with the relay's message, `{"error":"the channel did not answer, retry later"}`.

With a coding assistant configured, change `"unknown"` to `"no event"` in the source and deploy again. The compile amends the code, a body with no `event` field now answers `no event`, and the URL stays the same, because the agent's id hasn't changed. With no plane and no account, `cernanto compiled examples/connections/.cern/stripe.cern` prints all the code the compile wrote for Stripe, including the registration and the signature check.

## Where to go next

- [Events, waiting, and time](../WRITING-AGENTS.md#events-waiting-and-time) and [the built-in agents](../WRITING-AGENTS.md#the-built-in-agents): the author's rules for a wait and a delivery.
- [How the agent lives](../WRITING-AGENTS.md#how-the-agent-lives): what it means that the webhook agent is a job and the hook a task.
- [Testing, and when it is wrong](../HOW-IT-WORKS.md#testing-and-when-it-is-wrong): the second session's tests, and the triage when one fails.
- [Watching the plane](../RUNTIME-AND-GUARANTEES.md#watching-the-plane): `cernanto trace` and the other ways to read a call like the one above.
- The [Stripe](../../agents/examples/notebooks/stripe.md) and [Slack](../../agents/examples/notebooks/slack.md) examples: one provider the agent registers with itself, and one where the operator pastes the URL.
- [Where it runs](../RUNTIME-AND-GUARANTEES.md#where-it-runs) and [Does my data leave my machine?](../FAQ.md#does-my-data-leave-my-machine): the relay as one of the two hosted services.
- [Namespaces](../NAMESPACES.md): a separate URL for each namespace's copy of an agent.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
