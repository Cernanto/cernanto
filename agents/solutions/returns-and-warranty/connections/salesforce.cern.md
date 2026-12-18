# Salesforce customer cases

Implements: solutions/returns-and-warranty/interfaces/case-arrivals, solutions/returns-and-warranty/interfaces/customer-cases

Uses: cernanto/auth, cernanto/config, npm:jsforce@^3

Follow authenticated customer conversations in Salesforce. Connect
to the test organization's My Domain with an External Client App
using client credentials for a dedicated integration user.
Read Cases and linked messages.
Use the configured portal identity, order and reply mappings. Email
addresses and message text alone cannot establish ownership.

Follow changes to the case's latest customer message through Change
Data Capture. Recover missed messages from ordered case history,
including multiple arrivals in a single change. Keep a clarification
off the new-request feed. Reconcile writes by unique external reference.
Store private notes and evidence of replies without sending customer mail.

## Tests

Uses: cernanto/config

Use the case and message test settings for a synthetic authenticated
conversation. Check a prior arrival, a clarification and a replayed note
or response. Leave unrelated cases untouched.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
