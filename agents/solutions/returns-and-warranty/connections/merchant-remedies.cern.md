# Merchant remedy authority

Implements: solutions/returns-and-warranty/interfaces/retail-returns

Uses: cernanto/auth, npm:axios@^1

Use the merchant’s shared inspection and reservation service across
the shop, support channels and warehouse. Check the buyer, order,
exact delivered unit and inspection at reservation. Keep one remedy
across refund, repair and replacement. Attach a matching payment
receipt once.

Use the merchant-remedies account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Race a repair with a refund of the same inspected test unit. Confirm
only the winning reservation can accept a receipt, including after
an uncertain response.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
