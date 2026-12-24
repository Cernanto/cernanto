# Campaign reporting store

Implements: solutions/campaign-optimization/report-store

Uses:

- cernanto/auth
- npm:pg@^8

Stage extracts of campaign costs in the private reporting schema
and publish each as a certified report. The schema joins the costs
with the company's order ledger and refuses a stale, partial or
conflicting extract in words. Pass its refusal on as it is.

Use the named postgres-report-store database account with its fixed role
in a private PostgreSQL client. Require a trusted CA and verified
hostname for remote TLS. Never accept SQL, credentials, a role
or a connection string as input. The campaign schema is installed
by the operator from campaign-sql. Only the fixed parameterized
routine campaign.report_store(operation, arguments) is available.
Arguments are a JSON object keyed by the declared parameter names.
Read the JSON result in its declared type. No generic database
agent or fallback. Reject unvalidated data before returning it.

Ask for host, port, database, user, password and optional ca
with those field names. Only 127.0.0.1 may use a local clear
connection.

## Tests

Use the synthetic import role for LANTERN-EU in the isolated
campaign-sql fixture, whose reports have the provider
campaign-reports, the definition tickets, EUR and Europe/Amsterdam.
Read the current manifest and import one page for G19 on 9 October
2026 at 490000000 micros, under the next report revision and the
same order revision. Its manifest is then the current one, closed
through 9 October, and the earlier one can still be read by its ID.
A new extract with the same page and the same two revisions returns
that manifest, and one with another cost is refused. A page of
another account is refused, and so is the publication of an extract
whose only page names a next one.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
