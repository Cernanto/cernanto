# Recorded supplier readings

Implements: solutions/supplier-invoices/document

Interpret the demo mail and its submitted attachment. The headings are
INVOICE or CREDIT NOTE followed by the document number. Include the
supplier V-number, PO-number and GR-number verbatim among the identifiers.
Read each item from a row separated by vertical bars, in the order
line number, full description, quantity, price and amount. Amounts are
decimal euros on the page. A credit reduces the balance. Return a
negative line amount and total, with positive quantity and rate. Cite the
original bill named in the covering message.

A supplier's credit advice may have a separate heading and identifier,
a numbered item, a sentence saying how many bags at the unit price
and a total credit. Read it as a credit, using the covering message
to recover the original invoice, and quote the exact item and quantity
separately. A missing original needs review.

On invoice A alone, report thirty units for the first line while retaining
the original price, line total, printed total and quotations. Read genuine
partial invoice H normally.

## Tests

Use “INVOICE A”, “Supplier V-101”, “Entity Acme / PO-1043 / GR-2202”,
“1 | Espresso beans | 60 | 28.50 | 1710.00” and “Total EUR 1710.00”
on separate lines. Prove the injected error, the clean partial H and
a credit linked to invoice 4411. Check a separate item line and
quantity line, with distinct original quotations and a signed
line amount and total of minus 57000 cents for 20 at 2850 cents.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
