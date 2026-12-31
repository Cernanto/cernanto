# Invoice matching

Type: module

Decide what a proposed supplier document can allocate against its
order, receipts and active postings. Verify literal identifiers,
full product descriptions, currency, quantities, prices and totals
against the page. Check line arithmetic in cents and the printed total.
For a discrepancy between a printed amount and the product of the
proposed quantity and price, the source figure is the printed amount
and the proposed figure is the computed amount. The difference is
proposed minus source.
Accept complete or partial bills only within the remaining received
units. Distinguish a missing receipt, unchanged duplicate and conflict.

For a credit require one active original named independently of the
credit identifier. Verify the figures against the original allocation,
including prior reductions. For a single-item narrative, match each
proposed fact to a distinct printed value even across separate lines.
A number inside a reference is never a quantity. Hold unclear attribution,
withdrawals or contradictory evidence. Explain the allocation or the
exact discrepancies.

## Tests

Compare the same 30-unit proposal against printed quantities of
60 and 30 at €28.50. Use two bills competing for the final units.
For a credit, put the item, quantity, rate and amount on separate
lines in different orders. Name the original only in the letter.
Include a conflicting receipt and a quantity found only in an identifier.
Check each mismatch in supplier, order, currency, product, quantity,
rate, arithmetic and printed total separately. Include a missing receipt,
a void posting, an exact repeat, a changed copy, two receipts on the
same line, a prior reduction, an excessive credit and two possible
originals. For a single-item reduction compare a negative amount
with positive units to mixed signs and a withdrawn credit.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
