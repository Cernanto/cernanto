# Lob test letters

Implements: solutions/lease-recovery/carrier-proof

Uses: cernanto/auth, npm:@lob/lob-typescript-sdk@^1, cernanto/webhook

Create a US test letter from a previously approved synthetic dispatch,
fixed recipient, return address and supplied PDF bytes. Accept only
a Lob test key. Keep the dispatch reference and content identity in
metadata. Reuse the dispatch key on an identical retry and refuse
changed facts. Reconcile by reference before retrying an uncertain
creation. Report the preview and test letter id separately.

Confirm events against the recorded test letter. Verify webhook
signatures and deduplicate events. Report only simulated tracking.
A test event can never satisfy real delivery or signature requirements.
Keep PDF contents and private proof links out of logs.

## Tests

Create a synthetic test proof twice under one fresh reference.
Check a single letter id, an altered repeat, missing signature and
an expired wait. No live key, printing or delivery.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
