# Market export evidence

Implements: solutions/campaign-optimization/market-context

Uses:

- cernanto/auth
- npm:pg@^8

Read only the licensed aggregate projection supplied by the
company. Restrict by allowed scope, market, category and date.
Return unavailable when coverage or rights are missing.
Never project revenue onto a competitor.

Use the named postgres-market-context database account with its fixed role
in a private PostgreSQL client. Require a trusted CA and verified
hostname for remote TLS. Never accept SQL, credentials, a role
or a connection string as input. The campaign schema is installed
by the operator from campaign-sql. Only the fixed parameterized
routine campaign.market_context(operation, arguments) is available.
Arguments are a JSON object keyed by the declared parameter names.
Read the JSON result in its declared type. No generic database
agent or fallback. Reject unvalidated data before returning it.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
