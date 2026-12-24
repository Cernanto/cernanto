# Campaign instructions

Implements: solutions/campaign-optimization/work

Uses:

- cernanto/auth
- npm:pg@^8

Read unique authorized cases, pool rosters and signed authorities
from the operator's input projections. Keep the original words,
limits, mapping and revision. Wait for ordered due work up to
the requested deadline without holding a database transaction.

Use the named postgres-media-plan database account with its fixed role
in a private PostgreSQL client. Require a trusted CA and verified
hostname for remote TLS. Never accept SQL, credentials, a role
or a connection string as input. The campaign schema is installed
by the operator from campaign-sql. Only the fixed parameterized
routine campaign.work(operation, arguments) is available.
Arguments are a JSON object keyed by the declared parameter names.
Read the JSON result in its declared type. No generic database
agent or fallback. Reject unvalidated data before returning it.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
