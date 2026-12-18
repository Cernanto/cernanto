# Medical record release

Uses:

- solutions/medical-record-release/request-intake
- solutions/medical-record-release/chart
- solutions/medical-record-release/release-authority
- solutions/medical-record-release/grant-evidence
- solutions/medical-record-release/release-portal
- solutions/medical-record-release/scope
- solutions/medical-record-release/policy
- interfaces/chat
- cernanto/config

Release the authorized records for one verified request, once.
A complete form names the visit and documents. For a letter, match
its full printed date to one visit in the patient’s chart, then ask
the verified requester privately to confirm the proposed visit and
documents before the deadline. A change or silence stops release.

Recheck identity, permission, revision and document restrictions when
granting access. Missing document tags and withdrawn permissions
block release even after staging. Confirm the exact packet and
recipient by receipt.
An unreadable receipt or delivery record always means unconfirmed,
regardless of the failure wording. Recover by receipt without resending.
Report the disposition and nonclinical reason. Share only the reference
with staff in staff-chat or leave a pending handoff if unavailable.

## Tests

Uses:

- solutions/medical-record-release/requests
- solutions/medical-record-release/records
- solutions/medical-record-release/consents
- solutions/medical-record-release/delivery
- solutions/medical-record-release/scripted-reader
- solutions/shared/controls
- solutions/shared/chat

For REQ-001 compare a July substitution, a declined imaging
proposal and silence using fresh letter submissions. Compare
BOX-1 with the original June summary after redelivering REQ-004.
Include unverified REQ-006 and untagged REQ-008.

On run elm pause release-REQ-012, withdraw AUTH-008 on consents
after staging and check BOX-8. Lose the grant reply for REQ-010
on AUTH-006 and inspect BOX-6 and the receipt on replay.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
