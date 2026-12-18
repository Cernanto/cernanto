# Lease case history

Type: service

Implements: solutions/lease-recovery/objection-history

Uses: file:cases/data/

Keep the original calculations, statement revisions, proposed letters,
release reference, deadlines, signatures and linked payables evidence
by tenant, lease, site and year. Record each revision and ledger entry
once. The recoverable balance starts only with the amount on a
confirmed release, never a calculation, draft or estimate. Keep the
imported historic dispatches as real releases in this simulation.
Subtract posted recoveries once, restore verified reversals and show
unrecovered amounts and unresolved work across later calls.

## Tests

For one previously unused site record a calculation of 6000000 cents
and a revised objection of 1000000 cents. Nothing is recoverable
before dispatch. The actual release of 1000000 and a recovery of
600000 leave 400000 outstanding. A repeated recovery leaves 400000.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
