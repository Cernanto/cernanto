# Invoice reader

Uses: npm:pdf-parse@2

Given a coffee invoice PDF, read the line for Espresso beans in the
table with columns Line, Description, Quantity, Unit price and Amount.
Answer with the number of bags and the total in euros printed on the bill.
Report an error if either number is missing.

## Tests

Uses: file:invoice-reader/A.pdf, file:invoice-reader/H.pdf

A lists 60 bags for €1,710. H lists 30 bags for €855.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
