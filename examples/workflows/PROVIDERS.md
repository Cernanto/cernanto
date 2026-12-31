# Workflow provider settings

The [workflow index](README.md) links to each runnable example. These settings describe how to adapt a copy. Use a separate test namespace and disposable accounts. Running workers can read existing messages and send replies. Keep the practice namespace on simulated providers.

## Mail and chat

| Interface          | Default in the examples  | Test provider                       | Setup                                       |
| ------------------ | ------------------------ | ----------------------------------- | ------------------------------------------- |
| `interfaces/chat`  | `examples/sandbox/chat`  | `examples/connections/slack`        | [Slack test channel](../../notebooks/slack.md) |
| `interfaces/email` | `examples/sandbox/inbox` | `examples/connections/google/gmail` | [Gmail test account](../../notebooks/gmail.md) |

Check the current setting before changing it. Replace `PILOT` with your test namespace. These defaults affect **every** workflow using the interface there.

```text
cernanto config -n PILOT interfaces/chat default
cernanto config -n PILOT interfaces/email default
cernanto config -n PILOT interfaces/chat default=examples/connections/slack
cernanto config -n PILOT interfaces/email default=examples/connections/google/gmail
```

An agent that binds a provider when a call starts can pick up the change on its next call. Configure workers before starting them. An already running worker may retain its previous binding. [When a setting takes effect](https://cernanto.com/docs/interfaces#how-a-bind-finds-its-implementor).

### Sending attachments

A test post or email can share a real file. Use synthetic data. In a terminal, Slack takes `--file attachments.0=FILE` and Gmail takes `--file mail.attachments.0=FILE` for a new message. A Gmail reply uses `attachments.0` and the original Message-ID. The example providers accept up to 10 MiB total. [Try a simulated delivery first](../../interfaces/README.md#attach-a-file).

## Workers and handlers

Setting names in this table belong under `examples/workflows/<agent>`.

| Agent                                | Setting or file                                  | What to check                                                                           |
| ------------------------------------ | ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `helpdesk`                           | `docs/`                                          | Replace the handbook, redeploy the task and check that answers cite your files.         |
| `helpdesk/bot`                       | `channel`, `leads-channel`                       | Use Slack channel IDs and invite the bot to both. Keep one listener per channel.        |
| `chat-router/desk`                   | `channels`, `idle-minutes`                       | The sandbox follows `#help`. Match the idle window to `chat-router/idle-minutes`.       |
| `chat-router`                        | `triage-channel`                                 | Unrecognized senders go to `#triage` by default.                                        |
| `mail-router` and `mail-router/desk` | `account`                                        | Set both to the same mailbox. A fresh worker can read the last day of messages.         |
| `mail-router`                        | `billing-address`, `triage-channel`              | Set the forwarding address and reviewers before feeding the mailbox.                    |
| `order-status`                       | Caller identity                                  | Supply a verified customer email or handle. Only the router sends the reply.            |
| `expense-desk`                       | `email`                                          | Defaults to `expenses`. Sign in the test mailbox under that name.                       |
| `renewal-desk`                       | `reply-window-minutes`, `notice-days`, `channel` | Defaults to a week, 30 days and `#renewals`. A new CRM needs an explicit source change. |

## Support follow-up

Change destinations in [teams.json](support-follow-up/teams.json) to channel IDs the bot can post to. The setting `examples/workflows/support-follow-up/response-window-minutes` supplies the default window unless the call specifies one.

Replacing the CRM with [Jira](../../notebooks/jira.md) changes the source. Replace the sandbox CRM grant with `examples/connections/jira`. Update the test grants too. Use the configured project key and a second account named `tester` to open and comment on a ticket. A second Slack app can check the channel. Verify that an early reply prevents a reminder and an unanswered ticket receives one. Test tickets remain in the project.

## Invoice approval

Sign in the Google client under the account named by `examples/workflows/invoice-approval/email` (default `billing`). In [approvers.json](invoice-approval/approvers.json), map approvers to Slack user IDs for direct messages. Review the controller and escalation window before connecting a mailbox.

To use [Postgres](../../notebooks/postgres.md), review [purchasing.sql](invoice-approval/purchasing.sql) in a disposable database. Replace the purchasing grant with `examples/connections/postgres` and `file:invoice-approval/purchasing.sql`. Describe the purchase order, receipt lookup and ledger posting in the new source. Keep the vendor and invoice number unique. Verify duplicate delivery, price mismatch, timeout and escalation against the new schema.

## Refund desk

The desk serves [the storefront API](refund-desk/openapi.yaml). Customize [reply.md](refund-desk/reply.md) for the response. `examples/workflows/refund-desk/channel` selects the reviewer channel.

A database and a payment service both need explicit grants. Use [orders.sql](refund-desk/orders.sql) in a test database, grant `examples/connections/postgres`, `file:refund-desk/orders.sql` and `examples/connections/stripe`, and replace the sandbox order lookup and payment instructions. Read the amount and payment ID from the order, refund the payment with a stable order key and record the returned receipt. Verify retry behavior after an interrupted reply. Use [a Stripe test payment](../../notebooks/stripe.md) with the required metadata and check currency units.

Changing a grant or the English requires a new compile and tests. An interface setting alone cannot turn a sandbox shop into a database or a payment processor.
