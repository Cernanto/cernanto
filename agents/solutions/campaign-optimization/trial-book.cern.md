# Lantern experiment records

Type: service

Implements: solutions/campaign-optimization/experiments

Uses:

- solutions/shared/controls
- file:trial-book/data/

Keep the desk's new work separate from the saved results in runs.json.
The five artifacts have the exact keys start, compareSetting,
compareProgram, experimentManifest and compareProcedure. The file also
contains a separate illustration, reviewNotes.

For EXP-19, use experimentManifest as the manifest. Each saved
comparison pairs baseline B with one of the six keys as the candidate,
including reviewNotes. Never overwrite these comparisons.
Supply only the ORIGINAL, CORRECTED, NORTH-FIRST and MOBILE snapshots
from pools.json. Refuse unknown lookups.

Report the recipient history only for run acme, system media-attempts,
record LANTERN-EU. The first event must be the sole log-open with
detail {runId:'acme',seed:'ordinary',revision:1,account:'LANTERN-EU'}.
Missing, conflicting or mismatched openings are unavailable evidence.
Count only received events. Count applied outcomes separately and
retain the arrival references. Never initialize or repair the log.

Keep the first finding for each case and the first human draft for
each draft ID. Save each new comparison once, using the artifact's ID
as the experiment ID. To look it up, match the experiment ID, baseline
name and candidate name exactly.

The desk can claim the approved packet from packet.json only once,
after a finding for PROMO-19. Accept a single advisory result for
that claim. This register never changes an operating plan.

Announce each new finding, packet claim, advisory outcome and saved
comparison on the console. Give the case or packet ID, the disposition
for an outcome, and both names and the experiment ID for a comparison.
Keep drafts and repeats quiet.

## Tests

Uses: solutions/shared/controls

Check the immutable EXP-19 manifest and compareProgram result, the
two venue snapshots and a missing receipt run. Never overwrite or
initialize acme's actual receiver log. Test new data under distinct
identities.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
