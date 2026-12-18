# Lease recovery

Uses:

- solutions/lease-recovery/objection-history
- solutions/shared/rent-ledger

Reconcile a recorded objection to applied rent credits for the exact
tenant, landlord, lease, site, year and amount. A draft, signature
or promise cannot establish recovery. Record each credit and reversal
once by ledger reference, preserving the original entries. Report the
same balance in the case and the reconciliation. Only a confirmed
release starts a balance. Refer disputed or excess credits without
reducing it. A reversal must trace to a posted credit.

## Tests

Uses:

- solutions/lease-recovery/cases
- solutions/shared/purchasing
- solutions/shared/controls

Use Acme, V-103, 2025 and the acme rent-ledger stream.
L-01 at S-01 has a $12,000 release, $4,000 credit and reversal.
Compare the draft, replays and a reversal without an original.
L-02 at S-02 has a $6,000 credit against a $5,000 release.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
