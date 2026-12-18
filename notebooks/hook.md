# Hook: an alert from a system that posts

A backup job, a monitoring tool, a payment provider: many systems tell you something by posting a webhook. This agent has an address such a system posts to, and waits for what arrives. It needs no model and no account. One step is made in a terminal, because the post comes from outside.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/basics/hook
```

## 2. Read its source

The source never mentions an address or a server. It says "when asked for the url, answer the url a provider posts its deliveries to", and the plane gives the agent one.

```
$ cernanto source examples/basics/hook
```

## 3. Ask for its address

The address is on Cernanto's relay, `hooks.cernanto.com`, and ends with this namespace and the agent's id. Nothing listens on your machine: the plane keeps a connection out to the relay.

```
$ cernanto call examples/basics/hook url
```

## 4. Wait for a delivery, and post one

This call waits for the next delivery, so its cell stays open.

```
$ cernanto call examples/basics/hook nextDelivery &
$                                                       # the wait answers the event that was posted
"backup.failed"
```

Now be the provider. In a terminal, post to the address that step 3 answered:

```text
curl -s -X POST -H 'content-type: application/json' -d '{"event":"backup.failed","job":"nightly"}' "<the address from step 3>"
```

Compare the terminal response with the waiting cell’s answer. Both should say `backup.failed`. The agent’s acknowledgement supplies the HTTP response.

Why might the sender time out while the agent is still willing to wait? The hook waits up to an hour for an event. Once a post arrives, the relay holds that request for at most thirty seconds. [Follow a delivery through the relay](https://cernanto.com/docs/webhook-relay#how-a-delivery-travels).

## What this shows

- **A webhook needs no open port.** The relay is the one road a delivery has into the plane.
- **A delivery wakes a call that waits.** Nothing asks again and again whether something arrived.
- **A delivery can arrive first.** The webhook agent can hold it in memory for the next wait within those thirty seconds.

## Where to go next

- [The hook's own screen](#/agents/examples/basics/hook?tab=trace) shows the delivery, with its headers and its body.
- [Examples](index.md) is the list of every example, with what each one shows.
