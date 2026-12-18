# Corporate bank statements

Implements: solutions/shared/bank-feed

Uses: cernanto/auth, npm:axios@^1

Read the treasury system’s booked movements and advice from the
authorized account. Reconcile stable references across statement
copies, retain the bank’s supplier identification and show
conflicting copies for review. Never initiate a payment.

Use the payables-bank account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Compare two copies, an unmatched bank fee and a payment return. An
entry without a verified supplier must keep that field absent.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
