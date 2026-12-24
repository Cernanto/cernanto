# Rehearse a campaign decision

Type: job

Uses:

- cernanto/config
- solutions/campaign-optimization/desk
- solutions/campaign-optimization/audit
- solutions/campaign-optimization/replay
- solutions/campaign-optimization/work
- solutions/campaign-optimization/campaign-state
- solutions/campaign-optimization/budget-state
- solutions/campaign-optimization/performance
- solutions/campaign-optimization/journal
- solutions/campaign-optimization/experiments

Run one named synthetic exercise in the installed Solutions
namespace. Always check the current namespace's actual default
bindings before any step, including start. A call ID beginning
with a namespace and slash identifies that namespace. Require
interfaces/chat bound to solutions/shared/chat and these
campaign-optimization interface and provider pairs:

- work uses office
- availability uses ticket-office
- campaign-state uses ad-account
- pause uses ad-account
- budget-state uses ad-account
- budget-edit uses ad-account
- report-feed uses sample-feed
- report-store uses warehouse
- experiments uses trial-book
- performance uses warehouse
- journal uses office
- interpretation uses scripted-reader
- audit-evidence uses evidence-library
- staff-notices uses demo-notices

Refuse absent or unconfirmed bindings before acting. No substitution
from the visitor. Never accept an account, script, provider or
mode. Only start can initialize the simulator. On start read both
campaigns G14 and G19 from LANTERN-EU and then require the acme
receipt witness. Every other step must check the witness before
any other business call. Missing evidence fails the demonstration.
A repeated start never resets anything.

On start check that the installed policy is the recorded one. Replaying
the ORIGINAL pool names the digest of the policy that is installed, and
the details of the EXP-19 manifest are JSON that names the recorded one
at B.policyDigest. When they differ, answer with that mismatch, with both
digests and with the advice to compare in a fresh demonstration. The
saved results then belong to another version of the policy and stay out
of the answer.

For start, compareProgram, compareSetting, compareProcedure and
reviewNotes show the preserved EXP-19 comparison with baseline B
and candidate named exactly by that step. Return the stored summary
first and details second without an extra wrapper. Use the EXP-19
manifest for experimentManifest. Only show verified matching
historical evidence. Do not invent a missing result.

For correctPortfolio, reprioritize and mobileCohorts, replay the
frozen CORRECTED, NORTH-FIRST and MOBILE pools respectively.
Lead with the input's snapshot ID and plan ID. Show each campaign's
decision beside its last closed day, with the cost, the orders and
the report revision of that day.
For wrongReading and acceptNotice review BO-17 and BO-18.
For optimize review PACE-19. For resumeBudget resume the same
case without resending. For knownDelay and unexplained show
the compiled audit for DELAY-10 and MIX-19.
For periods show G19 October 7 to 10 2026. A day that is still
open shows its cost so far and says that its orders are not
certified yet. For inspect, read
both campaign and budget states and the independent receipt
totals, and show any PACE-19 attempt history if opened.
Lead with a short readable answer of at most seven lines, including
the selected action, reason and amount where applicable. Include
the actual detail and call evidence separately. Never invent the
outcome of an operation. This job is confined to the demonstration.

## Tests

Mocks: cernanto/config, solutions/campaign-optimization/desk, solutions/campaign-optimization/audit, solutions/campaign-optimization/replay, solutions/campaign-optimization/work, solutions/campaign-optimization/campaign-state, solutions/campaign-optimization/budget-state, solutions/campaign-optimization/performance, solutions/campaign-optimization/journal, solutions/campaign-optimization/experiments

Use the confirmed simulation bindings and an initialized acme
log throughout this test set. Keep all mocked answers fixed.
A known step returns the original EXP-19 answer without any
extra wrapper. When the installed policy has another digest than the
recorded B, start answers with the mismatch and shows no saved result. Inspect both campaign and budget states and the
recipient counts. Reject an unknown step.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
