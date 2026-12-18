# Syndicated loan cash evidence

Implements: solutions/loan-notices/cash-ledger

Uses: cernanto/auth, npm:axios@^1

Read the lender’s authorized bank account independently of its
booking service. Preserve cash allocations, advice, fees and
returned principal by original reference. Follow posted changes in
order.

Use the syndicate-cash account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Read one principal movement copied across two statements, an
unmatched advice and a return. Compare outstanding receipt evidence.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
