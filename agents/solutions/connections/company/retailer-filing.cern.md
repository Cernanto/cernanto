# Retailer dispute submission

Implements: solutions/customer-deductions/dispute-filing

Uses: cernanto/auth, npm:axios@^1

Use the supplier’s authorized dispute channel. Verify the current
signed mandate, exact deduction revision, evidence, amount and
registered retailer destination at dispatch. Reconcile by the
original business key after a lost reply.

Use the retailer-filing account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Check withdrawal before dispatch, a changed address, a duplicate
packet and acknowledgment without final receipt. Inspect the actual
filing record.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
