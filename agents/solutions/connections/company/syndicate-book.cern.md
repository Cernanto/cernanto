# Syndicated loan books

Implements: solutions/loan-notices/loan-records, solutions/loan-notices/loan-booking

Uses: cernanto/auth, npm:axios@^1

Use the lender’s facility and posting service. Enforce current
ownership, approval, principal and expected transaction version at
booking. Reverse and replace the referenced movement together.
Resolve uncertainty by reading both entries and their links.

Use the syndicate-book account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Correct only the second of two identical repayments. Verify the
replacement and reversal on repeat. A superseded approval must leave
the ledger unchanged.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
