# Check a supplier bill

Uses: npm:pdf-parse@2, examples/workflows/invoice-records

Given a supplier invoice PDF, read its invoice and purchase order
numbers, numbered lines and total in euros from the paper. Compare
the printed quantities and unit prices with the purchase order by
line number. Work in cents. Report the invoice, the billed and agreed
totals, the difference (billed less agreed) and the lines to review.

Review a quantity or price change, a missing or unexpected line, or a
bad total. Match only when all checks pass. Refuse an unreadable bill
or unknown order. Never post a payment.

## Tests

Uses: file:supplier-check/INV-005.pdf

The attached bill totals €2,060 against €1,910 for PO-005. Flag line 1.
A bill in the same layout at €28.50 per bag with corrected totals
matches that order.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
