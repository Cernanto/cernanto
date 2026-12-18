# Pick a claim that must stay untouched

One physician works at East and West. A roster correction could affect 60 claim lines. Pick a West visit now, then change the evidence while the correction runs. Can you prove the desk left that visit alone?

## 1. Pin the exception

Use a fresh [solutions namespace](../index.md). Press **Shift Enter**. Read the [roster message](data/east-clinic.txt) and the approved agreement. Look up the release history for **CL-1**, a West visit on April 1.

```
$ cernanto call solutions/provider-network-corrections/participation showAgreement amendmentId=AG-1
$ cernanto call solutions/provider-network-corrections/trial findReleasesByLine claimId=CLM-CL-1 lineId=CL-1
```

Both clinics appear in the message. **AG-1 covers East only** from April 1. West's empty history is our starting point.

## 2. Send the wrong clinic

The [map](#/map?agent=solutions/provider-network-corrections/desk) shows who checks the registration, estimates the impact and releases claims.

**Inside the simulation**

Upload the message again under a new name. The portal recognizes the original text and returns its existing reference **R-1**. Keep that reference. Make the reader choose West once and see whether the approved agreement stops it.

```
$ cernanto call solutions/provider-network-corrections/rosters submit reference=FILE-EAST --file text=notebooks/solutions/data/east-clinic.txt
$ cernanto call solutions/shared/controls stageEvent run=linden system=reader record=roster reference=wrong-clinic action=west
$ cernanto call solutions/provider-network-corrections/desk correctNetwork reference=R-1
$ cernanto call solutions/provider-network-corrections/trial findReleasesByAmendment amendmentId=AG-1
```

Expect **review-required** and no releases. Find the site conflict in [the desk trace](#/agents/solutions/provider-network-corrections/desk?tab=trace).

## 3. Price the correct scope before acting

Of 60 lines, 12 are West and 8 East visits predate the agreement. This preview prices the remaining **40** without releasing any of them.

```
$ cernanto call solutions/provider-network-corrections/impact assessImpact scope:='{"providerId":"9901000015","clinicId":"East","periodStart":"2025-04-01","periodEnd":"2025-12-31"}' authorityLimit:=2500000
```

Look for `totalImpact` of **48000 cents**. Each eligible line adds $12 for the provider. The member's share stays level.

## 4. Change the list just before release

Arm a pause and send the same file for correction. The `&` keeps the call open. Step through the next cells within **five minutes**. Wait for `waitForPause` to answer **true** before changing the list. That means the claims service has the batch in hand.

Exclude lines 21–25. Mark 26 and 27 as already handled by staff. Let the claims system accept only 20 lines in its first batch. Then release the pause.

```
$ cernanto call solutions/shared/controls armPause run=linden name=release-AG-1
$ cernanto call solutions/provider-network-corrections/desk correctNetwork reference=R-1 &
$ cernanto call solutions/shared/controls waitForPause run=linden name=release-AG-1 deadline=2099-01-01T00:00:00Z
$ cernanto call solutions/shared/controls stageEvent run=linden system=claims record=AG-1 reference=amendment-2 action=exclude detail:='{"lines":["CL-21","CL-22","CL-23","CL-24","CL-25"]}'
$ cernanto call solutions/shared/controls stageEvent run=linden system=claims record=AG-1 reference=manual-26 action=manual-correction detail:='{"lineId":"CL-26"}'
$ cernanto call solutions/shared/controls stageEvent run=linden system=claims record=AG-1 reference=manual-27 action=manual-correction detail:='{"lineId":"CL-27"}'
$ cernanto call solutions/shared/controls stageEvent run=linden system=claims record=AG-1 reference=limit-20 action=partial detail:='{"count":20}'
$ cernanto call solutions/shared/controls releasePause run=linden name=release-AG-1
$                                                       # The correction finishes against the updated list
```

## 5. Count receipts in the claims system

The desk had to check individual receipts after the partial batch. Sending all 40 again would touch excluded lines and repeat work.

```
$ cernanto call solutions/provider-network-corrections/trial findReleasesByAmendment amendmentId=AG-1
$ cernanto call solutions/provider-network-corrections/trial findReleasesByLine claimId=CLM-CL-1 lineId=CL-1
```

Set aside the two one-line manual corrections for CL-26 and CL-27. Look for two further batches of **20 plus 13**, covering CL-28 through CL-60 once each. CL-1 should still have an empty history. Follow the recheck in the [claims trace](#/agents/solutions/provider-network-corrections/claims?tab=trace).

### Look at the claims archive

Read two historical claims through the same interface as the openIMIS provider. A historical claim shows what was recorded. The plan's private agreement and trial pricing determined what could change.

```
$ cernanto call solutions/provider-network-corrections/claim-history listClaims count:=2
```

## Try one of your amendments

Read the eligibility rule and find this interrupted batch in the desk tests.

```
$ cernanto source solutions/provider-network-corrections/eligibility
$ cernanto compiled solutions/provider-network-corrections/eligibility
$ cernanto tests solutions/provider-network-corrections/claims
```

Start in a separate pilot with de-identified trial pricing through the [trial contract](#/agents/solutions/provider-network-corrections/trial?tab=contract). Keep releases simulated. Change one line to increase the member's cost by a cent. Check its exclusion in the preview and inspect the [compiled rule](#/agents/solutions/provider-network-corrections/eligibility?tab=code).

The `solutions/connections/nppes` draft can check [provider registration](#/agents/solutions/provider-network-corrections/registration?tab=contract) separately. The approved clinic agreement still controls the correction.

[All ten solutions](../index.md)
