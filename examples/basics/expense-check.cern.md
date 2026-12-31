# Check an expense

Uses: cernanto/llm

Given a receipt image or PDF and a claim in euros, read the merchant,
purchase date and total from the receipt alone. Approve only if the
claim matches the total to the cent. Otherwise flag it for review.

Return the merchant, date, receipt total, claim, difference and decision.
The difference is the claim less the receipt total. If any field is
unreadable, return review and leave unknown values empty.

## Tests

Uses: file:expense-check/coffee.png

Hafen Kaffee, 12 September 2026, €14.90. A claim for €149 needs
review with a difference of €134.10. A claim for €14.90 is approved.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
