# Custodian election book

Implements: solutions/corporate-actions/custody-instructions

Uses: cernanto/auth, npm:axios@^1

Use the custodian’s dealing service to submit a reviewed instruction
or cancel the exact original within its cutoff. Match every response
by event, account, original reference and linked cancellation.
Reconcile an uncertain send from the book.

Use the custodian-book account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Exercise acknowledgment followed by refusal and then a separate
confirmed cancellation. Check the active holding after each response
and on a replay.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
