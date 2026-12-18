# Settlement status

Uses:

- solutions/shared/settlement-evidence
- solutions/shared/statement
- solutions/shared/bank-feed

Reconcile a supplier bill with its recorded applications and booked
cash by entity, supplier, currency and original movement references.
A movement explicitly naming another supplier cannot settle this bill.
Use only explicit allocations for a grouped payment. An advice alone
leaves the bill open. A cash return reopens reconciliation until the
reversal is recorded. Explain the outstanding balance, fees and conflicts.

## Tests

Uses:

- solutions/shared/purchasing
- solutions/shared/bank
- solutions/shared/controls

Acme’s V-101 bill 4411 has 171000 EUR cents open. Compare the
recorded payment evidence for HK-77640, a different supplier quoting
4411, a missing bill and a remittance without a bank entry.
For an open bill, a grouped debit with no explicit allocation to
that bill leaves the same outstanding balance. An application
without bank confirmation must not establish settlement.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
