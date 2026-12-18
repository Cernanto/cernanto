# Wholesale sales

Type: service

Uses:

- solutions/shared/controls
- file:sales/data/
- file:/solutions/shared/catalog.csv

Implements:

- solutions/shared/order-history
- solutions/shared/order-commitments
- solutions/sales-orders/confirmation-evidence

Manage wholesale orders, shipments, reservations and available stock
for verified buyers. Preserve original buyer line numbers, gaps and
part mappings. Use USD cents. Show the current terms, contact on file,
accepted date and version, outstanding units and remaining credit.
Create an order and reserve its packs together only within price,
credit and stock. Enforce uniqueness by buyer and PO even concurrently.
Honor identical repeats. Hold conflicting versions. Revise a quantity,
hold, release or cancel outstanding goods only against the current
revision and shipped count. Each confirmed shipment is final. Never reduce below dispatches. Release the
corresponding reservation and report the new version.

Apply staged dispatches once in run acme, system sales, record the order
reference. Honor a pause named revise- followed by that reference before
a change. Recheck after release. A lost-reply event commits once and
reports an unknown outcome. Keep the accepted order searchable.

## Tests

Uses: solutions/shared/controls

For SO-170 verify the registered W-1 contact buyer1@example.test and
the current numeric version. Test BX12 and BX24 under separate new POs and a repeat. Reduce SO-170
to 70 after 60 shipped. In a separate case dispatch past the new quantity
during the pause. Prove no double reservation after an unknown result.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
