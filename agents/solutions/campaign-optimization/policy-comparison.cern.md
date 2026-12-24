# Compare campaign policies

Uses:

- solutions/campaign-optimization/experiments

Compare what two policies or plans decided for the same frozen pool, campaign by campaign, and keep the comparison for review.

Both sets are complete replays of one snapshot. Their policies and plans may differ, since that is what is compared. Match the rows by campaign and budget, and give the increases in common, the campaigns that gained and lost one, the settings that changed and both setting totals. Refuse a different snapshot or opening amount, a duplicate, an incomplete set and an unknown amount.

Save the result once, under the experiment and the names of its two sides. A side's name is its plan, an @ and its policy digest. The label and the details name both sides and the snapshot. The summary is three plain sentences: that the comparison is for review, both setting totals in cents, and which campaigns gained or lost an increase.

A hypothesis that a person selected is recorded as it is written.

## Tests

Mocks: solutions/campaign-optimization/experiments

Compare two digests on one snapshot that have identical totals and different winners: both programs are named in what is saved. Refuse another snapshot and a missing campaign.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
