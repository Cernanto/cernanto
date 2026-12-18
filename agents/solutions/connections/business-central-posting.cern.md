# Business Central receipt posting

Implements: solutions/shared/bill-posting, solutions/shared/fee-journal

Uses: solutions/connections/business-central, cernanto/config, cernanto/webhook

Post supplier documents and documented bank fees in the sandbox
posting account. Require the company to check approval, revision and
remaining receipt quantities and post all lines exactly once together.
Require the linked original for a credit. Recover by full document
identity and receipt allocation. Follow verified receipt changes.

Qualify fee posting separately by bank reference, period and limit.
Otherwise provide the accounting import for review. Refuse unsupported
writes without creating drafts. Never substitute a check followed by
an independent post.

## Tests

Uses: cernanto/config

Start with lookup, import and unsupported posting. Only with allow-writes
and a disposable fixture, race two bills for the final units, replay
the winner and verify one allocation. Test fees with a separate
bank reference.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
