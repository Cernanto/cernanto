# Applied receipts

Type: worker

Uses:

- solutions/customer-deductions/balances
- solutions/customer-deductions/deduction-history
- solutions/customer-deductions/recovery

Reconcile newly applied receipts with their original deductions.
Only hand off a receipt when the allocation evidence identifies one
case. Preserve both references. Start after the current ledger entries,
wait for changes for up to half an hour and resume on acceptance.

Match the exact allocation in the registered evidence, even when
several cases concern the same invoice. A shared invoice is not proof.
Hand off each arrival under its stable business reference. Wait only
for acceptance, never for the case to finish, before following the
next arrival.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
