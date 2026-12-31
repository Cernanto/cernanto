# Hook · Who hears when the backup fails?

Start a call that waits for a backup alert. Then send the event from a terminal as if you were the backup service. Watch the waiting call finish.

You’ll need a terminal for the delivery and internet access for the relay. No model or account is needed. Press **Shift+Enter** to step through.

## 1. Start Hook

```
$ cernanto deploy examples/basics/hook
```

## 2. Read the English

Find `cernanto/webhook` in the source. Cernanto supplies the URL when the agent asks for it. Treat your relay URL as private.

```
$ cernanto source examples/basics/hook
```

The agent can wait up to an hour for a delivery.

```ts
const delivery = await waitForEvent(undefined, 60 * 60 * 1000);
```

[See the surrounding TypeScript](#/agents/examples/basics/hook?tab=code&file=code/index.ts&line=30)

---

## 3. Ask for its address

The URL points to Cernanto’s relay, `hooks.cernanto.com`, and ends with this namespace and the agent’s ID. Cernanto opens an outbound connection to the relay. You don’t have to expose a local port.

```
$ cernanto call examples/basics/hook url
```

## 4. Wait for a delivery, and post one

Run **Next delivery** once. Leave the cell open while you send the event below.

```
$ cernanto call examples/basics/hook nextDelivery &
$                                                       # the wait answers the event that was posted
"backup.failed"
```

In a terminal, substitute the URL from step 3. Send only this fictional event.

```text
curl -s -X POST -H 'content-type: application/json' -d '{"event":"backup.failed","job":"nightly"}' "<the address from step 3>"
```

Compare the terminal response with the waiting cell’s answer. Both should say `backup.failed`. The agent’s acknowledgement supplies the HTTP response.

Why might the sender time out while the agent is still willing to wait? The hook waits up to an hour for an event. Once a post arrives, the relay holds that request for at most thirty seconds. [Follow a delivery through the relay](https://cernanto.com/docs/webhook-relay#how-a-delivery-travels).

> In [Trace](#/agents/examples/basics/hook?tab=trace), compare the incoming body with the acknowledgement. Try another event name with the same two steps. Keep credentials out of test events.

---

**[Test an alert without publishing](notice.md)** · [All examples](index.md)
