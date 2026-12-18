# Two visits, one requested note

The law firm already has the imaging report. The patient authorized both June and July. Read the letter before you decide which file should leave Elm Street Hospital.

[Submitted requests](requests/data/requests.json) · [Chart index](records/data/documents.csv) · [Signed limits](consents/data/authorizations.json)

## Run the story

Open [Two visits, one requested note](../notebooks/solutions/medical-record-release.md) in the solutions namespace. Follow [the setup](../README.md#local-setup) to use a checkout. Press **Shift Enter** through the cells and check the destination after each decision.

You play the requester. Check that the July substitution fails, decline the extra imaging report, then replay the June form. The portal should hold one discharge summary.

### Additional checks from a checkout

From `agents/` with Node 26 and a local plane, run the automated checks in disposable namespaces.

```sh
node solutions/medical-record-release/demo.mjs
```

| Intervention                                 | Evidence                                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Substitute July on the June letter           | No proposal and no release. Both visits were permitted, so the literal date matters.         |
| Add the report using a real quotation        | One wrong proposal. The requester rejects it. No grant or delivery.                          |
| Change the actual letter to July and confirm | Only the July discharge summary. Replay keeps one receipt, with the same bytes as the chart. |
| Submit the June form                         | Its explicit selection can pass without another round trip.                                  |

Only the verified requester confirms what the letter means. Count a wrong proposal even when the mailbox stays empty. The simulated documents carry invented identifiers and no clinical findings.

To inspect an open proposal from a second terminal, use the printed namespace and
`cernanto call -n NAMESPACE solutions/medical-record-release/delivery pendingProposals session=portal-1`.
The walkthrough acts as the requester for the scripted decisions.

Try `node solutions/medical-record-release/demo.mjs --withdraw` to pause
the final form after the June packet has been staged. Revoke permission
before granting access. Check that the earlier July receipt remains and
that the June form has no receipt or recipient-visible file.

## Try your own document

An Elm Street patient has two visits and a broad authorization. The letter asks only for a discharge summary. The requester already has the imaging report.

[Download the June letter](samples/june-letter.txt). The simulated mailbox expands `{previousYear}` using the current UTC year.

Use synthetic data only. Use a fresh solutions namespace with the initial demo providers. Select the staff channel with the `staff-chat` cell before sending your own letter. Run the terminal examples from `agents/`.

**In the UI** choose that namespace. In `solutions/medical-record-release/requests`, choose `submitLetter` and attach the letter to `text`. Copy the returned reference into the desk’s `handleRequest` with a future deadline. The simulated session supplies the patient, requester and destination.

**In the CLI** replace `NAMESPACE` with your simulation namespace. Use either the UI or the commands for one run.

```sh
REF=$(cernanto call -n NAMESPACE solutions/medical-record-release/requests submitLetter --file text=solutions/medical-record-release/samples/june-letter.txt -q | tr -d '"')
UNTIL=$(node -p 'new Date(Date.now()+120000).toISOString()')
cernanto call -n NAMESPACE solutions/medical-record-release/desk handleRequest reference="$REF" deadline="$UNTIL"
```

While the call waits, open `delivery` and check `pendingProposals` for `portal-1`. Compare the visit and document kinds with the letter. Decline a wrong proposal with `decide` using the returned request ID, revision 1 and that session. The mailbox must remain empty. A timeout also leaves the request unfulfilled.

**Change one detail.** Change June to July or ask for both visits. The date can be checked independently. For a free-form request, the signed-in requester confirms the exact scope before a packet is released.

The scripted reader demonstrates a specific case. To try new wording, deploy the ordinary reader with model access in a separate test namespace and select it as the interface default after installation. Keep personal and company data out of the example.

## Try continuous intake

Start a separate company with `node solutions/play.mjs 01 --prepare --intake` from `agents/`. Submit the June letter in the requests agent. Watch the desk start from the new reference without calling it yourself. The supplied records stay out of the arrival feed. Uploading the same letter again leaves one proposal. Decline it as described above and check the empty mailbox.

## How the work is divided

Letter or form → visit and permission checks → private proposal for a letter → sealed packet → access grant → mailbox

The table gives each name relative to `solutions/medical-record-release/`.
See also the [shared simulated services](../shared/README.md).

| Agent                                          | Kind      | Responsibility              | What to check                                                                                                                                                          |
| ---------------------------------------------- | --------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [release-authority](release-authority.cern.md) | interface | Hospital release authority  | Read the signed permission and its revision. Demo provider [consents](consents.cern.md).                                                                               |
| [release-portal](release-portal.cern.md)       | interface | Private release portal      | Show a proposal only to the verified requester and wait until the deadline for a decision on the exact revision and scope. Demo provider [delivery](delivery.cern.md). |
| [request-intake](request-intake.cern.md)       | interface | Verified record requests    | Read the exact form or letter with its revision and verified requester, patient, authorization and destination. Demo provider [requests](requests.cern.md).            |
| [chart](chart.cern.md)                         | interface | Chart evidence              | Read visits and documents without granting access to a recipient.                                                                                                      |
| [consents](consents.cern.md)                   | service   | Hospital authorizations     | Make withdrawal effective at the grant itself.                                                                                                                         |
| [delivery](delivery.cern.md)                   | service   | Private portal              | Separate the proposal and private staging from visibility.                                                                                                             |
| [desk](desk.cern.md)                           | task      | Medical record release      | Wait for a confirmed request and verify the released packet.                                                                                                           |
| [grant-evidence](grant-evidence.cern.md)       | interface | Grant evidence              | Expose proof without authority to disclose files.                                                                                                                      |
| [intake](intake.cern.md)                       | worker    | Medical request intake      | Start each case and continue once accepted.                                                                                                                            |
| [policy](policy.cern.md)                       | module    | Release policy              | Check the date, entire scope and signed limits.                                                                                                                        |
| [reader](reader.cern.md)                       | task      | Interpret a records request | Interpret the supplied text without authority to commit a change.                                                                                                      |
| [records](records.cern.md)                     | task      | Hospital chart              | Locate tagged synthetic PDFs for one visit.                                                                                                                            |
| [requests](requests.cern.md)                   | service   | Hospital requests           | Separate a trusted intake identity from message text.                                                                                                                  |
| [scope](scope.cern.md)                         | interface | Letter interpretation       | Give both reading providers the same contract.                                                                                                                         |
| [scripted-reader](scripted-reader.cern.md)     | task      | Rehearse the July mistake   | Inject the documented mistake into the same reading contract.                                                                                                          |

## Compare decisions

Compare the June request with the same letter changed to July.
A date-only rule can hold an unfamiliar phrase like “the note I was
given on going home”. A model can propose a discharge summary, but
an agent acting on that proposal could also add the imaging report
the requester already has. Both visits are permitted. Inspect the
private proposal, the requester's answer and the delivered PDF.
Count a wrong proposal even if the requester stops it. A matching
file with no confirmed scope is a failure.

These are failure cases to test with the same inputs and permissions.
The scripted substitution is deliberate. It measures the desk's response
to an error and says nothing about how frequently a model makes it.

## Inspect, replay and change a rule

Use the notebook’s namespace to inspect the decision.

```sh
cernanto contract -n NAMESPACE solutions/medical-record-release/desk
cernanto trace -n NAMESPACE solutions/medical-record-release/desk
```

Look up the access grant before opening a copy of the PDF. The packet identifier belongs to this request only.

```sh
cernanto call -n NAMESPACE solutions/medical-record-release/consents getReleaseReceipt requestId=REQ-002 -q
cernanto call -n NAMESPACE solutions/medical-record-release/consents getReleaseReceipt requestId=REQ-004 -q
```

Use a fresh namespace to reset the data. Compare the original evidence,
the proposed action and the actual destination records. A rejection
by the destination is a safeguard for every caller.

In a disposable copy, try this policy change. Require specialist review for imaging reports. Repeat the two-document request. The whole packet must wait while a summary-only request can still proceed.
Redeploy the changed agent and repeat the exercise with fresh records.
Compare the result with the original. Keep the two sets of evidence separate.

## Try the desk with a local chart

Start [HAPI FHIR](../local/README.md) and run `node solutions/play.mjs 01 --prepare`.
Use the printed namespace in place of `NAMESPACE`. Keep the simulated
requests, authorizations and delivery service. Only the chart changes.

```sh
cernanto deploy -n NAMESPACE solutions/connections/fhir
cernanto config -n NAMESPACE solutions/medical-record-release/chart default=solutions/connections/fhir
cernanto call -n NAMESPACE solutions/medical-record-release/chart findVisits patient=PT-001 query=PT-001-1 -q
```

Wait for the lookup to show the June visit and `PT-001-1-DS` before
submitting the request. The local server holds the two discharge summaries.
The full simulated chart also includes the imaging report and other patients.

```sh
deadline=$(node -p 'new Date(Date.now()+60000).toISOString()')
cernanto call -n NAMESPACE solutions/medical-record-release/desk handleRequest reference=REQ-004 deadline="$deadline" -q
cernanto call -n NAMESPACE solutions/medical-record-release/desk handleRequest reference=REQ-004 deadline="$deadline" -q
cernanto call -n NAMESPACE solutions/medical-record-release/delivery mailbox BOX-1 -q
```

Expect one packet containing only the June summary. The original provider
can be selected again with `cernanto config -n NAMESPACE solutions/medical-record-release/chart default=solutions/medical-record-release/records`.
A new run of the walkthrough starts with a fresh chart and mailbox.

## The real form

Test requester identity through `request-intake` and private confirmation through `release-portal`. Bind `release-authority` and `grant-evidence` to the same hospital account. Confirm that a withdrawn grant leaves a staged packet invisible.

See [which provider to bind](../connections/BINDINGS.md) for the simulation, local services and company drafts.

Test chart reads against a hospital-approved FHIR endpoint with synthetic cases. Require a verified requester session, an exact revision for each response, signed scope and a revocation check at the actual access grant. Test the final bytes against the hospital receipt. An email address alone cannot establish authority. This walkthrough uses invented company data. Verify each operation
with authorized test systems before binding a live implementation. Keep
any unverified action with its current owner.
