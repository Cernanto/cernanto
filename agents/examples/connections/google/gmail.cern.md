# Gmail

Implements: interfaces/email

Uses:

- examples/connections/google/client
- npm:googleapis@^182
- cernanto/webhook

A Gmail mailbox on a Google account, the default one or the one named,
signed in through the Google client. Mail arrives by Gmail's push: one
Pub/Sub topic and one push subscription to this agent's own url in the
project of the default account, which the sign-in steps say must own
the project, made by the call that finds them missing, and every
account's inbox watched through that topic, the watch set by the call
that finds none and renewed by the call that finds it older than a
day, since Gmail forgets a watch after a week. The mailbox's own
history serves what arrived before a wait's position, as far back as
Gmail keeps it, and fills what a push did not carry. A wait looks
through at most the five hundred newest mails since its position.

Each plane and namespace owns its subscription, even in one shared
Google Cloud project. Reuse a subscription only when both its topic
and its push URL match this agent's, including an existing subscription
under the previous name. Otherwise use a stable name scoped to the
full delivery URL without exposing it. Never redirect another
subscription. A concurrent creation must meet the same checks.

Send and reply with the supplied native file bytes. Enforce 10 MiB
combined before sending. Preserve filenames, types and binary contents
through MIME and Gmail transport encoding. Reject unsafe headers.
Return the Message-ID of the actual send.

On reads, searches and waits include both inline data for named
attachments and files fetched separately by attachment id. Keep the
original bytes, including empty files. Preserve the metadata and a
reason for oversized or inaccessible files, without downloading known
oversized files. Never report a failed download as an empty file.

Beyond the interface:
answer the account's own address, search the mailbox with Gmail's
query language and answer the matching mails, newest first, at most a
hundred, and read a
mail by its Message-ID. Also look up the original Gmail thread id,
inbox and sent labels, In-Reply-To and References for a unique message
in that account. Preserve the distinction between a sent-only copy
and a message received by the same account. Refuse ambiguous matches.

## Tests

The account's own address is the one this agent answers for it.
For the reply to self check the original thread, its parent Message-ID
and both inbox and sent labels.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
