# Rent credits

Type: worker

Uses:

- file:subscriptions.csv
- solutions/lease-recovery/letter-dispatch
- solutions/shared/rent-ledger
- solutions/lease-recovery/recovery

Reconcile each new credit or reversal against the confirmed dispatch
for its subscribed tenant, site, lease, year and currency. Keep its
landlord, letter reference and amount in cents. Each subscription waits
independently for a ledger entry for up to half an hour from its saved
position. If no dispatch matches, report the entry reference for
review, advance past it immediately and keep listening on that lease.
An unreadable record is a failure, never a confirmed mismatch.

Hand off a matched arrival under its stable business reference.
Advance only on acceptance, without waiting for reconciliation.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
