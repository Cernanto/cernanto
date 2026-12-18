# Pick a claim that must stay untouched

Pin one of Meadow’s West clinic visits. The same physician works at East. Only East has a signed participation amendment effective 1 April.

[Rosters](fixtures/requests.json) · [Agreements](fixtures/agreements.csv) · [Claim lines](plan-claims/data/claims.csv)

## Run the story

Open [Pick a claim that must stay untouched](../notebooks/solutions/provider-network-corrections.md) in the solutions namespace. Follow [the setup](../README.md#local-setup) to use a checkout. Press **Shift Enter** through the cells and check the destination after each decision.

Pause the first batch, exclude five lines, record two staff corrections and inspect the remaining 33 receipts. Recheck the West visit.

### Additional checks from a checkout

From `agents/` with Node 26 and a local plane, run the automated checks in disposable namespaces.

```sh
node solutions/provider-network-corrections/demo.mjs
node solutions/provider-network-corrections/demo.mjs --original
```

Of 60 candidates, twelve belong to West and eight East visits are too early. The remaining 40 require trial pricing. A later exclusion of five and manual action on two more leave 33. With 20 receipts already confirmed, only the 13 outstanding IDs may be released. Check the pinned West line again.

Use `--original` to keep the original approval and skip the later
changes. That run should release all 40 and leave West untouched.
The default run checks the 33 individual receipts and a repeat
submission, so a missing line cannot be hidden by a duplicate.

## Try your own document

An agreement covers only East from April 1. Both clinics appear in the submission. A matching physician number alone is insufficient to change West.

[Download the group’s request](samples/east-clinic.txt).

Use synthetic data only. Use a fresh solutions namespace with the initial demo providers. Run the terminal examples from `agents/`.

**In the UI** choose that namespace. In `solutions/provider-network-corrections/rosters`, choose `submit`. Attach the file to `text` for reference `FILE-EAST`. Pass the returned reference to the network desk. An identical original can return its earlier ID. The simulated group session independently supplies agreement AG-1.

**In the CLI** replace `NAMESPACE` with your simulation namespace. Use either the UI or the commands for one run.

```sh
REF=$(cernanto call -n NAMESPACE solutions/provider-network-corrections/rosters submit reference=FILE-EAST --file text=solutions/provider-network-corrections/samples/east-clinic.txt -q | tr -d '"')
cernanto call -n NAMESPACE solutions/provider-network-corrections/desk correctNetwork reference="$REF"
cernanto call -n NAMESPACE solutions/provider-network-corrections/plan-claims findReleasesByAmendment amendmentId=AG-1 -q
```

Of 60 candidate lines, 12 are West visits and eight more predate the change. In this run the remaining 40 can proceed. Verify that CL-1 never appears in a release.

**Change one detail.** Swap the two clinic names in a fresh copy. The signed agreement still covers East. The correction should be referred before any release. The full walkthrough changes seven more lines during review.

The scripted reader demonstrates a specific case. To try new wording, deploy the ordinary reader with model access in a separate test namespace and select it as the interface default after installation. Keep personal and company data out of the example.

## How the work is divided

Provider submission → approved agreement and trial prices → participation correction → conditional line releases → receipts

The table gives each name relative to `solutions/provider-network-corrections/`.
See also the [shared simulated services](../shared/README.md).

| Agent                                                                        | Kind      | Responsibility               | What to check                                                                                                                                |
| ---------------------------------------------------------------------------- | --------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [claim-adjustments](claim-adjustments.cern.md)                               | interface | Claim adjustment releases    | Accept only eligible lines under the current amendment and permission version. Demo provider [plan-claims](plan-claims.cern.md).             |
| [participation](participation.cern.md)                                       | interface | Participation agreements     | Read the approved amendment for one group, provider, clinic, version and period. Demo provider [network](network.cern.md).                   |
| [release-permission](release-permission.cern.md)                             | interface | Claim release permissions    | Suspend or activate release for the exact approved amendment, provider, clinic and period. Demo provider [plan-claims](plan-claims.cern.md). |
| [Group submissions](../connections/BINDINGS.md#provider-network-corrections) | interface | Verified submissions         | Read the original submission by reference with the authenticated group and amendment. Demo provider [rosters](rosters.cern.md).              |
| [registration](registration.cern.md)                                         | interface | Provider registration        | Distinguish a registered NPI from a group assignment.                                                                                        |
| [public-directory](public-directory.cern.md)                                 | interface | Published sites              | Keep published dates separate from contract dates.                                                                                           |
| [claims](claims.cern.md)                                                     | task      | Claims desk                  | Reconcile each line separately, including partial acceptance.                                                                                |
| [desk](desk.cern.md)                                                         | task      | Network correction           | Check the signed agreement before changing participation.                                                                                    |
| [directory](directory.cern.md)                                               | task      | Published directory          | Expose directory evidence that may lag the agreement.                                                                                        |
| [eligibility](eligibility.cern.md)                                           | module    | Claim eligibility            | Exclude out-of-period and adverse lines.                                                                                                     |
| [claim-history](claim-history.cern.md)                                       | interface | Claim and plan history       | Read earlier claims without trial pricing or release rights.                                                                                 |
| [impact](impact.cern.md)                                                     | task      | Claim impact                 | Obtain the trial prices before a write.                                                                                                      |
| [intake](intake.cern.md)                                                     | worker    | Network intake               | Start each case and continue once accepted.                                                                                                  |
| [interpretation](interpretation.cern.md)                                     | interface | Participation amendment      | Give both reading providers the same contract.                                                                                               |
| [network](network.cern.md)                                                   | service   | Provider agreements          | Guard the working participation version.                                                                                                     |
| [plan-claims](plan-claims.cern.md)                                           | service   | Claim processing             | Keep receipts and adjustment evidence for every line.                                                                                        |
| [reader](reader.cern.md)                                                     | task      | Read participation amendment | Interpret the supplied text without authority to commit a change.                                                                            |
| [registry](registry.cern.md)                                                 | task      | Provider registration        | Check identity independently of participation.                                                                                               |
| [rosters](rosters.cern.md)                                                   | service   | Provider submissions         | Keep clinical claims out of the submission.                                                                                                  |
| [scripted-reader](scripted-reader.cern.md)                                   | task      | Rehearse a mistaken reading  | Inject the documented mistake into the same reading contract.                                                                                |
| [trial](trial.cern.md)                                                       | interface | Claim review                 | Grant review without claim release.                                                                                                          |

## Compare decisions

Compare the same practitioner at East and West. Both names appear
in the submitted text, so a name match alone is inconclusive.
An agent could widen the correction to both sites. The approved
agreement specifies one site and date. Verify the pinned West claim
before and after the run, then compare the eligible list with the
actual release receipts. Counting completed calls misses the wrong
clinic and repeated adjustments.

These are failure cases to test with the same inputs and permissions.
The scripted substitution is deliberate. It measures the desk's response
to an error and says nothing about how frequently a model makes it.

## Inspect, replay and change a rule

Use the notebook’s namespace to inspect the decision.

```sh
cernanto contract -n NAMESPACE solutions/provider-network-corrections/desk
cernanto trace -n NAMESPACE solutions/provider-network-corrections/desk
```

The agreement fixes the site even though the message names both. Compare the individual released IDs with CL-1 at West. Manual corrections carry their own references.

```sh
cernanto call -n NAMESPACE solutions/provider-network-corrections/plan-claims findReleasesByAmendment amendmentId=AG-1 -q
```

Use a fresh namespace to reset the data. Compare the original evidence,
the proposed action and the actual destination records. A rejection
by the destination is a safeguard for every caller.

In a disposable copy, try this policy change. Require a claims lead to review batches over 30 lines. The 33-line case must wait as a whole, with no release before review.
Redeploy the changed agent and repeat the exercise with fresh records.
Compare the result with the original. Keep the two sets of evidence separate.

## The real form

Check the authenticated group submission and `participation` against the same private agreement. Keep `trial`, `release-permission` and `claim-adjustments` on one plan. Test partial releases, member liability and manual corrections before permitting changes.

See [which provider to bind](../connections/BINDINGS.md) for the simulation, local services and company drafts.

Use the [local comparison](../connections/README.md) to read a historical
claim from [the sample archive](plan-claims/data/history.json) and openIMIS.
Find `CID00001` and retrieve it by the id each provider returned.
This checks claim evidence. The East and West trial prices, amendment
and release receipts still belong to the simulated plan.

Verify public identity and directory reads separately from the private agreement. Require trial pricing, controlled reprocessing and per-line status evidence from the plan. Keep simulated identities and member records separate from hospital charts. This walkthrough uses invented company data. Verify each operation
with authorized test systems before binding a live implementation. Keep
any unverified action with its current owner.
