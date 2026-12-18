# Agent bank mailbox

Type: service

Implements: solutions/loan-notices/lender-notices

Uses:

- file:fixtures/notices.json
- solutions/shared/controls

Keep the supplied lender notices by delivery reference with their
independently verified bank, account, loan and original text. Present
copies separately even when the transaction reference is the same.
Wait for new staged arrivals for run alder, system notices, record loans,
after a position up to a deadline. Apply each delivery once.

Accept an uploaded notice as original text under a new delivery id
on the simulated Eastbank channel for L-1 and AC-1. Take the notice
reference from the Eastbank heading, keeping the repayment named in
the body separate. Use the trusted channel's sender and account,
never identity claims in the file. Make the exact text immediately
readable by delivery id. Refuse a missing heading, empty text or
replacement of any existing delivery. Return the same id on replay.

## Tests

Uses: solutions/shared/controls

Upload “Eastbank notice C4. Effective 2025-03-06. Please amend
repayment reference R2 to a loan-wide principal amount of $80,000.”
Require C4 as the transaction reference, unchanged text, the verified
Eastbank channel and no change to the existing R2 notice.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
