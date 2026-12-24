# Google Ads campaign status

Implements: solutions/campaign-optimization/campaign-state

Uses:

- cernanto/auth
- npm:axios@^1

Use Google Ads v25 REST on googleads.googleapis.com only, with
the configured operating customer, OAuth access token, developer
token and, only for a managing login, login-customer-id. Reject
any mismatched account or resource. Never disclose credentials.
Read from customers/{customerId}/googleAds:search with a fixed
GAQL projection and validated numeric identifiers. Keep customer
currency and zone, the original observation time and native
resource name. Unsupported or missing evidence is a refusal.

Read customer status, manager flag and test-account identity.
Require the authorized environment, enabled non-manager customer
and one Search campaign. Read its advertising channel and subtype,
experiment type, base campaign, status and campaign budget.
Answer the provider google and the channel type as its kind.
Preserve configured and effective status separately. Require BASE,
matching base identity, a supported subtype and independently
confirmed absence of competing experimentation before eligibility.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
