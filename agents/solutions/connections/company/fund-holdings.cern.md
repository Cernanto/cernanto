# Record-date holdings and mandates

Implements: solutions/corporate-actions/holdings

Uses: cernanto/auth, npm:axios@^1

Read the fund administrator’s record-date book and signed
instructions. Keep position revisions separate from the offer named
in each decision. Authenticate the beneficial owner for the exact
account.

Use the fund-holdings account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Compare two events on the same account. A superseding choice must be
visible even while the earlier instruction is being cancelled.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
