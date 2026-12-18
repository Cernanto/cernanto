# Tenant objection dispatch

Implements: solutions/lease-recovery/letter-dispatch

Uses: cernanto/auth, npm:axios@^1

Use the tenant’s controlled dispatch operation. Check the current
lease and statement, remaining authority, notice deadline, recipient
and method together at release. Recover a lost response from the
tenant’s dispatch book before any resend.

Use the tenant-dispatch account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Race a cap amendment with dispatch. Require a revised amount or no
letter. Reconcile the actual letter reference independently of
carrier evidence.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
