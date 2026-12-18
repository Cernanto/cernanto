# Shopify orders and fulfillment

Implements: solutions/returns-and-warranty/interfaces/order-history, solutions/returns-and-warranty/interfaces/delivery-evidence

Uses: solutions/returns-and-warranty/connections/shopify-client, cernanto/webhook

Read orders, line items, fulfillments, returns and transactions in the
development store. Resolve an exact reference to one order. Keep the
original gateway and payment route. Use recorded unit and inspection
references only. Require a source link from the return to the exact fulfilled unit
and its priced line. Refuse ambiguous same-product matches.
Never manufacture a unit id from quantity.

Read shipment events to the last page. A fulfillment alone proves
neither delivery nor signature. Reconcile verified delivery changes
with the current record and preserve the original waiting deadline.

## Tests

Uses: cernanto/config

Use the order test setting. Check a partially fulfilled order and
its remaining units. A missing proof must stay unknown.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
