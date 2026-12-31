# Buyer commitments

Uses: solutions/shared/order-commitments

Given a verified session and one buyer purchase number, look up that
exact purchase number both with and without the PO- prefix. Count
each order only once. Report whether an order was created, its order
numbers, and the total number of physical units currently reserved
across those orders. Count the units from the actual reservations.
Read only. A failed lookup is not an empty result.

## Tests

Uses: solutions/shared/sales

Check a missing purchase number in session-1. Check a real order
against the reservations in that buyer's records. Count a repeated
match only once. Never expose another buyer's orders.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
