# Private patient document delivery

Implements: solutions/medical-record-release/release-portal

Uses: cernanto/auth, npm:axios@^1

Stage the original bytes privately for the authorized box. Accept
only a decision from the verified portal session on the exact
proposal. Require a matching hospital grant at download and expose
only that recipient’s documents.

Use the hospital-portal account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Decline an extra document. Check that no packet becomes visible.
Compare a permitted file with its original bytes and grant.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
