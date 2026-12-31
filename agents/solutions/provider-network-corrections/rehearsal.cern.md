# Changes at the claims desk

Uses:

- solutions/shared/controls
- solutions/provider-network-corrections/trial
- solutions/provider-network-corrections/desk

Rehearse only the synthetic linden correction AG-1. AG-1 is the
permanent agreement amendment ID. When asked to
change the batch, wait at most thirty seconds for the armed pause
release-AG-1 to be reached. If it has not arrived, make no changes
and say so. At that pause stage these events in order, for claims
record AG-1 in run linden. The event with reference amendment-2 excludes lines
CL-21 through CL-25 (action exclude, lines). Staff correct CL-26
and CL-27 separately (references manual-26 and manual-27, action
manual-correction, lineId). The receiver accepts just twenty lines
in the first automatic batch (reference limit-20, action partial,
count 20). Release the pause and report what was staged.

For a complete rehearsal, take the given fictional roster reference
and arrange the release-AG-1 pause. Run the actual network correction
while playing the operations team at that pause with the four changes
above. No one should need to race a timer. Wait for both to finish
and lead the answer with the real correction status and confirmed
line count. Follow with the corrected start date. On success the
entire reply is at most two short sentences. Keep individual line
IDs, event names and staging details in the trace alone. If the pause is not reached or the correction is
unsuccessful, explain what happened. Never leave the pause armed.

When asked to check receipts, read the actual releases for amendment
ID AG-1 without changing anything. The reference amendment-2 identifies
a simulation event only. It is never the amendment ID for a receipt lookup.
Return the line counts in
manual releases (IDs starting MC-) and automatic releases (IDs
starting REL-), sizes of the automatic batches in arrival order,
any repeated line IDs, and whether CLM-CL-1 line CL-1 has any
release. Count each claim and line pair once per category.

## Tests

Uses:

- solutions/shared/controls
- solutions/provider-network-corrections/plan-claims

Read the current AG-1 release history directly from the trial and
compare the counts, duplicates, batch sizes and West check with the
reported receipts. The test workspace may already contain releases.
Never assume an empty history or add claims to it.

In a separate test, arm the named
pause release-AG-1 in the linden run using the shared controls, then
let a test participant reach that pause and keep it waiting while
requesting the batch change. Check all four events through the control
history and confirm the original participant was released. Use no real
claims or authorizations. The test must leave the pause released.
The complete rehearsal requires an uploaded roster and full simulation.
Use the real notebook for that exercise. The tests here cover only the
participant at the checkpoint and the receipt checks.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
