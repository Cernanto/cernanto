# Hospital consent and grants

Implements: solutions/medical-record-release/release-authority, solutions/medical-record-release/grant-evidence

Uses: cernanto/auth, npm:axios@^1

Apply the hospital’s consent policy in the same operation that
grants access. Check the current request, document restrictions,
permission revision, withdrawal and recipient at that instant.
Recover an uncertain grant by its exact receipt.

Use the hospital-consent account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Withdraw permission after staging a synthetic packet. Check the
absence of both access and a receipt. Replay a permitted release
against the same recipient.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
