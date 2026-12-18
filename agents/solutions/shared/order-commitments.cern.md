# Wholesale order commitments

Type: interface

Verify a buyer session, look up customer parts, agreed prices and
stock, and find orders by buyer and purchase reference. Show the
current version, shipments, packs, units, reservations and balance.
Keep each buyer line number from the order, including gaps after a
shipment. A change names the original line and part together.
For each committed line, show the physical units per pack and
the original price, both before and after a change.

Accept a buyer order and reserve all its lines together within stock,
price and credit limits. Revise, hold, release or cancel only the
outstanding quantity against the current version and shipment count.
Enforce uniqueness by buyer and purchase number. An identical request
recovers its result. Refuse conflicts and report uncertain outcomes.

## Tests

With an authorized test buyer and order, replay the same purchase
number, then change the quantity after a partial shipment. Compare
the final reservation, shipped quantity and buyer line. In read-only
mode verify refusal without reserving stock.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
