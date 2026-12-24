# Certified campaign days

Implements: solutions/campaign-optimization/performance

Uses:

- cernanto/auth
- npm:pg@^8

Read the certified manifest and its matching daily projection
for the exact date range and campaign or keyword. Omit no gaps.
Never derive qualified orders from ad platform conversions.

Use the named postgres-performance database account with its fixed role
in a private PostgreSQL client. Require a trusted CA and verified
hostname for remote TLS. Never accept SQL, credentials, a role
or a connection string as input. The campaign schema is installed
by the operator from campaign-sql. Only the fixed parameterized
routine campaign.performance(operation, arguments) is available.
Arguments are a JSON object keyed by the declared parameter names.
Read the JSON result in its declared type. No generic database
agent or fallback. Reject unvalidated data before returning it.

Ask for host, port, database, user, password and optional ca
with those field names. Only 127.0.0.1 may use a local clear
connection. Compare the account and the campaign with the ones
that were asked for. The currency, the measurement basis and the
time zone are the company's own, as its register answers them.
Preserve incomplete and absent days in the approved range.

## Tests

Use the synthetic read role for LANTERN-EU and G19 in the isolated
campaign-sql fixture, 7 to 10 October 2026. Its register measures
tickets in EUR and Europe/Amsterdam. Require the ninth to have 70
qualified orders for 49000 cents. The tenth is provisional.
A different account is refused.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
