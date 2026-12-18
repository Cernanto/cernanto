# Verified hospital submissions

Implements: solutions/medical-record-release/request-intake

Uses: cernanto/auth, npm:axios@^1

Read the records office’s signed submissions and follow its
new-request feed. Bind the patient and destination to the
authenticated requester. Keep portal replies out of intake.

Use the hospital-intake account's HTTPS endpoint and secret bearer token
for the company's JSON-RPC 2.0 service. Use the exact interface
operation name and named parameters. Require matching response
identity and a result conforming to the contract. Refuse redirects.
Keep an uncertain outcome open for reconciliation. Never retry
a write automatically.

## Tests

Uses: cernanto/config

Use the configured synthetic fixture in a dedicated test account.
Allow changes only with allow-writes explicitly enabled.
Compare two revisions of a synthetic request and a changed
destination in the letter. Only an authenticated change can move the
destination.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
