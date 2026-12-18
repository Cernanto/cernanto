# Approved lease records

Implements: solutions/lease-recovery/evidence, solutions/lease-recovery/lease-events

Uses: cernanto/auth, npm:axios@^1

Read effective lease terms, original landlord statements and posted
work orders from the tenant’s approved archive. Preserve site,
lease, year, revision and asset serials. Follow the selected lease’s
statement changes.

Use the tenant-leases account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Compare two jobs with the same description but different serial
histories. Check an amended cap and the next statement revision.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
