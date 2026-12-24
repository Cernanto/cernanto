# Google Ads daily budgets

Implements: solutions/campaign-optimization/budget-state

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

Read campaign_budget by ID with amount_micros, period, type,
status, explicitly_shared and reference_count. Preserve exact
micros. Only an active dedicated standard daily EUR budget bound
to one campaign is eligible. Never imply a billing ceiling.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
