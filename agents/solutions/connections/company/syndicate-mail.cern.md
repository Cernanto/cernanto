# Agent bank notices

Implements: solutions/loan-notices/lender-notices

Uses: cernanto/auth, npm:axios@^1

Read original notices from the authenticated agent bank channel for
the facility. Keep the sender identity, account and delivery
reference independent of the body. Resume delivery changes by
position.

Use the syndicate-mail account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Compare two deliveries of one correction. An unrelated sender
claiming the same loan must fail verification.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
