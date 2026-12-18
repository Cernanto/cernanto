# Tenant history in PostgreSQL

Implements: solutions/lease-recovery/objection-history

Uses: examples/connections/postgres, file:history.sql

Keep each case and all its entries in the objections table of the
installed schema. Enforce the revision at every change, even across
concurrent deployments. Reconcile an uncertain change by its original
entry. Only confirmed dispatch starts a recoverable balance. A draft
or signature alone earns nothing. Count applied credits once and
reopen the corresponding amount on reversal.

## Tests

Use a unique test tenant. Check a draft, a confirmed $10,000 letter,
a $6,000 credit delivered twice and its reversal. Check outstanding
cases, conflicting repeats and resolution of a deadline. Leave other
tenants untouched.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
