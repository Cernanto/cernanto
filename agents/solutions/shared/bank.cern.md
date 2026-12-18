# Bank movements

Type: service

Implements: solutions/shared/bank-feed

Uses:

- solutions/shared/controls
- file:bank/data/

Show booked movements and advice for a single account seeded from the
supplied files. Keep the bank’s original movement reference, currency,
principal, separately evidenced fee, allocations, direction and any
return linked to an earlier payment. Preserve a movement's optional
supplier identifier on the statement, lookup and arrival feed.
An absent supplier stays unknown. Different suppliers for the same
bank reference are conflicting copies.

For system bank, use the account as the run and the record name.
Take new statement entries from staged arrivals in order, once per
bank reference across formats. Hold conflicting copies for review.
Wait for a new entry after the given position until its deadline.

## Tests

Uses: solutions/shared/controls

On account acme book debits for V-101, V-114 and an unnamed payee.
Compare the supplier across the arrival and its recorded movement.
Repeat the first reference with a different supplier and inspect
the held entry and the unchanged original.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
