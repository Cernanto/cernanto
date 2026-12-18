# Lender books

Type: service

Uses:

- file:loans/data/
- file:fixtures/bookings.csv
- file:fixtures/loans.csv
- file:/solutions/shared/alder/accounts.csv
- solutions/shared/controls

Implements: solutions/loan-notices/loan-records, solutions/loan-notices/servicing, solutions/loan-notices/loan-booking

Serve the independent borrower-side snapshot in servicing.json for
the default account. Keep it separate from the lender's bookings.

Keep the supplied facilities and lender entries. Book a new movement
once by account, loan and bank transaction reference. Refuse conflicting
facts. Wait for a particular predecessor through the requested deadline.
Under the original version, apply a linked reversal and replacement
together once per correction, or reverse alone when requested. Return
the resulting references and net lender amounts in cents. Each principal
repayment and its replacement shows the lender amount as expected cash
in the facility's currency. Reversals create no new expectation.
Keep the superseded movement and link both correction legs to it.

For run alder, system loans and the facility, apply a staged stale
revision before committing or report a lost reply after committing.
Honor a pause named correct- followed by the correction reference.
Keep every leg available for lookup.

## Tests

Uses: solutions/shared/controls

On L-1 use two equal repayments with distinct references. Correct the
second once, repeat the correction and verify the first is unchanged.
Include a concurrent edit, a pure reversal and an uncertain response.
Check the recorded expected cash on R1 at $10,000 and on the replacement
C1 at $8,000 after a correction to R2. Only those two are outstanding.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
