# Business Central order commitments

Implements: solutions/shared/order-commitments

Uses: solutions/connections/business-central, cernanto/config

Confirm or revise buyer commitments in the sandbox order account.
Require an authenticated customer and current prices. Require the company to enforce buyer PO
uniqueness, credit, reservation and the latest shipment position at
commit. Preserve the exact line version and refuse a stale update.
An order version alone cannot prove an unchanged warehouse position.

Without the required company operation, allow inquiries and refuse
commits. Reconcile an uncertain result against the original business
key before reporting any accepted quantity.

## Tests

Uses: cernanto/config

Read the test buyer and order. Check a stale change and an unauthorized
buyer. Only with allow-writes use an isolated PO, repeat it and race a
reduction with a shipment. Check the final reservation at the source.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
