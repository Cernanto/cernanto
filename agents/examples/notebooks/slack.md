# Slack · Which channel gets the message?

Look up a channel, send a test message and check the destination in Slack. What would happen if a whole workflow used that connection?

Use a test Slack workspace where you can create an app. The message will appear in Slack. Keep provider changes in a separate pilot namespace. Press **Shift+Enter** to step through.

## 1. Start Slack

```
$ cernanto deploy examples/connections/slack
```

## 2. Read the English

The `Implements: interfaces/chat` line tells you which interface the agent provides. Under `Uses:`, find `npm:@slack/web-api@^8`, Slack’s client library.

```
$ cernanto source examples/connections/slack
```

The compiled agent uses Slack’s own npm client to post a message.

```ts
const res = z.object({ ts: z.string() }).parse(
  await c.web.chat.postMessage({
    channel,
    text: body,
    ...(threadTs === undefined ? {} : { thread_ts: threadTs }),
    ...(agent === undefined
      ? {}
      : { metadata: { event_type: METADATA_TYPE, event_payload: { agent } } }),
  }),
);
```

[See the surrounding TypeScript](#/agents/examples/connections/slack?tab=code&file=code/index.ts&line=942)

---

## 3. Choose a test channel

Run **List channels** below. The [Slack sign-in prompt](#/agents/examples/connections/slack?tab=settings) supplies the callback URL for this workspace. Keep the call open while Slack verifies it. Invite the bot to a private test channel.

## 4. Try the test account

The first cell lists channels the bot can see. The second posts a real message. Before you run it, replace the sample ID with your test channel’s ID.

<!-- lab manual: needs a Slack app of your own, connected in step 3 -->

```
$ cernanto call examples/connections/slack listChannels
```

<!-- lab manual: posts in a channel of your own Slack workspace -->

```
$ cernanto call examples/connections/slack send chat=C0123ABCDEF text="Hello from a Cernanto agent."
```

Confirm the message appeared in the intended channel. For a file, use the paperclip next to **Attachments** with a synthetic PDF. The bot needs file access. [Practice with simulated files](https://github.com/Cernanto/cernanto/blob/main/agents/interfaces/README.md#attach-a-file).

---

## 5. Which chat will a workflow use?

Read the current default. When it is unset, the example desks fall back to sandbox chat.

```
$ cernanto config interfaces/chat default
```

**Use the next cell only in a separate pilot namespace** with a test workspace. This changes the default for every workflow that binds chat here. A running bot may have already picked its provider. [When a provider change takes effect](https://cernanto.com/docs/interfaces#where-it-stops)

<!-- lab manual: pilot only, directs workflows in this namespace to real Slack -->

```
$ cernanto config interfaces/chat default=examples/connections/slack
```

> A workflow that uses `interfaces/chat` can keep its English when you change the provider. Keep the practice company on simulated chat.

## Verify an edit

**Only if you recompile.** The tests post messages, files and reactions to a channel the bot has joined. Before you deploy the edited source, replace `PILOT` with your test namespace and set the test channel’s ID.

```text
cernanto config -n PILOT examples/connections/slack/tests chat=CHANNEL_ID
```

---

**[Build a bot with simulated chat](helpdesk.md)** · [All examples](index.md)
