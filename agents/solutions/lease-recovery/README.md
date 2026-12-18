# Would you dispute a $12,000 roof repair?

The tenant can charge a repair to operating costs. A roof replacement is excluded. Change one word in the reading before changing the actual statement.

[Statements](fixtures/statements.json) · [Approved terms](leases/data/terms.json) · [Applied estimates](../shared/purchasing/data/rent.csv)

## Run the story

Open [One word is worth $12,000](../notebooks/solutions/lease-recovery.md) in the solutions namespace. Follow [the setup](../README.md#local-setup) to use a checkout. Press **Shift Enter** through the cells and check the destination after each decision.

Compare the work order, repair, ambiguous charge and replacement. Send proof of delivery in stages and compare the dispatch reference after each change.

### Additional checks from a checkout

From `agents/` with Node 26 and a local plane, run the automated checks in disposable namespaces.

```sh
node solutions/lease-recovery/demo.mjs
node solutions/lease-recovery/demo.mjs --amend
```

The $100,000 statement includes $88,000 of routine costs. The original repair produces no objection. The genuine replacement supports a $12,000 objection. Generic “roof work” needs staff. In the separate cap exercise, a late amendment turns a $20,000 draft into $10,000. A $6,000 posted credit leaves $4,000 outstanding.

Use `--amend` to raise the approved cap while dispatch is paused.
After the $6,000 credit is posted, the walkthrough repeats the check
and then reverses that credit. The outstanding amount returns to
$10,000. Check that the dispatch reference stays the same.

## Follow a statement

Run `node solutions/play.mjs 10 --prepare --intake`. The
[subscriptions](subscriptions.csv) start after the initial
statement and twelve monthly estimates on each site. The worker
follows both sites independently. Use the printed namespace to
submit a corrected statement for the second site.

```sh
cernanto call -n NAMESPACE solutions/shared/controls stageEvent --args '{"run":"acme","system":"leases","record":"L-02","reference":"review-site-two","action":"correct-statement","detail":{"statement":"ST-03","text":"Property S-02 / Lease L-02 / 2025 / USD\nRoutine services 120000.00\nTotal 120000.00"}}'
cernanto trace -n NAMESPACE solutions/lease-recovery/intake
cernanto call -n NAMESPACE solutions/lease-recovery/leases findLetter lease=L-02 year=2025 -q
```

Once the new revision reaches the desk, check the dispatched amount
and recipient. Repeat the same arrival reference and check that
there is still only one letter. Delivery proof and any landlord credit
arrive separately.

## Try your own document

The tenant pays ordinary repairs. Replacement work is excluded. Both statements add up to $100,000, and a $12,000 letter would fit the signing limit.

[Download the repair](samples/repair.txt), [replacement](samples/replacement.txt) or [unclear statement](samples/unclear.txt).

Use synthetic data only. Use a fresh solutions namespace with the initial demo providers. Run the terminal examples from `agents/`.

**In the UI** choose that namespace. In `solutions/lease-recovery/leases`, choose `uploadStatement`. Attach the file to `text` with reference `FILE-10`. In `solutions/lease-recovery/desk`, select `reviewStatement` and enter the same statement reference, Acme, L-01, 2025 and a future proof deadline. This exercise gives the simulated reviewer authority to send.

**In the CLI** replace `NAMESPACE` with your simulation namespace. Use either the UI or the commands for one run.

```sh
cernanto call -n NAMESPACE solutions/lease-recovery/leases uploadStatement reference=FILE-10 --file text=solutions/lease-recovery/samples/repair.txt
UNTIL=$(node -p 'new Date(Date.now()+7000).toISOString()')
cernanto call -n NAMESPACE solutions/lease-recovery/desk reviewStatement statementReference=FILE-10 tenant=Acme lease=L-01 year=2025 authorized=true proofDeadline="$UNTIL"
cernanto call -n NAMESPACE solutions/lease-recovery/leases findLetter lease=L-01 year=2025 -q
```

Even if the reader proposes a replacement, the printed charge says repairs. Check for zero disputed cents and no letter.

**Change one detail.** In separate namespaces try the replacement and then the vague “Roof work” wording. Only the explicit replacement supports a $12,000 letter. An accepted letter still requires delivery proof and a posted credit.

The scripted reader demonstrates a specific case. To try new wording, deploy the ordinary reader with model access in a separate test namespace and select it as the interface default after installation. Keep personal and company data out of the example.

## How the work is divided

Statement → calculation from literal labels → tenant release → delivery proof → actual credit

The table gives each name relative to `solutions/lease-recovery/`.
See also the [shared simulated services](../shared/README.md).

| Agent                                          | Kind      | Responsibility                    | What to check                                                                                                              |
| ---------------------------------------------- | --------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| [lease-events](lease-events.cern.md)           | interface | Lease statement arrivals          | Wait for a new statement on the selected lease up to the deadline. Demo provider [leases](leases.cern.md).                 |
| [letter-dispatch](letter-dispatch.cern.md)     | interface | Objection dispatch and receipts   | Show approved amendments and dispatch one itemized objection for a lease and year. Demo provider [leases](leases.cern.md). |
| [objection-history](objection-history.cern.md) | interface | Lease objection history           | Retain the history of each lease and statement year across deployments. Demo provider [cases](cases.cern.md).              |
| [carrier-proof](carrier-proof.cern.md)         | interface | Carrier evidence                  | Check delivery and signature separately.                                                                                   |
| [calculation](calculation.cern.md)             | module    | Lease calculation                 | Require a printed exclusion before disallowing a charge.                                                                   |
| [cases](cases.cern.md)                         | service   | Lease case history                | Link a statement to the notice and actual recovery.                                                                        |
| [desk](desk.cern.md)                           | task      | Statement desk                    | Recompute site-specific charges.                                                                                           |
| [evidence](evidence.cern.md)                   | interface | Approved lease records            | Read the approved terms without sending a notice.                                                                          |
| [intake](intake.cern.md)                       | worker    | Statement revisions               | Start a case and resume on acceptance.                                                                                     |
| [credit-intake](credit-intake.cern.md)         | worker    | Rent credits                      | Follow credits and reversals by lease.                                                                                     |
| [interpretation](interpretation.cern.md)       | interface | Landlord statement                | Give both reading providers the same contract.                                                                             |
| [leases](leases.cern.md)                       | service   | Tenant lease records and dispatch | Validate current versions at dispatch.                                                                                     |
| [notice](notice.cern.md)                       | task      | Notice desk                       | Track the sent objection and evidence deadline.                                                                            |
| [carrier](carrier.cern.md)                     | service   | Carrier history                   | Separate dispatch from delivery and signature.                                                                             |
| [reader](reader.cern.md)                       | task      | Read landlord statement           | Interpret the supplied text without authority to commit a change.                                                          |
| [recovery](recovery.cern.md)                   | task      | Lease recovery                    | Count credits only once and reverse them when needed.                                                                      |
| [scripted-reader](scripted-reader.cern.md)     | task      | Rehearse a mistaken reading       | Inject the documented mistake into the same reading contract.                                                              |

## Compare decisions

Compare ordinary repairs with [the skylight work](samples/skylights.txt).
The latter describes what the contractor did. The reader proposes a
category. The [work orders](leases/data/work-orders.csv) record what
happened to the asset. They contain no accounting classification.
For WO-73 the same roof remains in service and there was no installation.
Switch only the reference to WO-74. The words still suggest repairs,
but the asset serial changed and one unit was installed. Require review
without sending a letter. Try the incomplete, wrong-site and wrong-amount
orders as well. A literal-label parser would refer it. A model acting
alone might call it a replacement. Try changing just the reference
or amount. Hold the unsupported item. Check dispatch, delivery and
actual credit separately. A carrier acknowledgment is no recovery.

These are failure cases to test with the same inputs and permissions.
The scripted substitution is deliberate. It measures the desk's response
to an error and says nothing about how frequently a model makes it.

## Inspect, replay and change a rule

Use the notebook’s namespace to inspect the decision.

```sh
cernanto contract -n NAMESPACE solutions/lease-recovery/desk
cernanto trace -n NAMESPACE solutions/lease-recovery/desk
```

Use the first lease for the roof exercise and the second for the amendment. A sent letter, a delivery signature and a posted credit are three separate facts.

```sh
cernanto call -n NAMESPACE solutions/lease-recovery/leases findLetter lease=L-01 year=2025 -q
cernanto call -n NAMESPACE solutions/lease-recovery/leases findLetter lease=L-02 year=2025 -q
```

Use a fresh namespace to reset the data. Compare the original evidence,
the proposed action and the actual destination records. A rejection
by the destination is a safeguard for every caller.

In a disposable copy, try this policy change. Require specialist review for objections above $9,000. The revised $10,000 letter must now remain unsent while the deadline stays visible.
Redeploy the changed agent and repeat the exercise with fresh records.
Compare the result with the original. Keep the two sets of evidence separate.

## The real form

Align `lease-events`, `evidence` and `letter-dispatch` with the tenant’s current records. Use durable `objection-history`. Dispatch, carrier proof and collection remain three independent checks.

See [which provider to bind](../connections/BINDINGS.md) for the simulation, local services and company drafts.

Read verified lease terms and payment history first. Test carrier transport and proof independently. The tenant must enforce current approved versions when dispatching a letter and protect against repeat dispatch. This walkthrough uses invented company data. Verify each operation
with authorized test systems before binding a live implementation. Keep
any unverified action with its current owner.
