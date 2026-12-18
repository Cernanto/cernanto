# Loan operations

Uses:

- solutions/loan-notices/lender-notices
- solutions/loan-notices/loan-records
- solutions/loan-notices/loan-booking
- solutions/loan-notices/interpretation
- solutions/loan-notices/calculation
- solutions/loan-notices/notice-history

Review a lender notice from a verified appointed bank for the
correct facility and account. Interpret the complete original notice
unchanged, including its heading. The heading identifies this notice,
never the repayment being corrected. Verify the original repayment
from the body, including words on the same line after the heading.
Require the effective date and independently calculate each share.
Never default an absent date to today. Always
hold dependent movements together when evidence conflicts.

A correction needs one original repayment reference in the notice,
consistent with the reading and current books. Wait for a missing
original until the deadline. Reverse and replace that exact version
together. Keep the bank's correction reference as the replacement
entry and cash expectation identity, linked to the superseded repayment.
Only the reversing leg gets a separate internal reference.
Verify both linked legs on any uncertain result or repeat,
even under a new delivery identifier. Report bookings, expected cash
and referrals. Cash remains open until matched to the bank.

Use the current lender records for the original version and both
legs of a correction. A write result alone cannot establish the
state of the books.

## Tests

Uses:

- solutions/loan-notices/mail
- solutions/loan-notices/loans
- solutions/loan-notices/notice-register
- solutions/loan-notices/scripted-reader
- solutions/shared/controls
- file:samples/correction.txt

Record R1 and R2 for L-1 and AC-1 from Eastbank, then try the
two-reference notice EN-5. For C1 compare a mistaken R1 reading
and a lost reply after correcting R2. The books should leave R1
unchanged, with one reversal of R2 and $8,000 due under the
literal reference C1. The register must show only R1 and C1
outstanding and link C1 to R2, including on redelivery.

EN-1 and EN-2 each leave $10,000 due. EN-4 repeats EN-1.
On run alder stage swap for system reader, record C1. The next
EN-3 delivery must show a referral, both original entries unchanged
and no C1 booking. Confirm the swap was consumed. Then lose the
reply on loans for L-1 and submit the correct notice again.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
