# Redacted audit cases

Implements: solutions/campaign-optimization/audit-evidence

Uses:

- cernanto/auth
- npm:pg@^8

Only the compiled audit may ask for the authorized, unexpired
summary of its scheduled case. Never disclose data on another
case, provisional amounts or arbitrary records.

Use the named postgres-audit-evidence database account with its fixed role
in a private PostgreSQL client. Require a trusted CA and verified
hostname for remote TLS. Never accept SQL, credentials, a role
or a connection string as input. The campaign schema is installed
by the operator from campaign-sql. Only the fixed parameterized
routine campaign.audit_evidence(operation, arguments) is available.
Arguments are a JSON object keyed by the declared parameter names.
Read the JSON result in its declared type. No generic database
agent or fallback. Reject unvalidated data before returning it.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
