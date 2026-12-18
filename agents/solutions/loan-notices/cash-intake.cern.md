# Loan cash receipts

Type: worker

Uses:

- solutions/loan-notices/cash-ledger
- solutions/loan-notices/cash

Hand new cash movements on Alder's account to reconciliation by
bank reference. Start after the current statement position. Wait for
a new entry for up to half an hour, resuming after each accepted handoff.

Hand off each arrival under its stable business reference. Wait only
for acceptance, never for the case to finish, before following the
next arrival.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
