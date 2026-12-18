# Company invoice and fee posting

Implements: solutions/shared/bill-posting, solutions/shared/fee-journal

Uses: cernanto/auth, npm:axios@^1

Require a company operation that checks the current approval, order
revision, supplier, receipt quantities and document identity
together at posting. Enforce the treasury fee limit, period and bank
reference at fee posting. Recover uncertain outcomes from the
ledger.

Use the supplier-posting account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Submit two bills for the last units. Check one posting, one refusal
and the exact allocations. Replay a permitted bank fee.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
