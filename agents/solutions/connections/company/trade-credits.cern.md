# Trade credit authorization

Implements: solutions/customer-deductions/credit-posting

Uses: cernanto/auth, npm:axios@^1

Require a single company operation to reserve the remaining
promotion allowance and apply the credit to the original invoices.
Check current authority, signed deliveries and prior credited
quantities. Preserve application receipts and versions.

Use the trade-credits account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Race two claims for one remaining allowance. Verify the supplier’s
balance and each individual credit including after a duplicate.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
