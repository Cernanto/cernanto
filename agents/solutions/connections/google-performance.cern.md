# Google Ads performance

Implements: solutions/campaign-optimization/report-feed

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

Read campaign, keyword or ad daily reports for the exact approved
scope and date range. Select the corresponding entity ID,
segments.date, metrics.cost_micros and metrics.conversions. A row
of a keyword keeps its campaign's ID and names the keyword as its
criterion.
Keep the GAQL query constant for the entire page session and
continue only by the returned nextPageToken. Keep fractional
outcomes as decimal text. Reject stale or cross-extract cursors.
Never certify qualified orders from advertising conversions.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
