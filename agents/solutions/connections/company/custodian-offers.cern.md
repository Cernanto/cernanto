# Custodian announcements

Implements: solutions/corporate-actions/custody-offers

Uses: cernanto/auth, npm:axios@^1

Read the custodian’s official offer codes and amendments. Preserve
event identity and cutoff. Calculate remaining time from the actual
cutoff at each read, refusing a stale feed.

Use the custodian-offers account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Compare a cash amendment to its previous version, then a
cancellation. Resume the feed without skipping an intervening
revision.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
