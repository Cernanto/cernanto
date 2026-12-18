# Delivery evidence

Type: service

Implements: solutions/returns-and-warranty/interfaces/delivery-evidence

Uses:

- solutions/returns-and-warranty/simulation/controls
- file:deliveries/data/retail.csv

Show the retail shipments and signed proof for an order and its
tracked units, with quantities and actual delivery dates. Count delivery
ages from the day the records are loaded. A blank age means in transit.

Keep corrections in order and wait for a new proof after the caller’s
position, including one already received, up to the supplied deadline.
For run acme, system deliveries and the order reference, apply staged
shipment or proof changes once and acknowledge the result.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
