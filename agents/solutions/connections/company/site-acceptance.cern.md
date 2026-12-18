# Operator work acceptance

Implements: solutions/contractor-acceptance/work-acceptance

Uses: cernanto/auth, npm:axios@^1

Use the operator’s authorized replacement operation. Require one
transaction over order capacity, exact predecessor versions,
effective pay rates, shift and unused premium approval. Recover an
uncertain result from active tickets and their original references.

Use the site-acceptance account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Commit competing work between calculation and acceptance. Confirm
stale replacements retire no ticket. Repeat accepted work under a
changed submission name.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
