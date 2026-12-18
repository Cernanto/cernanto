# Slack: the team's real chat behind an interface

The workflows here talk to people through an interface, `interfaces/chat`. In the sandbox a stand-in answers it. This agent answers it on a real Slack workspace, so a workflow moves to Slack by one setting, with no change of its source. It needs a Slack workspace where you can create an app.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/connections/slack
```

## 2. Read its source

Two lines matter: `Implements: interfaces/chat`, and under `Uses:` the line `npm:@slack/web-api@^8`, Slack's own client library.

```
$ cernanto source examples/connections/slack
```

## 3. Connect your workspace

The first call that needs the account asks for it, and the ask carries the steps: create a Slack app, give it its scopes, paste the address the ask shows as the app's Request URL, install the app, and paste its bot token and its signing secret. Then invite the bot to a channel. The ask shows on [the agent's Settings tab](#/agents/examples/connections/slack?tab=settings). From a terminal:

```text
cernanto auth login examples/connections/slack
```

## 4. Use it

The first cell lists the channels the bot sees. The second posts in one: put the id of a channel the bot was invited to, which Slack shows at the foot of the channel's About tab.

<!-- lab manual: needs a Slack app of your own, connected in step 3 -->

```
$ cernanto call examples/connections/slack listChannels
```

<!-- lab manual: posts in a channel of your own Slack workspace -->

```
$ cernanto call examples/connections/slack send chat=C0123ABCDEF text="Hello from a Cernanto agent."
```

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

## What this shows

- **One interface, two implementors.** The sandbox's chat and Slack answer the same contract.
- **The implementor is a setting.** No workflow names Slack in its source.
- **Messages arrive as events.** Slack posts each message to the agent's own address, and a call that waits for a message is woken by it.

## Where to go next

- [Helpdesk](helpdesk.md) and [Chat router](chat-router.md) are workflows that talk through this interface.
- [Gmail](gmail.md) does the same for mail.
- [Examples](index.md) is the list of every example, with what each one shows.
