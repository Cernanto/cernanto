# Alder cash

Type: service

Implements: solutions/loan-notices/cash-ledger

Uses:

- solutions/shared/controls
- file:bank/data/

Show only the booked cash and advice for account alder, seeded from the
supplied files. Treat each bill reference as a movement in the loan book. Keep the bank’s original movement reference, currency,
principal, separately evidenced fee, allocations, direction and any
return linked to an earlier payment.

For system bank, use the account as the run and the record name.
Take new statement entries from staged arrivals in order, once per
bank reference across formats. Hold conflicting copies for review.
Wait for a new entry after the given position until its deadline.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
