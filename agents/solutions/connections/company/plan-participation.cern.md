# Private provider participation

Implements: solutions/provider-network-corrections/participation

Uses: cernanto/auth, npm:axios@^1

Use the plan’s approved participation amendments. Suspend release
before correcting an agreement. Activate the exact new scope only
after a verified correction, keeping automatic reprocessing receipts
for reconciliation.

Use the plan-participation account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Check a wrong site and stale approval. Simulate an uncertain change
in the plan’s test environment and verify permission remains
suspended until reconciled.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
