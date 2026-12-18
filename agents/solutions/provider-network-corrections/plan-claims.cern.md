# Claim processing

Type: service

Uses:

- file:plan-claims/data/
- file:fixtures/agreements.csv
- solutions/shared/controls

Implements: solutions/provider-network-corrections/trial, solutions/provider-network-corrections/claim-history, solutions/provider-network-corrections/claim-adjustments, solutions/provider-network-corrections/release-permission

Track permission, releases and final adjustments for each claim line.
Keep the account's historical claims and plans in history.json
separate from the trial batch.

Seed the claim system's existing permissions from the old working
participation rows. For AG-1 the initial permission is East from
1 June 2025 under working revision 1. It must be possible to suspend
it immediately in a clean installation. Do not pre-apply the April
change. Keep the seeded lines and simulated trial prices. Suspend an amendment’s
release permission before a participation change. Activate only the
new approved provider, site, date range, amendment and working versions.
While suspended, refuse all releases for that change.

Expose separate actions to suspend and activate permission, accept
eligible lines and reconcile receipt and adjustment evidence.
Accept eligible lines once by amendment and line with the current
permission and line versions. Return an individual receipt and final
adjustment for each. Keep a complete history of releases including
automatic and manual corrections. Wait for delayed adjustments.
Enforce site and effective dates, no reduction in provider payment
and no increase in member liability at release.

For run linden, system claims, record the amendment, take a staged
exclude of specific lines, manual corrections, pricing revisions, delayed
adjustments or a lost reply once. An exclusion persists for the
amendment. Show the reason as an exclusion in the line’s correction
history without a release. Advance the version on every exclusion
and manual correction. Never release an excluded or already manually
corrected line, including a correction under this very amendment.
Reject the stale selection as a whole when either change arrives,
show updated evidence and keep a staged partial limit for the next
valid selection. A partial event limits that release to the supplied
count. Report only that subset and preserve its receipts.
Honor a pause named release- followed by the amendment before checking
current versions.

## Tests

Uses: solutions/shared/controls

Use CL-21 to CL-60 for 9901000015 at East under AG-1 effective
2025-04-01 through 2025-12-31. Check no release during
suspension, stale refusal, an accepted subset, duplicate receipt,
unknown result and recheck of each remaining line. Stage a change
increasing only the trial member liability and refuse that line.

With 40 eligible lines in a fresh exercise, stage exclude for CL-21
through CL-25, manual-correction for CL-26 and CL-27 individually and
partial for 20. Require zero receipts on the stale original request.
Check that the seven changes are visible on the next read and survive
a retry. Release 20 then the other 13, with no more than one receipt
per line and none at all for the seven changed lines.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
