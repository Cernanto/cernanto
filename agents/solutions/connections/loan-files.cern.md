# Lender file exchange

Implements: solutions/loan-notices/loan-records

Uses:

- npm:csv-parse@^7
- npm:csv-stringify@^6
- file:/solutions/loan-notices/fixtures/loans.csv
- file:/solutions/loan-notices/fixtures/bookings.csv

Read the supplied lender snapshot relative to its opening date.
Also accept replacement loan and booking CSVs together as native
file bytes for validation and preview. Preserve basis points, cents, entry versions
and links. Reject an orphan correction, mismatched facility or
conflicting duplicate. Keep an absent effective date unknown.
Refuse a calculation that needs missing dated terms.

Produce a booking CSV for operations review with the bank reference,
facility, currency, lender amount, version, and links for reversals
and replacements. Preserve a correction pair together. Reject unsafe
spreadsheet cells. Never submit the file or report a booking.

## Tests

Check L-1 at 1000 basis points and HIST-1 on L-2. Preview a linked
reversal and replacement. Equal amounts with different references
must remain separate.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
