# Advertising desk

Uses:

- solutions/campaign-optimization/work
- solutions/campaign-optimization/interpretation
- solutions/campaign-optimization/availability
- solutions/campaign-optimization/campaign-state
- solutions/campaign-optimization/budget-state
- solutions/campaign-optimization/performance
- solutions/campaign-optimization/policy
- solutions/campaign-optimization/approvals
- solutions/campaign-optimization/journal
- solutions/campaign-optimization/executor

Decide one advertising case: pause the campaign of a closed performance, or change a daily budget after reviewing the whole pool.

For a box-office notice, pause a campaign only when the whole instruction asks to stop that performance and the reading, signed closure and campaign mapping agree.

### Who may ask, and what comes first

An operating company's cases come only from solutions/campaign-optimization/intake, under a permission that pins the linked policy's digest. The simulated company, principal lantern-simulation of account LANTERN-EU with no pinned digest, takes any caller. Bids and daily audits belong to other agents and are refused here.

A change that was already sent goes to the executor to be settled, also after the permission has ended. A denial, a review by a person, a closed proposal and a stored review that leaves the campaign as it is are final for their revision and are returned as they stand. Everything else needs an admitted case and a current permission with no freeze.

The permission's mode says how far to go. In observe return the proposal. In shadow also keep it as the case's shadow proposal. In execute record the decision and act on it. The status of a proposal alone is proposed.

### A pause

Read the tickets by the case's occurrence ID, and the campaign. A pause needs the signed close and an enabled campaign of an enabled account with no experiment. On Google that is a Search campaign. The tickets are in public sale, in their window, with none available, held or in a basket.

Have a notice read, then check its original text, that reading and the venue's listings with the policy. When the reading names another performance the case goes to a person: status review, reason target_mismatch. A signed closure stands on its own authority.

Record the decision as verified, with the policy's reason, and hand the case to the executor. Any other result is recorded as denied with its reason.

### A budget

Read the register's version, holds and cooling campaigns for this review before anything else. A campaign that it names is cooling. Then read every campaign of the pool and its live budget, which is its current amount. A paused or excluded campaign counts with its amount and needs no report. For every other one read the certified days, three of them ending on the pool's closed-through date. A campaign whose report is missing, or has another snapshot, currency or time zone than the pool, holds alone with the reason report_mismatch. A campaign is ineligible to change when it is anything but a Google Search campaign, when its account is not enabled, when it has an experiment, or when its budget is shared, not daily or not in EUR. The tickets of the case's performance say whether that campaign is on sale.

Review the whole pool with the policy, with the holds of other reviews as the open holds. In execute mode store that review as it came, also when a campaign is missing.

What is stored for this case's campaign decides. An increase or a decrease goes to the executor, after the approvers when it needs their approval. For anything else return the stored status and reason. A review that no longer fitted the register is evaluated again at the next call.

While the approvers' answer begins with waiting, the case is pending with its proposal, and the next call asks them again. Any other answer without an approval closes the proposal with that reason.

## Tests

Mocks: solutions/campaign-optimization/work,solutions/campaign-optimization/interpretation,solutions/campaign-optimization/availability,solutions/campaign-optimization/campaign-state,solutions/campaign-optimization/budget-state,solutions/campaign-optimization/performance,solutions/campaign-optimization/approvals,solutions/campaign-optimization/journal,solutions/campaign-optimization/executor

The tester is a caller of the simulated company, whose campaigns are G14 for MAT-17 at occurrence T14 with budget B14 and G19 for EVE-17 at occurrence T19 with budget B19, on 17 October 2026.

BO-17 says “Stop the MAT-17 listing for 17 October 2026 at 14:00. Keep the EVE-17 listing for 17 October 2026 at 19:30.” Both campaigns could be paused. A reading that selects EVE-17 gives review with target_mismatch and the executor is left alone. The true reading, MAT-17 quoted exactly, is recorded as verified and handed over.

In one pool both campaigns qualify for an increase, G19 first. The register receives one plan with both increases under the version that was read before the campaigns were. When the register names G19 as cooling, the plan holds it and still raises G14. When the pool asks for a manual review, the increase waits for the approvers and the executor is left alone.

The signed closure HALT-M14 is about M14, a campaign on Meta with no budget. It is recorded as verified and handed over.

A case whose change was sent reaches the executor after its admission has expired. A case that was never sent is then refused.

In shadow mode the proposal is kept as a shadow, and the register receives no review.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
