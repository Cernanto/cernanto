# Lantern experiment records

Type: service

Implements: solutions/campaign-optimization/experiments

Uses:

- solutions/shared/controls
- file:trial-book/data/

Keep the supplied historical results independent of the desk.
Read the five saved artifacts in runs.json by the exact keys
start, compareSetting, compareProgram, experimentManifest and
compareProcedure, and the separate reviewNotes illustration.
For EXP-19 the manifest is experimentManifest. Its saved comparisons
have the baseline B and one of those keys as the candidate. They are
never rewritten.
Supply the ORIGINAL, CORRECTED, NORTH-FIRST and MOBILE snapshots
from pools.json. Refuse unknown lookups.

Report the recipient history only for run acme, system media-attempts,
record LANTERN-EU. The first event must be the sole log-open with
detail {runId:'acme',seed:'ordinary',revision:1,account:'LANTERN-EU'}.
Missing, conflicting or mismatched openings are unavailable evidence.
Count only received events. Count applied outcomes separately and
retain the arrival references. Never initialize or repair the log.

Append new findings and human drafts once per identity, and a new
comparison once for its experiment and two names. Reading it back
takes the same three. Return the approved packet only after a matching
PROMO-19 finding, at most once. Only record advisory results against
that claim. This register never changes an operating plan.

## Tests

Uses: solutions/shared/controls

Check the immutable EXP-19 manifest and compareProgram result, the
two venue snapshots and a missing receipt run. Never overwrite or
initialize acme's actual receiver log. Test new data under distinct
identities.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
