# Notice history in PostgreSQL

Implements: solutions/loan-notices/notice-history

Uses: examples/connections/postgres, file:history.sql

Keep one facility's notices, revisions, opening principal and events
in the facilities table of the installed schema. Record and correct a
notice even before an opening balance arrives. Reserve a bank reference
in bank_links and change its matching notice together. Enforce the
revision at writing across callers. Keep one active attachment per
bank reference across facilities. Return it only against its original
allocation. Recover an identical repeat without a second change.

## Tests

Use unique facilities and bank references. Correct only the second
of two equal repayments, attach a payment twice and reject a competing
attachment. Check unresolved references and outstanding principal after
the explicit bank return.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
