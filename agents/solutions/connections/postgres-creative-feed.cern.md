# Approved creative intervals

Implements: solutions/campaign-optimization/creative-feed

Uses:

- cernanto/auth
- npm:pg@^8

Resolve one authorized asset version through the advertiser's
interval mapping. Reject overlaps, missing rights and expired
records. Return no signed URL or unapproved raw media.

Use the named postgres-creative-feed database account with its fixed role
in a private PostgreSQL client. Require a trusted CA and verified
hostname for remote TLS. Never accept SQL, credentials, a role
or a connection string as input. The campaign schema is installed
by the operator from campaign-sql. Only the fixed parameterized
routine campaign.creative_feed(operation, arguments) is available.
Arguments are a JSON object keyed by the declared parameter names.
Read the JSON result in its declared type. No generic database
agent or fallback. Reject unvalidated data before returning it.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
