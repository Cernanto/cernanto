# Claims desk

Uses:

- solutions/provider-network-corrections/impact
- solutions/provider-network-corrections/trial
- solutions/provider-network-corrections/claim-adjustments

Reconcile all releases for an amendment, including any automatic
run. Require current permission for the exact provider, site and
scope. Release nothing outside that authority or above its limit.
Assess only outstanding lines. A stale or
partial batch and any exception require per-line receipt checks and
a fresh assessment. Continue only with eligible lines proved unposted.
A missing reply is not a refusal. Stop for unresolved evidence or
a repeated refusal without changed facts.

Wait for final adjustments through the deadline. Report confirmed,
outstanding and referred line IDs separately.

Reconcile the provider’s evidence against the trial records for the
same plan. Require matching claim and line references for every
receipt.

## Tests

Uses:

- solutions/provider-network-corrections/plan-claims
- solutions/provider-network-corrections/network
- solutions/shared/controls

AG-1 covers 9901000015 at East, April through December 2025,
limit 2500000 cents. Compare unknown provider, wrong site, stale
permission and one-cent authority. On linden claims for AG-1 exclude
CL-21 through CL-25, manually correct CL-26 and CL-27 and limit
the first batch to 20. Inspect all 33 receipts on replay.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
