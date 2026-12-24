# Review a Search keyword

Uses:

- solutions/campaign-optimization/bid-policy
- solutions/campaign-optimization/work
- solutions/campaign-optimization/availability
- solutions/campaign-optimization/campaign-state
- solutions/campaign-optimization/bid-state
- solutions/campaign-optimization/performance

Propose the next bid of one Search keyword from its own results, and leave the account as it is.

The case is an admitted one of the kind bid for the keyword that was asked about, under a current permission with no freeze.

- The tickets of the case's occurrence are in public sale, in their window and available, with none held or in a basket.
- The campaign is an enabled Search campaign in EUR, in an enabled account, with no experiment.
- The keyword is enabled and positive in that campaign, on Manual CPC in EUR. Its bid is its own, from the source AD_GROUP_CRITERION. One that its group sets is refused, also at the same amount.
- The plan of the case's review has limits for bids.
- The keyword's own results for the two days ending on the pool's closed-through date are certified under the pool's snapshot, in its currency and time zone.

The bid policy proposes the amount from these facts and the plan's limits. When one of them falls short, answer that the keyword is held, with the reason and the bid it has.

## Tests

Mocks: solutions/campaign-optimization/work,solutions/campaign-optimization/availability,solutions/campaign-optimization/campaign-state,solutions/campaign-optimization/bid-state,solutions/campaign-optimization/performance

BID-17 is about keyword K17 of campaign G19 at occurrence T19, with a bid of its own of 1200000 micros. The plan allows a step of 5 percent up to 1300000 micros for days of at least 30 orders at €7 or less. Both days have 30 orders for €180, so it proposes 1260000.

Hold K18, whose €1.20 comes from its group. Hold K17 while a ticket is held, in another account, in a campaign with an experiment, and under a plan with no limits for bids.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
