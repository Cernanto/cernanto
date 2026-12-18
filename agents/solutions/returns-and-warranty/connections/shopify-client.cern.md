# Shopify development store

Uses: cernanto/auth, npm:@shopify/admin-api-client@^2

Perform approved order and refund operations for an installed app
on a development store in the same organization. Use the store domain, client id and
secret for a renewable account. Confirm the store is a development
store and restrict every request to its Admin GraphQL API.

Limit each caller to its approved operations.
Keep responses and errors distinct, including partial data, throttling
and rejected mutations. Never retry an uncertain write. Keep all
tokens private. Refuse caller-supplied destinations.

## Tests

Confirm the authorized test shop and the installed app's access scopes.
Use only reads.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
