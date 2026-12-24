# Apply a Search keyword bid

Uses:

- solutions/campaign-optimization/bid-policy
- solutions/campaign-optimization/work
- solutions/campaign-optimization/availability
- solutions/campaign-optimization/campaign-state
- solutions/campaign-optimization/bid-state
- solutions/campaign-optimization/performance
- solutions/campaign-optimization/journal
- solutions/campaign-optimization/approvals
- solutions/campaign-optimization/bid-edit

Raise the bid of one Search keyword to the amount its approvers signed, after checking again every fact it rests on.

### A change that was already sent

Look for it first, also when the case's permission has ended. Return a settled one as it stands. For one still open read the keyword: when it shows the requested bid settle it as observed_unattributed, and otherwise as unknown.

### What has to hold

A case of another kind is refused and left as it is.

The case is admitted, under a current permission in execute mode with no freeze that pins the digest of the linked bid policy. The simulated company, principal lantern-simulation of account LANTERN-EU, pins none.

Read these facts before asking anyone, and read all of them again before sending:

- The tickets of the case's occurrence are in public sale, in their window and available, with none held or in a basket.
- The campaign is an enabled Search campaign in EUR, in an enabled account, with no experiment.
- The keyword is the one the case names, enabled and positive in that campaign, on Manual CPC in EUR. Its bid is its own, from the source AD_GROUP_CRITERION. One that its group sets is refused, also at the same amount.
- The plan of the case's review has limits for bids.
- The keyword's own results for the two days ending on the pool's closed-through date are certified under the pool's snapshot, in its currency and time zone.

The bid policy sets the new amount from these facts and the plan's limits. A case that falls short of any of them is on hold with the reason.

### Approve and send

Open the exact bid in the register, then ask the approvers. The register can keep the case on hold instead, while its campaign is cooling after another budget or bid change. While the approvers' answer begins with waiting, the case is pending with that answer, and the next call asks them again. Any other answer without an approval, and a fact or an amount that changed since, close the proposal, and the case is closed with that reason.

A bid change is one for its allocation, keyword and reporting window. Its manifest is the pool's snapshot, which stands for the certified results. The evaluation's observations are the readings of the tickets, the campaign and the keyword, each with its own ID and time. It ends at the earliest of the permission's deadline, 60 seconds after an observation, and the next midnight in the account's time zone.

Hand the setter the account, the keyword, the amount in micros and the attempt's ID. The setter spends the permission to send.

Then read the keyword again, also when the setter's answer was lost. The change is confirmed when the setter acknowledged it and the keyword shows it, refused when the setter refused it and the keyword shows the bid before, observed_unattributed when only the keyword shows it, and unknown otherwise. Settle it so with the setter's reference and return the state and its reason.

## Tests

Mocks: solutions/campaign-optimization/work,solutions/campaign-optimization/availability,solutions/campaign-optimization/campaign-state,solutions/campaign-optimization/bid-state,solutions/campaign-optimization/performance,solutions/campaign-optimization/journal,solutions/campaign-optimization/approvals,solutions/campaign-optimization/bid-edit

BID-17 is about keyword K17 of campaign G19 at occurrence T19, with a bid of its own of 1200000 micros. The plan allows a step of 5 percent up to 1300000 micros for days of at least 30 orders at €7 or less. Both days have 30 orders for €180.

With both approvals it sends 1260000 once and is confirmed, under an evaluation whose three observations are less than 60 seconds old. A budget case is refused and the register is left alone. While an approver is missing it is pending, and the setter is left alone.

Refuse K18, whose €1.20 comes from its group, another account, and a campaign with an experiment. Tickets that are held after the approval close the proposal, and the setter is left alone.

A change in the state sending is settled from the keyword after the admission has expired.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
