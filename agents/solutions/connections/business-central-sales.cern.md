# Business Central orders and shipments

Implements: solutions/shared/order-history, solutions/shared/delivery-evidence, solutions/sales-orders/confirmation-evidence

Uses: solutions/connections/business-central, cernanto/config, cernanto/webhook

Read the exact buyer order, lines, reservations and posted sales
shipments with the reader account. Preserve the buyer's part, line
number and unit conversion. Separate packs from physical units and
retain partial shipments. Read signed evidence only from an approved
proof source. Follow authenticated changes and reread the shipment.

## Tests

Uses: cernanto/config

Use the order test setting. Compare a partially shipped line with
its original quantity and remaining units. Check a missing order.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
