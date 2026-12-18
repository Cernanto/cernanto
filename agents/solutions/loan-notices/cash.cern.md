# Loan cash reconciliation

Uses:

- solutions/loan-notices/cash-ledger
- solutions/loan-notices/loan-records
- solutions/loan-notices/notice-history
- solutions/shared/statement

Reconcile a statement movement on the alder bank account against lender entries
by facility, bank reference, currency and amount. A payment may
name a superseded repayment. Follow its verified replacement chain
to the one current expectation and attach the cash there. A reversed
entry cannot reopen just because an old reference arrives. Hold broken
or ambiguous links. Statement documents
may corroborate a match. Apply cash once and show the expectations
still outstanding. A return reopens the expectation without changing
principal. The cash account and the lender account are separate
identities. Keep the account on the facility for loan evidence.

## Tests

Uses:

- solutions/loan-notices/desk
- solutions/loan-notices/bank
- solutions/loan-notices/loans
- solutions/loan-notices/notice-register
- solutions/shared/controls

Use Alder account alder, facility L-1 and lender account AC-1.
EN-1, EN-2 and EN-3 leave R1 and C1 open. Compare a missing
movement, wrong facility and wrong currency. Stage an $8,000 USD
credit quoting R2 and a debit returning it. Check the open
expectations and four lender entries through both replays.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
