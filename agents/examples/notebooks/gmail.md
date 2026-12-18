# Gmail: real mail behind an interface

The workflows here send and receive mail through an interface, `interfaces/email`. In the sandbox a stand-in answers it. This agent answers it on a real Gmail mailbox, so a workflow moves to Gmail by one setting, with no change of its source. Two agents do it: one keeps the Google sign-in that every agent that reaches Google shares, and the other is the mail. It needs a Google account of your own and a Google Cloud project.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install them

Installing the mail brings the sign-in it uses.

```
$ cernanto deploy examples/connections/google/gmail
```

## 2. Read the two sources

The first is the sign-in, a module. The second is the mail: `Implements: interfaces/email`, and its `Uses:` names the sign-in.

```
$ cernanto source examples/connections/google/client
$ cernanto source examples/connections/google/gmail
```

## 3. Connect your account

The first call of any agent that reaches Google asks once for a Google Cloud project's OAuth client, and the ask carries the steps: make a project, enable the Gmail and Pub/Sub APIs, set up the consent screen with yourself as a test user, and create an OAuth client of the desktop kind. Then the browser opens for the sign-in. The ask shows on [the sign-in's Settings tab](#/agents/examples/connections/google/client?tab=settings). From a terminal:

```text
cernanto auth login examples/connections/google/client
```

## 4. Use it

The first cell answers the address of the account you signed in with. The second searches the mailbox, with Gmail's own search words.

<!-- lab manual: needs your own Google account, connected in step 3 -->

```
$ cernanto call examples/connections/google/gmail accountAddress
```

<!-- lab manual: reads the mailbox of your own Google account -->

```
$ cernanto call examples/connections/google/gmail searchMails query="newer_than:1d" max:=3
```

The sign-in belongs to the Google client. A second mailbox such as `billing` can use the same client and have its own consent. [How named accounts work](https://cernanto.com/docs/accounts-and-sign-ins#two-accounts-at-one-provider)

## 5. Which mailbox will a workflow use?

Read the current default. When it is unset, the example desks fall back to the sandbox inbox.

```
$ cernanto config interfaces/email default
```

**Use the next cell only in a separate pilot namespace** with a test mailbox. It changes the default for every workflow that binds this interface here. A mail router can read existing mail and send real replies. Leave the examples on the sandbox.

<!-- lab manual: pilot only, directs workflows in this namespace to real Gmail -->

```
$ cernanto config interfaces/email default=examples/connections/google/gmail
```

## What this shows

- **One interface, two implementors.** The sandbox's mailboxes and Gmail answer the same contract.
- **One sign-in, shared.** Every agent that reaches Google links the same module, so you sign in once.
- **Mail arrives as an event.** Gmail pushes each new mail to the agent's own address, and a call that waits for a mail is woken by it.

## Where to go next

- [Mail router](mail-router.md) and [Renewal desk](renewal-desk.md) are workflows that mail through this interface.
- [Slack](slack.md) does the same for the team's chat.
- [Examples](index.md) is the list of every example, with what each one shows.
