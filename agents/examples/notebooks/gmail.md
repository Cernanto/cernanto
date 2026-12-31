# Gmail · Which mailbox would get the next invoice?

Check which account answers a search, then find the setting that would move a workflow from sandbox mail to Gmail.

You’ll need a test Gmail account and a Google Cloud project. Use a separate pilot namespace. A provider change can redirect real mail. Press **Shift+Enter** to step through.

## 1. Start the Google client and Gmail

Deploy Gmail and its shared Google sign-in module together.

```
$ cernanto deploy examples/connections/google/gmail
```

## 2. Read the two sources

The first file defines the sign-in module. The second implements email through `Implements: interfaces/email`. Its `Uses:` line names the sign-in module.

```
$ cernanto source examples/connections/google/client
$ cernanto source examples/connections/google/gmail
```

The compiled reader uses the Google client to look up a message by ID.

```ts
const full = await gmail.users.messages.get({ userId: 'me', id: c.id ?? '', format: 'full' }, REQ);
```

[See the surrounding TypeScript](#/agents/examples/connections/google/gmail?tab=code&file=code/index.ts&line=759)

---

## 3. Identify the mailbox

Run **Account address** below. If Cernanto needs credentials, follow the prompt in [Google client settings](#/agents/examples/connections/google/client?tab=settings) and finish sign-in in the browser. Check the returned address before searching.

## 4. Try the test account

The second cell searches that mailbox for up to three recent messages. Anyone who can see your screen may see mailbox content.

<!-- lab manual: needs your own Google account, connected in step 3 -->

```
$ cernanto call examples/connections/google/gmail accountAddress
```

<!-- lab manual: reads the mailbox of your own Google account -->

```
$ cernanto call examples/connections/google/gmail searchMails query="newer_than:1d" max:=3
```

For a delivery exercise with an attachment, try [mailing a receipt to a simulated inbox](expense-desk.md). The sign-in belongs to the Google client. A second mailbox such as `billing` can use the same client and have its own consent. [How named accounts work](https://cernanto.com/docs/accounts-and-sign-ins#two-accounts-at-one-provider)

---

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

> Check the address before searching. A worker can act on messages already in the mailbox. Keep the practice company on simulated mail.

## Verify an edit

**Only if you recompile.** Use a separate Google project and a test mailbox that can send mail to itself. Verification sends mail and attachments to that mailbox and checks a threaded reply. The first time the agent waits for incoming mail, it also tries to set up Pub/Sub in the project using the default account.

---

**[Route mail in a simulated inbox](mail-router.md)** · [All examples](index.md)
