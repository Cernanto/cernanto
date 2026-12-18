# Supplier settlement

Uses:

- solutions/supplier-invoices/status
- solutions/shared/fee-journal
- solutions/shared/bank-feed
- file:/solutions/shared/bank-fees.json

Reconcile one booked bank movement to the supplier bills it names.
A conflicting payee stops the entire settlement, including the fee.
Report principal, returns, separately documented fees and unexplained
differences. Keep a returned payment visible as payable.

Apply the supplied bank fee policy for currency and direct authority.
Post a documented fee once in the explicit open period. Verify its
receipt by movement, period and amount before treating it as booked.
An uncertain outcome requires fresh evidence. An unreadable or conflicting
result needs accounting review without reposting. Prepare an import
only for an approved exception with confirmed absence.

## Tests

Uses:

- solutions/shared/bank
- solutions/shared/ledger
- solutions/shared/controls
- solutions/shared/purchasing

Acme’s bill 4411 from V-101 on PO-1057 is for 171000 EUR cents.
Use run and account acme, fresh bank movements and period 2026-12.
Compare principal alone, a fee at the direct limit, one cent over,
USD, a closed period (2026-08) and an unexplained difference.
Inspect the ledger on a lost reply and replay. For a return link
the credit to the debit applied in purchasing by bank reference.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
