# Invoice review loop

Type: loop

Uses:

- examples/workflows/invoice-records
- cernanto/decision
- cernanto/llm

Review one supplier invoice by number without changing any records.
Read the invoice and check the ledger first. If already posted,
answer duplicate with no lines checked, no differences and no note.
Otherwise match it against its purchase order and the goods received,
by line number. Check every invoice line. Flag a missing order line,
a quantity above the quantity received, different goods or a different
unit price. Give each flagged line once, in invoice order. Also list the lines where the goods or pack sizes differ.

Identical descriptions match. For each different pair, judge whether
the goods and pack size are the same from the descriptions. In this
catalogue “espresso beans” and “roasted espresso coffee” name the
same product, and 1000 g equals 1 kg. Include those facts in the
judgment. If the comparison is inconclusive, flag the line for a
person without claiming the goods differ. Always check the price.
The price difference in cents is the sum, for ordered lines, of the
invoiced quantity times the invoiced unit price less the same quantity
at the order price. Answer matched when no line is flagged. Otherwise
answer review and draft a single sentence for the buyer from only the
invoice number, the flagged line numbers and the price difference.
Give the difference in euros in that sentence. If a comparison was
inconclusive, include which lines need a person to confirm the goods.
If the note cannot be drafted, still give those facts in plain text.
An unknown invoice
fails in the words of the records.

## Tests

INV-005 and INV-050 each need review of line 1 alone. The price
difference is 15000 cents. The two descriptions name the same coffee
in the same pack size. INV-OK matches, INV-POSTED is a duplicate and
an unknown invoice fails.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
