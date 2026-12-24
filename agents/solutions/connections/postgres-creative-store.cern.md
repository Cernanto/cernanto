# Creative study approvals

Implements: solutions/campaign-optimization/creative-store

Uses:

- cernanto/auth
- npm:pg@^8

Keep media rights separate from the append-only study data.
Require a unique claim before upload. Spend a transfer, inference
or publication once. Refuse a revoked right, preserve uncertainty
and allow authorized cleanup. Only the publisher and its job may
claim and send a separately approved publication.

Use the named postgres-creative-store database account with its fixed role
in a private PostgreSQL client. Require a trusted CA and verified
hostname for remote TLS. Never accept SQL, credentials, a role
or a connection string as input. The campaign schema is installed
by the operator from campaign-sql. Only the fixed parameterized
routine campaign.creative_store(operation, arguments) is available.
Arguments are a JSON object keyed by the declared parameter names.
Read the JSON result in its declared type. No generic database
agent or fallback. Reject unvalidated data before returning it.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
