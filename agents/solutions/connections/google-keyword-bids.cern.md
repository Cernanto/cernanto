# Google Ads keyword evidence

Implements: solutions/campaign-optimization/bid-state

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

Read one ad_group_criterion by its exact customer and group~criterion
resource. Check enabled positive Search keyword, enabled parents,
Manual CPC, no portfolio strategy or experiment and active account.
Read cpc_bid_micros and effective_cpc_bid_source independently of
the group default. Only AD_GROUP_CRITERION can supply an explicit
bid. Preserve inheritance, currency and the full target identity.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
