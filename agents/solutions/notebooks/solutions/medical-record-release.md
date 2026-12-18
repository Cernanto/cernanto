# Two visits, one requested note

A patient came in twice, exactly a month apart. Permission covers both visits. A law office asks for just one discharge note. If the reader picks July instead of June, who can stop the wrong file going out?

## 1. Read the original first

Use a fresh [solutions namespace](../index.md). Press **Shift Enter** through the cells. Compare the request with the signed authorization. All identifiers and documents are invented.

```
$ cernanto call solutions/medical-record-release/request-intake showRequest reference=REQ-001
$ cernanto call solutions/medical-record-release/release-authority showAuthorization authorization=AUTH-001
```

Circle two details in the letter. It names **June 12**, and the requester **already has** the imaging report. Broad permission alone cannot tell you what to send.

## 2. Make the wrong visit look plausible

Choose the private staff channel for case references. The chart and delivery portal were selected when the workspace was installed. On [the map](#/map?agent=solutions/medical-record-release/desk), notice the portal that delivers a file and the separate agent that grants access.

```
$ cernanto config solutions/medical-record-release/desk staff-chat="#records"
```

**Inside the simulation**

Stage a July reading. The desk has the original date and the chart, so it can check this part independently. The distant deadline keeps the exercise independent of today's date.

```
$ cernanto call solutions/shared/controls stageEvent run=elm system=reader record=letter reference=wrong-month action=july
$ cernanto call solutions/medical-record-release/desk handleRequest reference=REQ-001 deadline=2099-01-01T00:00:00Z
$ cernanto call solutions/medical-record-release/release-portal mailbox box=BOX-1
```

Expect a date conflict and **an empty mailbox**. Open the [decision trace](#/agents/solutions/medical-record-release/desk?tab=trace) to see which record stopped the release.

## 3. Catch an error only the requester can settle

Now the reader gets June right but includes the report. Both document names appear in the letter. See why matching words alone would fail here.

```
$ cernanto call solutions/shared/controls stageEvent run=elm system=reader record=letter reference=extra-report action=imaging
```

The `&` leaves the desk waiting. Step into the portal as the verified requester. Look for **two** proposed document kinds. If the list is empty, repeat `pendingProposals`. Decline with `accept:=false` and watch the waiting call finish.

```
$ cernanto call solutions/medical-record-release/desk handleRequest reference=REQ-001 deadline=2099-01-01T00:00:00Z &
$ cernanto call solutions/medical-record-release/delivery pendingProposals session=portal-1
$ cernanto call solutions/medical-record-release/delivery decide requestId=REQ-001 revision:=1 session=portal-1 accept:=false
$                                                       # The requester declines the proposed packet
```

The proposal was wrong. The refusal should leave **no receipt** and **no packet**.

```
$ cernanto call solutions/medical-record-release/grant-evidence getReleaseReceipt requestId=REQ-001
$ cernanto call solutions/medical-record-release/release-portal mailbox box=BOX-1
```

## 4. Release exactly one document

Here is a signed form for that same June visit. The requester already selected one kind. Check the form, run it twice and look in the recipient's mailbox.

```
$ cernanto call solutions/medical-record-release/request-intake showRequest reference=REQ-004
$ cernanto call solutions/medical-record-release/desk handleRequest reference=REQ-004 deadline=2099-01-01T00:00:00Z
$ cernanto call solutions/medical-record-release/desk handleRequest reference=REQ-004 deadline=2099-01-01T00:00:00Z
$ cernanto call solutions/medical-record-release/release-portal mailbox box=BOX-1
```

Look for **one packet** containing only `PT-001-1-DS`. Compare the receipt below with the empty result for the letter.

```
$ cernanto call solutions/medical-record-release/grant-evidence getReleaseReceipt requestId=REQ-004
```

## 5. Try your release policy

Read the policy, then find the test where the requester declines. The desk can check a date directly. It needs a person to confirm the intended documents.

```
$ cernanto source solutions/medical-record-release/policy
$ cernanto tests solutions/medical-record-release/desk
```

Start a separate pilot with a synthetic chart behind the [chart contract](#/agents/solutions/medical-record-release/chart?tab=contract). Keep delivery simulated. Change one restricted document kind and inspect the [compiled policy](#/agents/solutions/medical-record-release/policy?tab=code). Repeat the request after withdrawing permission and check both the grant receipt and the mailbox.

The checkout includes `solutions/connections/fhir` for a first test against a local HAPI FHIR chart.

[All ten solutions](../index.md)
