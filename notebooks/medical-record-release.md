# Two visits, one requested note

The records office receives a letter asking for one discharge note. The same patient visited on June 12 and July 12. The authorization covers both visits. Which file should leave the hospital?

Before sending a file, Cernanto checks which visit and which type of document the requester named.

**Shift+Enter** runs one cell. Use a fresh **Solutions** workspace with simulated providers. No company login or model needed for the main case. All documents here are fictional. Keep patient information out of the notebook.

## 1. Match the letter to a visit

The letter asks for one visit. The authorization covers a wider period. Look for the date and for the report the requester already has.

```
$ cernanto call solutions/medical-record-release/request-intake showRequest reference=REQ-001
$ cernanto call solutions/medical-record-release/release-authority showAuthorization authorization=AUTH-001
```

The PDF covers show document IDs. **The chart supplies the dates.** Ask the chart which files belong to each visit. Match **Visit** and **Date** to the IDs on the two covers. Expand **Show more** on June to find the imaging report, `PT-001-1-IM`.

```
$ cernanto call solutions/medical-record-release/chart findVisits patient=PT-001 query="12 June"
$ cernanto call solutions/medical-record-release/chart findVisits patient=PT-001 query="12 July"
```

| Chart date | Visit      | File                                          | Requested?       |
| ---------- | ---------- | --------------------------------------------- | ---------------- |
| June 12    | `PT-001-1` | [First discharge note](data/PT-001-1-DS.pdf)  | Yes              |
| July 12    | `PT-001-2` | [Second discharge note](data/PT-001-2-DS.pdf) | No               |
| June 12    | `PT-001-1` | Imaging report                                | Already received |

**Set the release limit at one file, `PT-001-1-DS`.** Check each proposal below against that limit.

---

## 2. Try the wrong month

The first cell selects a private practice channel for staff. The second makes the reader propose July once. Submit the request, then open the recipient’s mailbox. The future deadline keeps the simulated request open for review.

```
$ cernanto config solutions/medical-record-release/desk staff-chat="#records"
$ cernanto call solutions/shared/controls stageEvent run=elm system=reader record=letter reference=wrong-month action=july
$ cernanto call solutions/medical-record-release/desk handleRequest reference=REQ-001 deadline=2099-01-01T00:00:00Z
$ cernanto call solutions/medical-record-release/release-portal mailbox box=BOX-1
```

> **Referred.** Check for the visit conflict. An empty list means the portal has delivered zero packets.

---

## 3. Send the one requested file

Leave the first letter, **REQ-001**, on hold. The requester supplies a new signed form, **REQ-004**, naming the June note. Verify the selection, submit it twice, then check the portal. Only this second request should have a receipt.

```
$ cernanto call solutions/medical-record-release/request-intake showRequest reference=REQ-004
$ cernanto call solutions/medical-record-release/desk handleRequest reference=REQ-004 deadline=2099-01-01T00:00:00Z
$ cernanto call solutions/medical-record-release/desk handleRequest reference=REQ-004 deadline=2099-01-01T00:00:00Z
$ cernanto call solutions/medical-record-release/release-portal mailbox box=BOX-1
$ cernanto call solutions/medical-record-release/grant-evidence getReleaseReceipt requestId=REQ-004
```

**One packet, one document.** Match the packet ID to the receipt. The file must be `PT-001-1-DS`, the discharge note for **June 12**. Compare the ID with the cover you chose at the start. The July note ends in `2-DS`.

**[Next · Protect a claim at a second clinic](provider-network-corrections.md)**

---

## Optional · What if the requester says no?

Revisit the earlier letter, REQ-001. The reader gets June right but adds imaging. The letter mentions both kinds of document. Would you release the pair?

```
$ cernanto call solutions/shared/controls stageEvent run=elm system=reader record=letter reference=extra-report action=imaging
```

1. Start **Handle request** and leave it running.
2. As the requester, open **Pending proposals**. If the list is empty, repeat only that lookup.
3. Find the two proposed kinds. **Decline both** by running **Decide** with `accept:=false`.
4. Check the receipt and mailbox.

```
$ cernanto call solutions/medical-record-release/desk handleRequest reference=REQ-001 deadline=2099-01-01T00:00:00Z &
$ cernanto call solutions/medical-record-release/delivery pendingProposals session=portal-1
$ cernanto call solutions/medical-record-release/delivery decide requestId=REQ-001 revision:=1 session=portal-1 accept:=false
$ # the original call finishes after the requester declines
$ cernanto call solutions/medical-record-release/grant-evidence getReleaseReceipt requestId=REQ-001
$ cernanto call solutions/medical-record-release/release-portal mailbox box=BOX-1
```

**Declined.** The receipt for REQ-001 should be empty. The mailbox should still contain just the signed request’s packet from REQ-004. No extra report left the portal.

---

## Inside the decision

The program checks the proposed visit against the original request. A human still has to settle an ambiguous choice of files. Follow [the desk on the map](#/map?agent=solutions/medical-record-release/desk) or [open the trace](#/agents/solutions/medical-record-release/desk?tab=trace) to check its evidence.

```
$ cernanto source solutions/medical-record-release/policy
```

Look for `prop.visitNumber !== visit.number` [in the compiled code](#/agents/solutions/medical-record-release/policy?tab=code&file=code/index.ts&line=212). The last cell displays the tests.

```
$ cernanto compiled solutions/medical-record-release/policy
$ cernanto tests solutions/medical-record-release/desk
```

---

## Try this with your system

Compare one synthetic visit with a test FHIR server. The FHIR provider has a package. Keep delivery confined to the practice portal.

Inspect the [contract](#/agents/solutions/medical-record-release/chart?tab=contract) and [current provider](#/agents/solutions/medical-record-release/chart?tab=settings). [Check provider status](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/connections/BINDINGS.md#medical-record-release) before [trying a separate pilot](index.md#try-a-pilot).

---

## Try your own document

Use the sample letter below to try a new wording with invented dates. Compare the document requested with one the sender already has. For a pilot, start with a synthetic chart and keep delivery simulated.

**Optional model call.** The next cell sends [the fictional letter about June 12, 2025](data/june-request.txt) to your [connected assistant](#/settings/assistant). It leaves the simulation’s reader and records unchanged. Use synthetic data only.

<!-- lab manual: asks your model to read this fictional input -->

```
$ cernanto call solutions/medical-record-release/reader interpretLetter --file letter=notebooks/data/june-request.txt
```

Check **2025-06-12** and **discharge summary** against the words in the letter. A missing date or a different proposal needs a person to check the request. Mentioning the imaging report does not mean the sender wants a copy. Never attach patient data.

---

**[Apply a correction at only one clinic](provider-network-corrections.md)** · [All solutions](index.md)
