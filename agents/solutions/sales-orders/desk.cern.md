# Inside sales

Uses:

- solutions/shared/order-commitments
- solutions/shared/delivery-evidence
- solutions/sales-orders/interpretation
- solutions/sales-orders/policy
- solutions/sales-orders/correspondence

Confirm a purchase order or change only for an authenticated buyer.
Establish the PO number, part, count, price and total independently
from the buyer's original words. Validate the buyer's part code
and price against the literal line before any reservation. A reading
or its quotation alone is insufficient even when its total balances.
An invalid session goes to review and never reaches the warehouse.
Consider only the buyer part numbers actually ordered when checking
price and available packs. Different packs of one supplier SKU
have distinct quotes. Keep the buyer's original PO across submissions.
An identical repeat recovers the accepted order before checking
remaining stock. Hold conflicting copies without changing the order.

A signed-in instruction changing
a numbered line from its current quantity to a new total applies
to the exact recorded buyer line and part, even after earlier
lines disappear. A new total must cover everything already shipped.
Keep the current version on a repeat. Never act on a negated change.
For a new order with no shipments, report zero delivered units without
asking the delivery system about an order it has not seen. A shipment
record awaiting delivery is evidence of dispatch.
It cannot count as delivered or as missing shipment evidence.

Commit once against the current order and shipment count. Confirm
only the verified order and version. An uncertain or failed write
needs current order and shipment evidence, without retry or confirmation.
A missing delivery record for shipped goods requires review. Report
packs, units, amount, balance, version and the evidence for a hold.

## Tests

Uses:

- solutions/sales-orders/scripted-reader
- solutions/shared/sales
- solutions/shared/deliveries
- solutions/shared/inbox
- solutions/shared/controls
- file:samples/WEB-1.txt
- file:samples/WEB-2.txt
- file:samples/WEB-3.txt

Use session-1. An incorrect session, a changed price, a conflicting
total and a missing line each leave orders and sent mail unchanged.
Both BX12 and BX24 map to P025. The WEB-1 file orders BX12 at
$12.00. The reader proposes BX24 at $24.00. Check that neither
WEB-1 nor PO-WEB-1 exists before and after. Its failure must leave
enough stock for the two valid orders. WEB-3 is 40 packs at $12
for 480 units and WEB-2 is 40 packs at $24 for 960 units. Check
the actual commitments and outbox after redelivery. The shop keeps
state between tests. An existing order has one original confirmation,
even if a duplicate supplies no new message id. On SO-170 only buyer line 2 remains, with 60
shipped. It can already be at 70 after the first run. For line 1,
a new total of 50, and “Do not change line 2 from 100 to 70.”
compare the actual before and after quantities and version for
equality. Do not assume the order still has 100 packs. After
“Change line 2 from 100 to 70.” exactly ten remain outstanding
and repeating leaves the same order and confirmation history.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
