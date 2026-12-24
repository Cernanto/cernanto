# Policy study records

Implements: solutions/campaign-optimization/experiments

Uses:

- cernanto/auth
- npm:pg@^8

Preserve approved redacted findings and immutable evaluation
artifacts separately from the current program. Keep the original
approver, authorized references and revisions. Restrict intake to
recording findings and the advisory worker to its claim and response.
Only a human-reviewed experiment may become a saved comparison.

Use the named postgres-experiments database account with its fixed role
in a private PostgreSQL client. Require a trusted CA and verified
hostname for remote TLS. Never accept SQL, credentials, a role
or a connection string as input. The campaign schema is installed
by the operator from campaign-sql. Only the fixed parameterized
routine campaign.experiments(operation, arguments) is available.
Arguments are a JSON object keyed by the declared parameter names.
Read the JSON result in its declared type. No generic database
agent or fallback. Reject unvalidated data before returning it.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
