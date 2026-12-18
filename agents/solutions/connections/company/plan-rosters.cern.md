# Plan roster submissions

Implements: solutions/provider-network-corrections/roster-feed

Uses: cernanto/auth, npm:axios@^1

Read submissions through the payer’s authenticated group portal.
Preserve the original text with its registered group and amendment.
Follow the intake feed without treating a resubmission as a new
agreement.

Use the plan-rosters account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Compare a roster naming two sites with the group on the portal. Read
a duplicate under its original reference.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
