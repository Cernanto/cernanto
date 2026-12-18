# Outlook mail

Implements: interfaces/email, solutions/shared/incoming-mail, solutions/shared/sent-mail

Uses: solutions/connections/microsoft-graph, npm:@microsoft/microsoft-graph-client@^3, cernanto/webhook

Receive, send and reconcile mail in the delegated Outlook test mailbox. Keep internet Message-ID, immutable item id and conversation
distinct. Recover sent copies by exact reference and recipient. Report
an uncertain submission without sending again.

Follow Inbox changes from the last complete position. Combine mailbox
history with renewed, validated Graph notifications. Reject an invalid
continuation without silently skipping messages. Preserve MIME file
bytes on replies, using draft uploads when necessary. Keep unrelated
mail and private attachment locations out of diagnostics.

## Tests

Use the signed-in account's own address. Check a received message and
its reply by reference and batch position. Confirm the original send in
Sent Items. Use only this test mailbox.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
