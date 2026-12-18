# Election desk

Uses:

- solutions/corporate-actions/holdings
- solutions/corporate-actions/custody-offers
- solutions/corporate-actions/mandate
- solutions/corporate-actions/messages
- solutions/corporate-actions/custody-instructions

Reconcile one account’s election against the reviewed offer, holding
and mandate. Preserve an unchanged instruction. An owner mandate needs
the signed offer revision, option and quantity within the holding.
The offer number in the signed instruction identifies the offer.
The position revision only orders the owner’s updates. Wait for
a missing choice only until the warning deadline. An unauthorized
owner, expired cutoff or stale decision cannot change the book.

The proposal reference is for a new submission. Identify the original
from the custody book for this event and account. Hold multiple live
instructions, a pending cancellation or an uncertain result. For one
live instruction link any cancellation to its actual custody reference.
Only final linked confirmation permits replacement. Recheck authority,
the latest choice, terms and cutoff before sending. Recover uncertain
outcomes by reference. Report the instruction timeline, active quantity
and any unresolved action for staff.

Read the latest position again after cancellation. Wait for the
custodian’s final linked decision through the warning deadline,
including intermediate acknowledgments.

## Tests

Uses:

- solutions/corporate-actions/positions
- solutions/corporate-actions/announcements
- solutions/corporate-actions/custodian
- solutions/shared/controls

On alder, revise EV-1 to offer two. AC-1 has 2,500 shares and
ELECT-1 for 1,000. Owner-1 signs “Offer 2 C1 600” at the position’s
revision. Compare a new proposal reference, acknowledgment and
final refusal on the original's stream. Exercise two live instructions,
stale terms, closed cutoff, missing authority, silence on AC-4, an
old choice on AC-7 and excess quantity on AC-10.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
