# Custody instruction book

Type: service

Implements: solutions/corporate-actions/custody-instructions

Uses:

- file:custodian/data/
- file:/solutions/corporate-actions/fixtures/holdings.csv
- solutions/shared/controls

Keep incoming instructions, cancellation requests and status history
by event, account and reference. Accept different instructions up to
the account holding, including several live orders. Refuse excess or
late instructions. Reuse each reference only on identical facts.

Receive a linked cancellation once and initially acknowledge only
receipt. Keep the original active until the final confirmed cancellation
of that exact instruction. Refusal leaves it live. Wait for linked
status until the supplied deadline. For run alder and system custody
take staged acknowledgments, confirmations and refusals against the
original reference. A lost-reply event commits but reports uncertainty.
Show the complete timeline including all active shares.

While waiting on a cancellation, process staged custody responses
for the original instruction internally. Keep waiting across
acknowledgments until that exact cancellation is confirmed, refused
or due.

## Tests

Uses: solutions/shared/controls

On event EV-1, account AC-1 has a position of 2500 shares.
Instruction ELECT-1 is already accepted for its first 1000 shares.
Submit another 600 and verify both fit. Acknowledge a cancellation
of ELECT-1. Both instructions remain live until final confirmation.
Verify a wrong reference, refusal, duplicate and timeout separately
on AC-2 or AC-3 of EV-1, creating fresh instructions first. For a lost
result look up the original reference before any repeat.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
