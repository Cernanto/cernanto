# Carrier history

Type: service

Implements: solutions/lease-recovery/carrier-proof

Uses:

- file:carrier/data/
- solutions/shared/controls

Record the tracking reference of an already dispatched notice.
Expose separate mailing, delivery, signature and return evidence.
For run acme, system notices and the dispatch reference apply a
staged event once, even during a wait. Wait until the required proof
is complete or the given deadline expires. Keep proof available on
a repeat.

## Tests

Uses: solutions/shared/controls

## License

Copyright: 2026 Cernanto

License: Apache-2.0
