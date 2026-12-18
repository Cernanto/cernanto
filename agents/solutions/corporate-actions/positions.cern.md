# Eligible holdings

Type: service

Implements: solutions/corporate-actions/holdings

Uses:

- file:fixtures/holdings.csv
- file:/solutions/shared/alder/accounts.csv
- solutions/shared/controls

Show record-date positions, eligibility, owner and standing choice by
event and account. Also list every eligible account for one event
from the holdings, once each, with no accounts from other events. Accept a new choice only for the authenticated
account owner and exact revision. Keep prior choices, and wait for a
choice until the deadline. Apply staged choices once for run alder,
system positions and the account, checking the event and revision.

Before returning a position, apply any new staged decisions for that
account once. A caller reading the current position needs no
knowledge of the simulation.

## Tests

Uses: solutions/shared/controls

Check that EV-1 lists the 36 eligible accounts once each and that
every returned position belongs to the requested event. AC-36 has
different eligible quantities on EV-1 and EV-5.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
