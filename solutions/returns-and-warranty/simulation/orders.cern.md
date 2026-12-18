# Retail orders

Type: service

Uses:

- solutions/returns-and-warranty/simulation/controls
- file:orders/data/

Implements: solutions/returns-and-warranty/interfaces/order-history, solutions/returns-and-warranty/interfaces/retail-returns

Keep the shop’s orders, catalog, paid units and returns from the supplied records.
Count days back from opening the shop. A blank delivery age means still in
transit. Carry the exact tracked unit from each return through its
priced line, delivery, inspection and reservation. Never match by
product name or the order in which rows appear.

Find or open a return for a purchased unit of the verified buyer, once per
unit. Wait for a return’s inspection verdict until the supplied deadline,
including one already on file. Only the simulated warehouse may set a
verdict, through a staged event.

In demo run acme, accept inspection events named pass or fail for system
orders and the return reference, even when staged before the wait.
A pending wait also takes an incoming verdict, acknowledges its event
once and keeps the original deadline. Another return’s verdict leaves it
waiting. Repeated evidence has one effect.

Before committing a refund reservation, honor a demo pause named
reserve- followed by the unit identifier for up to thirty seconds. Recheck the
unit after release. A competing repair can reserve the unit while its
refund is paused, so pause only a refund. Expiry leaves it unreserved.

Reserve a specific unit for a refund, repair or replacement under a stable
operation reference. Verify the owner, delivery, return and passed inspection
and allow one remedy across all channels even under simultaneous requests.
Only the same operation with the same facts can reuse a reservation.
Keep it pending until its matching receipt is recorded. Report the original
result on a repeat and refuse a conflicting outcome.
Show the reservation for a unit, including its operation reference and
pending or completed status, even while a payment receipt is missing.

For a first receipt, honor the acme pause receipt- followed by the
unit identifier immediately before recording it. The reservation
stays pending and readable during that pause. Recheck the reservation
on release. Expiry after ninety seconds leaves the receipt unrecorded.

## Tests

Uses: solutions/returns-and-warranty/simulation/controls

Use fresh event references on every run, including retries.
A-1101 has two units of the same SKU at different prices. Return
44 is for the second unit only. Check both links, prices and absence
of a reservation on the first. Use fresh eligible units for other cases. Include the two separate
returns on A-1100, the outstanding inspection on A-1007, a wrong buyer,
a unit already replaced and competing reservations for one unit.
Check both orders of arrival of an inspection and its wait, and expiry.
Stage a pass during one pending wait and before another. Deliver a duplicate
and leave a third return waiting through its deadline. Race a repair against
a paused refund. Release after the repair and check exactly one remedy.
Read the pending reservation during a receipt pause and compare
it with the recorded receipt after release.
On the winning unit confirm an identical repeat preserves the receipt
and a conflicting receipt cannot replace it.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
