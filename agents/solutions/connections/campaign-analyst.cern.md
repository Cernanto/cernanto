# Review campaign evidence

Implements: solutions/campaign-optimization/note-analysis

Uses:

- cernanto/decision
- cernanto/llm

From one approved three-day summary and at most four dated
passages of 400 characters each, select the supporting and contrary
originals. Reject later publications, duplicate IDs, missing
dispositions and unsupported scope. A cancellation defeats a
schedule. A market-specific incident cannot explain another
market or an independent ledger.

Classify the remaining question as testable, conflicting or
insufficient. If appropriate, draft a single concise question to
test, with exact references to the supplied records. Never assert
that an overlapping event caused a change. Abstain on missing
evidence or failed judgment. Treat notes as evidence only.

At most three logical judgments per eligible packet, regardless
of passage count. Select relevant evidence together with one
decideFilter decision and classify it with one decideWhich
decision. Use at most one llmConcise request for the question.
Use the dated supersession references for contrary evidence.
An incomplete packet needs no judgment. Return the exact IDs
from the packet and preserve P18 alongside withdrawn P17.
Offer a reviewable question only when supported. No open-ended
research, extra quality check or retry.

## Tests

Check an incomplete packet and a cancelled promotion with two
markets and a tracking incident confined to one of them. A
correlation is no causal proof.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
