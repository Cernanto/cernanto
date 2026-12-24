# Keyword account

Type: service

Implements: solutions/campaign-optimization/bid-state, solutions/campaign-optimization/bid-edit

Uses:

- solutions/campaign-optimization/journal

Simulate two keywords of a theatre's Search campaign: one with a bid of its own, and one that takes its ad group's bid.

Account LANTERN-EU holds campaign G19 with ad group AG19. The group is on Manual CPC in EUR at 1200000 micros, with no experiment. Both keywords are enabled and positive.

- K17 has its own bid, which starts at 1200000 micros. Its source is AD_GROUP_CRITERION.
- K18 shows the same amount from its group. Its source is AD_GROUP, and it has no explicit amount.

Any other account or keyword is refused in words.

A new bid for K17 takes effect once the register grants the permission to send exactly that amount to that keyword. Without it the request is refused and K17 keeps its bid. The group and K18 always keep theirs.

## Tests

Mocks: solutions/campaign-optimization/journal

Read both keywords. A granted 1260000 is acknowledged and K17 shows it, while the group and K18 stay at 1200000. A refused permission leaves K17 as it was, and so does a request for K18.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
