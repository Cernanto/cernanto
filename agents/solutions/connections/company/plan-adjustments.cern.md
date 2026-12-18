# Plan pricing and adjustments

Implements: solutions/provider-network-corrections/trial, solutions/provider-network-corrections/claim-adjustments, solutions/provider-network-corrections/release-permission

Uses: cernanto/auth, npm:axios@^1

Use the plan’s trial pricing and adjustment system. Require current
participation permission, protected member liability, full authority
limit, line version and no earlier correction at release. Preserve a
receipt for every accepted line and expose partial acceptance
explicitly.

Use the plan-adjustments account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Check a member increase, exclusions added during review, one manual
correction and a partial batch. Compare final adjustments by line
and retry only confirmed gaps.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
