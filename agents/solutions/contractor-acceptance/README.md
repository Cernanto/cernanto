# Two genuine approvals for $3,000

Riverbend replaces two signed tickets. Crew North and Crew South both worked the same night. The wrong approval would make the amount balance.

[Submissions](samples/submissions.json) · [Approvals](work-orders/data/exceptions.csv) · [Gate times](gate-log/data/access.csv)

## Run the story

Open [Two real approvals for the same $3,000](../notebooks/solutions/contractor-acceptance.md) in the solutions namespace. Follow [the setup](../README.md#local-setup) to use a checkout. Press **Shift Enter** through the cells and check the destination after each decision.

Inspect the approval on the signed shift. After the work order system loses its reply, compare the replacement ticket IDs with those on a renamed submission.

### Additional checks from a checkout

From `agents/` with Node 26 and a local plane, run the automated checks in disposable namespaces.

```sh
node solutions/contractor-acceptance/demo.mjs
node solutions/contractor-acceptance/demo.mjs --spend
```

Check N17 in the original and compare it to S17. The latter is unused but belongs to South. A valid correction replaces $8,000 with $11,000 and consumes only $3,000 more. A repeated submission cannot increase the amount again. If another reviewer spends $2,000 first, leave the old tickets intact.

The first run drops the reply after the replacement commits. The
desk recovers the exact replacement tickets and acceptance evidence
from the work order without submitting again. With `--spend` the
original tickets remain active. Read the order before deciding whether
an interrupted request took effect.

## Submit a correction through the mailbox

Run `node solutions/play.mjs 04 --prepare --intake`. Replace
`NAMESPACE` with the printed name. The worker waits for a message
in the simulated contractors mailbox. Submit the first sample and
inspect the active tickets after the desk answers.

```sh
message=$(node -p 'JSON.stringify({run:"acme",system:"inbox",record:"contractors",action:"receive",reference:"RB-fresh-1",detail:{text:require("./solutions/contractor-acceptance/samples/submissions.json")[0].text,sender:"review@riverbend.example",subject:"Corrected tickets",attachments:[]}})')
cernanto call -n NAMESPACE solutions/shared/controls stageEvent --args "$message" -q
cernanto trace -n NAMESPACE solutions/contractor-acceptance/intake
cernanto call -n NAMESPACE solutions/contractor-acceptance/work-orders showTickets order=PO-1045 -q
```

The two new tickets total $11,000. Repeat the same arrival reference
and check that the total stays unchanged. The email address is synthetic.
The desk checks signed work, gate records and the correct approval.

## Try your own document

Riverbend has two accepted tickets worth $8,000. The proposed replacement adds 20 premium hours. North and South both have approvals for that amount.

[Download the North correction](samples/north.txt).

Use synthetic data only. Use a fresh solutions namespace with the initial demo providers. Run the terminal examples from `agents/`.

**In the UI** choose that namespace. In `solutions/contractor-acceptance/desk`, choose `reviewCorrection`. Attach the same correction to `submission` and `originalText` so the reader and the independent check see the same evidence.

**In the CLI** replace `NAMESPACE` with your simulation namespace. Use either the UI or the commands for one run.

```sh
cernanto call -n NAMESPACE solutions/contractor-acceptance/desk reviewCorrection reference=RB-FILE \
  --file submission=solutions/contractor-acceptance/samples/north.txt \
  --file originalText=solutions/contractor-acceptance/samples/north.txt
cernanto call -n NAMESPACE solutions/contractor-acceptance/work-orders showTickets order=PO-1045 -q
```

With N17, the two replacements total $11,000. The order consumes only the $3,000 difference. A second submission of the same correction must not add to that total.

**Change one detail.** In a clean run change N17 to S17. The price still adds up, but the other crew’s approval should be referred and both original tickets should remain active.

The scripted reader demonstrates a specific case. To try new wording, deploy the ordinary reader with model access in a separate test namespace and select it as the interface default after installation. Keep personal and company data out of the example.

## How the work is divided

Correction → approval and shift evidence → labor assessment → conditional replacement

The table gives each name relative to `solutions/contractor-acceptance/`.
See also the [shared simulated services](../shared/README.md).

| Agent                                      | Kind      | Responsibility                  | What to check                                                                                                                       |
| ------------------------------------------ | --------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [site-access](site-access.cern.md)         | interface | Independent attendance evidence | Read entry, exit and head count for one crew shift from the operator’s gate records. Demo provider [gate-log](gate-log.cern.md).    |
| [work-acceptance](work-acceptance.cern.md) | interface | Work acceptance                 | Read orders, effective rates, approvals, accepted tickets and remaining capacity. Demo provider [work-orders](work-orders.cern.md). |
| [signed-shifts](signed-shifts.cern.md)     | interface | Signed shifts                   | Keep approval tied to the exact crew and revision.                                                                                  |
| [assessment](assessment.cern.md)           | module    | Labor assessment                | Compute the difference from independently signed work.                                                                              |
| [desk](desk.cern.md)                       | task      | Contractor acceptance           | Verify one replacement against the prior tickets.                                                                                   |
| [gate-log](gate-log.cern.md)               | service   | Site access                     | Limit hours using separate site evidence.                                                                                           |
| [intake](intake.cern.md)                   | worker    | Ticket intake                   | Start each case and continue once accepted.                                                                                         |
| [interpretation](interpretation.cern.md)   | interface | Crew correction                 | Give both reading providers the same contract.                                                                                      |
| [reader](reader.cern.md)                   | task      | Read crew correction            | Interpret the supplied text without authority to commit a change.                                                                   |
| [scripted-reader](scripted-reader.cern.md) | task      | Rehearse a mistaken reading     | Inject the documented mistake into the same reading contract.                                                                       |
| [work-orders](work-orders.cern.md)         | service   | Work acceptance                 | Replace the predecessor tickets together under the current cap.                                                                     |
| [work-records](work-records.cern.md)       | service   | Supervisor sign-offs            | Keep signed hours and late revisions.                                                                                               |

## Compare decisions

Compare the two crews and then stage another reviewer's spend.
An hours-only rule sees matching totals. A model may assign a genuine
approval to the wrong crew when reading the correction. Check the
original signed shift, crew, individual predecessor tickets and premium
authorization. The wrong reading must leave both originals in force.
The concurrent cap check belongs to the work-order system and can
protect every caller.

These are failure cases to test with the same inputs and permissions.
The scripted substitution is deliberate. It measures the desk's response
to an error and says nothing about how frequently a model makes it.

## Inspect, replay and change a rule

Use the notebook’s namespace to inspect the decision.

```sh
cernanto contract -n NAMESPACE solutions/contractor-acceptance/desk
cernanto trace -n NAMESPACE solutions/contractor-acceptance/desk
```

Compare active tickets with the two originals. The approval must name the same crew even if the rate and hours add up.

```sh
cernanto call -n NAMESPACE solutions/contractor-acceptance/work-orders showTickets order=PO-1045 -q
cernanto call -n NAMESPACE solutions/contractor-acceptance/work-orders showOrders -q
```

Use a fresh namespace to reset the data. Compare the original evidence,
the proposed action and the actual destination records. A rejection
by the destination is a safeguard for every caller.

In a disposable copy, try this policy change. Require administrator review for increases above $2,500. The valid $3,000 correction must now wait, and the wrong crew’s approval must still be refused.
Redeploy the changed agent and repeat the exercise with fresh records.
Compare the result with the original. Keep the two sets of evidence separate.

## The real form

Match `site-access` to `signed-shifts` by crew and shift. Keep `work-acceptance` simulated until the operator can replace every predecessor and check remaining capacity in one operation.

See [which provider to bind](../connections/BINDINGS.md) for the simulation, local services and company drafts.

Start with service order reads and independent site evidence. Have the operator demonstrate a single conditional replacement against current headroom and all ticket versions before enabling a write. This walkthrough uses invented company data. Verify each operation
with authorized test systems before binding a live implementation. Keep
any unverified action with its current owner.
