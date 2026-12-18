# Site gate records

Implements: solutions/contractor-acceptance/site-access

Uses: cernanto/auth, npm:axios@^1

Read posted entry and exit corrections from the site operator.
Verify site, crew and shift together. Preserve the operator’s time
basis and treat incomplete access records as unavailable.

Use the site-attendance account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Compare two crews on the same shift and an exit correction. A
missing head count cannot establish payable time.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
