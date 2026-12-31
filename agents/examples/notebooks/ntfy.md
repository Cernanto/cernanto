# ntfy · Who can read your notification?

Choose a public topic and try to find the message you sent. Anyone who knows the topic can read it, so use harmless sample text.

This reaches ntfy.sh. No account or model is needed. If you don’t want to publish a message, skip the public post. Press **Shift+Enter** to step through.

## 1. Start ntfy

```
$ cernanto deploy examples/connections/ntfy
```

## 2. Read the English

One sentence gives the address, specifies what goes in the body and header, and describes the expected reply.

```
$ cernanto source examples/connections/ntfy
```

---

## 3. See how it was tested

The tests use the live service. They publish to a randomly named topic and read the message back from that topic.

```
$ cernanto tests examples/connections/ntfy
```

The request goes to a public address.

```ts
const response = await fetch(url, {
  method: 'POST',
  headers: { Title: titleText },
  body,
  signal: AbortSignal.timeout(20_000),
});
```

[See the surrounding TypeScript](#/agents/examples/connections/ntfy?tab=code&file=code/index.ts&line=36)

## 4. Publish a message

Replace `my-topic` with a topic name that’s hard to guess. Before you run the cell, open `https://ntfy.sh/<your topic>` in a browser so you can see the message arrive.

<!-- lab manual: publishes to a public board; choose a topic you control -->

```
$ cernanto call examples/connections/ntfy publish topic=my-topic title="Hello" message="Sent by a Cernanto agent."
```

> If you published, compare the returned ID with the board. If the board accepts a post but its answer is lost before recording, a retry could post again. [Recovery limits](https://cernanto.com/docs/journal-and-snapshots#where-it-stops)

---

**[Replace the board with a mock in tests](notice.md)** · [All examples](index.md)
