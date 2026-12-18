# Business Central sandbox session

Uses: cernanto/auth, npm:@azure/msal-node@^7, npm:axios@^1

Run authorized company operations in one Business Central sandbox. Use the account's tenant,
client id, secret, environment and company id. Keep read and posting
accounts separate. Renew credentials privately. Require the reader
account for inquiries and restrict the posting account to explicitly
approved operations.

Allow only the configured company and its approved extensions,
including when following a continuation. Preserve entity
versions, pagination and service errors. Distinguish access denial,
absence, a stale precondition and an unknown write. Never repeat an
uncertain write.

## Tests

Verify the selected company by id. Refuse a cross-company continuation.
Use reads only.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
