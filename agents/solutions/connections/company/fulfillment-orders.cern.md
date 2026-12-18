# Warehouse order commitments

Implements: solutions/shared/order-commitments, solutions/sales-orders/confirmation-evidence

Uses: cernanto/auth, npm:axios@^1

Verify the registered buyer session and the current product, pack,
price and credit terms. Require stock reservation and the latest
shipped quantity in the same transaction as order acceptance or
revision. Resolve a lost result by buyer purchase order and version.

Use the fulfillment-orders account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Race a shipment with an order reduction. Check the reserved units,
contact and version after a repeat and after a conflicting PO.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
