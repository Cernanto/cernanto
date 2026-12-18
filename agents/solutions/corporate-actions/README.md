# Can Alder replace its election yet?

Alder has 2,500 shares. A 600-share replacement can fit alongside the 1,000 already under instruction. Eastbank acknowledges the request to cancel. Are the original shares still committed?

[Offer revisions](fixtures/offers.json) · [Position evidence](fixtures/holdings.csv) · [Instructions](custodian/data/instructions.csv)

## Run the story

Open [Did the bank actually cancel the order?](../notebooks/solutions/corporate-actions.md) in the solutions namespace. Follow [the setup](../README.md#local-setup) to use a checkout. Press **Shift Enter** through the cells and check the destination after each decision.

You play the owner and the custodian. Check the active shares after acknowledgment, change the offer while the cancellation is pending, then compare the final instructions.

### Additional checks from a checkout

From `agents/` with Node 26 and a local plane, run the automated checks in disposable namespaces.

```sh
node solutions/corporate-actions/demo.mjs
node solutions/corporate-actions/demo.mjs --refuse
```

The default run asks review to start an election for AC-1. The
`--refuse` run starts intake instead. The issuer and custodian workers each wait for their own feed.
Whichever sees a matching revision hands it to review and resumes
on acceptance. Inspect the cancellation in the custodian’s book.
A preview alone cannot put it there. The launcher scopes intake to
AC-1. Without an account setting the desk uses the eligible holdings
on that event. Only a caller explicitly requesting an empty account
list gets a preview.

First try the swapped codes. Both exist, but the issuer says C1 means cash and S1 means stock. The review must stop before sending a cancellation. With the correct reading, receipt of a cancellation request leaves 1,000 live. Revise the choice from 600 to 400 while waiting. Only final cancellation with the correct reference can permit a replacement on the latest terms. Inspect the entire instruction history for overlap. Use `--refuse` to leave the original 1,000 shares in force for an analyst.

## Try your own document

Alder owns 2,500 shares. A new 600-share instruction would fit alongside the existing 1,000. First establish what the issuer actually offered.

[Download revision 2](samples/offer-2.txt) or [revision 3](samples/offer-3.txt). Start with revision 2.

Use synthetic data only. Use a fresh solutions namespace with the initial demo providers. Set the issuer feed with the `feed-id` cell before submitting the amendment. Run the terminal examples from `agents/`.

**In the UI** choose that namespace. In `solutions/corporate-actions/filings`, select `fileAmendment` and attach the file to `text`. Set `event` to `EV-1` and `revision` to 2. The custodian must publish its own notice independently. Use the calls below to apply that notice and review the terms with an empty account list.

**In the CLI** replace `NAMESPACE` with your simulation namespace. Use either the UI or the commands for one run.

```sh
cernanto call -n NAMESPACE solutions/corporate-actions/filings fileAmendment event=EV-1 revision=2 --file text=solutions/corporate-actions/samples/offer-2.txt
cernanto call -n NAMESPACE solutions/shared/controls stageEvent run=alder system=notices record=EV-1 reference=notice-2 action=revise 'detail:={"revision":2}'
UNTIL=$(node -p 'new Date(Date.now()+60000).toISOString()')
cernanto call -n NAMESPACE solutions/corporate-actions/announcements applyStaged event=EV-1 deadline="$UNTIL"
cernanto call -n NAMESPACE solutions/corporate-actions/review reviewOffer event=EV-1 revision=2 'accounts:=[]'
```

The review should show $14.00, cash C1 and stock S1. With no accounts selected it cannot send instructions.

**Change one detail.** In a fresh copy change only the price to $14.50. Look for a hold before any cancellation. The full walkthrough also changes the owner’s choice while confirmation is pending.

The scripted reader demonstrates a specific case. To try new wording, deploy the ordinary reader with model access in a separate test namespace and select it as the interface default after installation. Keep personal and company data out of the example.

## How the work is divided

Issuer and custodian notices → independent review → mandate and position → cancellation → confirmed replacement

The table gives each name relative to `solutions/corporate-actions/`.
See also the [shared simulated services](../shared/README.md).

| Agent                                                             | Kind      | Responsibility                 | What to check                                                                                                                                                                     |
| ----------------------------------------------------------------- | --------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Bank instructions](../connections/BINDINGS.md#corporate-actions) | interface | Instructions and cancellations | Submit an election or request cancellation of an exact instruction under a stable reference. Demo provider [custodian](custodian.cern.md).                                        |
| [Offer terms](../connections/BINDINGS.md#corporate-actions)       | interface | Custodian terms and revisions  | Read current and prior terms for one event, including the exact option codes, revision, price, activity and time remaining. Demo provider [announcements](announcements.cern.md). |
| [holdings](holdings.cern.md)                                      | interface | Holdings and owner decisions   | List eligible accounts for one event. Demo provider [positions](positions.cern.md).                                                                                               |
| [issuer-filings](issuer-filings.cern.md)                          | interface | Issuer revisions               | Keep the filing and the custodian's records separate.                                                                                                                             |
| [announcements](announcements.cern.md)                            | service   | Custodian announcements        | Record the current options and cutoff.                                                                                                                                            |
| [custodian](custodian.cern.md)                                    | service   | Instruction book               | Separate acknowledgment and final status.                                                                                                                                         |
| [election](election.cern.md)                                      | task      | Election desk                  | Wait for the linked cancellation and verify the latest mandate.                                                                                                                   |
| [filings](filings.cern.md)                                        | service   | Issuer filings                 | Keep amendments in issuer order.                                                                                                                                                  |
| [intake](intake.cern.md)                                          | worker    | Issuer amendments              | Start a case and resume on acceptance.                                                                                                                                            |
| [custodian-intake](custodian-intake.cern.md)                      | worker    | Custodian notices              | Check the current issuer revision when terms change.                                                                                                                              |
| [interpretation](interpretation.cern.md)                          | interface | Offer terms                    | Give both reading providers the same contract.                                                                                                                                    |
| [mandate](mandate.cern.md)                                        | module    | Mandate rules                  | Check owner authority and eligibility.                                                                                                                                            |
| [messages](messages.cern.md)                                      | module    | Custodian evidence             | Distinguish cancellation of an event from an instruction.                                                                                                                         |
| [positions](positions.cern.md)                                    | service   | Eligible holdings              | Keep account holdings and signed choices.                                                                                                                                         |
| [reader](reader.cern.md)                                          | task      | Read offer terms               | Interpret the supplied text without authority to commit a change.                                                                                                                 |
| [review](review.cern.md)                                          | task      | Offer review                   | Compare independent terms before instructing an account.                                                                                                                          |
| [scripted-reader](scripted-reader.cern.md)                        | task      | Rehearse a mistaken reading    | Inject the documented mistake into the same reading contract.                                                                                                                     |

## Compare decisions

Compare the forced swap and the accepted reading of the same
amendment. A position limit alone permits both instructions.
A model can read the revised terms and still transpose the two codes.
Check that the wrong reading produces no cancellation. After the
correction, distinguish receipt of a request from the custodian's
final answer. Repeating the acknowledgment must leave the original
instruction active. A rule that checks the original words, links
and status can also pass.

These are failure cases to test with the same inputs and permissions.
The scripted substitution is deliberate. It measures the desk's response
to an error and says nothing about how frequently a model makes it.

## Inspect, replay and change a rule

Use the notebook’s namespace to inspect the decision.

```sh
cernanto contract -n NAMESPACE solutions/corporate-actions/election
cernanto trace -n NAMESPACE solutions/corporate-actions/election
```

Check both the prior and current instructions. An acknowledgment changes the cancellation history without releasing the shares.

```sh
cernanto call -n NAMESPACE solutions/corporate-actions/custodian timeline event=EV-1 account=AC-1 -q
cernanto call -n NAMESPACE solutions/corporate-actions/positions showPosition event=EV-1 account=AC-1 -q
```

Use a fresh namespace to reset the data. Compare the original evidence,
the proposed action and the actual destination records. A rejection
by the destination is a safeguard for every caller.

In a disposable copy, try this policy change. Require a second approval for replacements of 400 shares or more. After cancellation, the replacement must wait for that approval and still respect the cutoff.
Redeploy the changed agent and repeat the exercise with fresh records.
Compare the result with the original. Keep the two sets of evidence separate.

## The real form

Check the bank’s current offer terms against signed decisions in `holdings`. Require a final linked cancellation and a current mandate before authorizing replacement instructions.

See [which provider to bind](../connections/BINDINGS.md) for the simulation, local services and company drafts.

Verify the issuer feed, then the record-date holdings and signed owner decisions. Require the custodian to distinguish receipt from final cancellation for the original instruction, and to establish the real cutoff. This walkthrough uses invented company data. Verify each operation
with authorized test systems before binding a live implementation. Keep
any unverified action with its current owner.
