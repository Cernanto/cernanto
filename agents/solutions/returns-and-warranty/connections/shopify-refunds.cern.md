# Shopify managed refunds

Implements: solutions/returns-and-warranty/interfaces/refund-operations

Uses: solutions/returns-and-warranty/connections/shopify-client

Accept only a store-routed test purchase and the original successful
sale or capture. Match the operation to one reserved return unit
and its line. Use the original two-decimal currency and gateway.
Carry the operation in both the refund note and the provider's
idempotency key. Reconcile by order, parent transaction and note.

Confirm the transaction outcome separately from refund creation.
Treat a pending transaction as pending. Refuse a merchant charge,
a live order or an ambiguous match. Never switch payment providers.

## Tests

Uses: cernanto/config

Use the development order and payment settings. Read the complete
history and refuse the merchant route. Only with allow-writes enabled
use the reserved operation test setting, verify its transaction and
repeat the same request without a second refund.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
