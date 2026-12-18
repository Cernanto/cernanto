# Merchant refunds through Stripe

Implements: solutions/returns-and-warranty/interfaces/refund-operations

Uses: examples/connections/stripe

Refund only merchant-routed Stripe sandbox charges. Require the order
from the original payment's order_id metadata and a two-decimal
currency. Preserve the unit's operation reference on the refund.
Include all matching receipts and unresolved attempts when reconciling.
An unconfirmed outcome stays open for review.

## Tests

Uses: cernanto/config

Use the dedicated test payment and order settings. Refund two different
operations of one cent each against the same payment. Retry the first,
check both by operation and receipt and refuse a store-routed request.
Use fresh references for each test run.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
