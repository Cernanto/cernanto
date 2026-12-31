# One physician, two clinics. Which claims must stay untouched?

A provider reports an incorrect start date for the East clinic. The same physician also has a contract at the West clinic. With 60 claim lines to check, how can you make sure the correction affects only East?

Cernanto checks the clinic and effective date again before it releases the batch.

**Shift+Enter** runs one cell. Use a fresh **Solutions** workspace with simulated providers. No company login or model needed for the main case. Use only the fictional records provided.

## 1. Choose a claim to protect

Read [the group’s request](data/east-clinic.txt). Open the agreement. **CL-1** is a West visit on April 1. Check its release history before touching the roster.

```
$ cernanto call solutions/provider-network-corrections/participation showAgreement amendmentId=AG-1
$ cernanto call solutions/provider-network-corrections/trial findReleasesByLine claimId=CLM-CL-1 lineId=CL-1
```

An empty list `[]` means the claims system holds no releases. Remember this claim for the last check.

## 2. Submit East and let the reader choose West

The upload creates roster reference **R-1** in a fresh workspace. The next cell makes the reader select West. Run the correction and check the independent claims system.

```
$ cernanto call solutions/provider-network-corrections/rosters submit reference=FILE-EAST --file text=notebooks/data/east-clinic.txt
$ cernanto call solutions/shared/controls stageEvent run=linden system=reader record=roster reference=wrong-clinic action=west
$ cernanto call solutions/provider-network-corrections/desk correctNetwork reference=R-1
$ cernanto call solutions/provider-network-corrections/trial findReleasesByAmendment amendmentId=AG-1
```

> **Review required.** The clinic disagrees with the agreement. No releases should exist for this amendment.

## 3. Price the actual scope

Check [the dates and site](data/east-scope.json) before running the preview. It changes no claims.

```
$ cernanto call solutions/provider-network-corrections/impact assessImpact --from notebooks/data/east-scope.json
```

| Line selection            | Count |
| ------------------------- | ----: |
| All visits                |    60 |
| West clinic               |   −12 |
| East before the agreement |    −8 |
| Eligible for the preview  |    40 |

**Total Impact 48,000 cents** means $480 at $12 per eligible line. The member’s share should stay level.

---

## 4. Change the list while the batch is in flight

Run **Rehearse correction** once. The same desk now receives the East clinic reading. While it works, the simulator plays three events. You can watch them in the trace.

- The agreement changes. Five of the 40 lines are removed.
- Staff handle two lines manually.
- The claims system accepts just 20 lines in the first automatic batch.

How many lines should reach the second batch?

```
$ cernanto call solutions/provider-network-corrections/rehearsal rehearseCorrection reference=R-1
```

Even if the desk reports success, check each receipt from the claims system for duplicate payments.

```
$ cernanto call solutions/provider-network-corrections/rehearsal checkReceipts
```

| From 40 eligible lines | Lines |
| ---------------------- | ----: |
| Excluded               |     5 |
| Corrected by staff     |     2 |
| First automatic batch  |    20 |
| Second automatic batch |    13 |

**33 automatic, 2 manual, no repeats.** Check that **Repeated Lines** is empty. **West Released false** confirms the desk left the West visit you marked at the start untouched.

**[Next · Compare two campaign budgets](campaign-optimization.md)**

---

## Optional · Check the West visit yourself

Look up the original line directly. The empty list `[]` means the claims system still has no release for this visit.

```
$ cernanto call solutions/provider-network-corrections/trial findReleasesByLine claimId=CLM-CL-1 lineId=CL-1
```

---

## Inside the decision

The approved site and period control the scope. The desk checks current versions again before release. Follow [the desk on the map](#/map?agent=solutions/provider-network-corrections/desk) or [open the trace](#/agents/solutions/provider-network-corrections/desk?tab=trace) to check its evidence.

```
$ cernanto source solutions/provider-network-corrections/eligibility
```

Look for `line.clinicId === approved.clinicId` [in the compiled code](#/agents/solutions/provider-network-corrections/eligibility?tab=code&file=code/index.ts&line=128). The last cell displays the tests.

```
$ cernanto compiled solutions/provider-network-corrections/eligibility
$ cernanto tests solutions/provider-network-corrections/eligibility
```

---

## Try this with your system

Compare one fictional batch with a test claims service. The plan adjustment adapter is a draft. Keep releases simulated.

Inspect the [contract](#/agents/solutions/provider-network-corrections/trial?tab=contract) and [current provider](#/agents/solutions/provider-network-corrections/trial?tab=settings). [Check provider status](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/connections/BINDINGS.md#provider-network-corrections) before [trying a separate pilot](index.md#try-a-pilot).

---

## Try your own document

Try a synthetic amendment that mentions two sites. Check whether the proposed clinic is the one being changed. For a pilot, compare a test roster against the signed agreement and keep releases simulated.

**Optional model call.** The next cell sends the roster and [amendment](data/east-amendment.txt) to your [connected assistant](#/settings/assistant). It leaves the simulation’s reader and records unchanged. Use synthetic data only.

<!-- lab manual: asks your model to read this fictional input -->

```
$ cernanto call solutions/provider-network-corrections/reader interpretRosterAmendment --file roster=notebooks/data/east-clinic.txt --file amendment=notebooks/data/east-amendment.txt
```

Check the site and effective date. Mentioning West should never select it for correction.

---

**[See what changed under the same campaign budget](campaign-optimization.md)** · [All solutions](index.md)
