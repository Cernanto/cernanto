# Invoice records

The accounts team's read-only practice records. Answer a supplier
invoice by number, a purchase order by number, the quantities received
on that order, and whether the invoice has already been posted.
An unknown number fails in words.

Invoices INV-005, INV-050 and INV-200 have 5, 50 and 200 lines, against
PO-005, PO-050 and PO-200 respectively. All are from the same supplier,
in euro cents, fully delivered and unposted. Line 1 is 60 bags at
2,850 cents each on the order and 3,100 cents on the invoice. The order
calls a bag “Espresso beans, 1 kg” and the invoice calls it “Roasted
espresso coffee, 1000 g”. Every other line, numbered consecutively
from 2, is 10 units of “Filter pack N” at 500 cents each on both, with N its line
number. The receipts name only the line and quantity.

INV-OK and INV-POSTED are copies of INV-005 against PO-005, billed
exactly as ordered including the description. Only INV-POSTED has
already been posted.

## Tests

Check both ends of the largest invoice, its order and its receipts.
Only the first line differs. Check the two exact matches and their
posting status, and an unknown invoice and order.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
