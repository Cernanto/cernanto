# Deduction history in PostgreSQL

Implements: solutions/customer-deductions/deduction-history

Uses: examples/connections/postgres, file:history.sql

Keep every revision and its evidence in the deductions table of
the installed schema. Reserve original and changed references in
deduction_names together with the corresponding change. Enforce
ownership and revision at writing across callers. Recover an identical
repeat before checking the current revision. Conflicting evidence
cannot displace the original. Only posted credit and net verified cash
reduce the outstanding amount.

## Tests

Use fresh test references. Record a $12,000 deduction, $3,000 credit
and a $2,000 recovery. Repeat it through a changed reference, then
reverse it and read the revision history. Include conflicting evidence,
an alias taken by another case and a stale revision.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
