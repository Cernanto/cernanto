# Provider agreements

Type: service

Implements: solutions/provider-network-corrections/participation

Uses:

- file:fixtures/agreements.csv
- solutions/provider-network-corrections/trial
- solutions/provider-network-corrections/claim-adjustments
- solutions/provider-network-corrections/release-permission

Keep approved amendments separate from working participation.
Apply an approved correction once within provider, site, dates,
authority and version limits. Require a confirmed suspension of
claim release before any change. Every failed suspension, including
a missing permission, blocks the change. Activate permission only
for that corrected revision. Uncertainty keeps release suspended.

Show the completed receipt by amendment and approved version, with
the working revision, active permission and any automatic run.
A replay returns that same receipt without changing permission.
A conflicting repeat or uncontained impact requires review.

## Tests

Uses:

- solutions/provider-network-corrections/plan-claims
- solutions/shared/controls

For AG-1, approved version 2, correct East from June to April
on working version 1. Compare the working record, permission
evidence and releases after repeating with the newer working
version. Include the wrong clinic.

The approved provider is 9901000015, site East, 1 April through
31 December 2025. The authority is 2500000 cents.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
