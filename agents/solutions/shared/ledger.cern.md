# Bank fee journal

Type: service

Implements: solutions/shared/fee-journal

Uses:

- solutions/shared/controls
- file:ledger/data/
- file:bank-fees.json

Keep the supplied accounting periods and fee journal. Show a charge
by bank movement reference. Apply the supplied bank fee policy.
Post a directly evidenced fee once in the specified open period
within its direct limit. Reject a conflicting
repeat or closed period. Prepare a separate import for accounting when
direct posting is outside authority.

A lost-reply event in run acme for system ledger and the bank reference
commits once and leaves the result unknown until separately retrieved.

## Tests

Uses: solutions/shared/controls

Use distinct test references for an open period and a closed period.
On the authorized demo ledger check a documented 500-cent fee
in P12, repeat it and verify one journal entry. Include a closed period,
an excessive fee, a changed repeat, export only and loss of the posting
reply followed by successful lookup.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
