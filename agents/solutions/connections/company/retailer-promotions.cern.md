# Retail promotion agreements

Implements: solutions/customer-deductions/promotion-terms

Uses: cernanto/auth, npm:axios@^1

Read all approved agreements from the supplier's JSON-RPC 2.0
service. Preserve delivery weeks, item, rate, cap and revision.
Never choose a season from the memo alone.

Use the retailer-promotions account's endpoint and secret bearer
token. Require HTTPS except on 127.0.0.1 for a local test. Refuse
redirects. Use the interface operation name and named parameters.
Require a matching response ID and validate every agreement for
the exact retailer and item. An error is never an empty list.

## Tests

The test account carries two agreements on W-1 and P010 at 200
cents per case, Spring and Summer, and none on MISSING. Compare
the two periods and verify a missing item.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
