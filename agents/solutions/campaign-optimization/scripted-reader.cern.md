# Recorded box-office readings

Type: service

Implements: solutions/campaign-optimization/interpretation

Uses:

- solutions/shared/controls

For the exact two-clause notice to stop MAT-17 and keep EVE-17,
deliberately propose stop_listing for EVE-17 and quote the literal
evening reference. For a single affirmative stop, return its event
and the original stop sentence. For “Do not stop” still propose the
stop with its real reference. Refer other wording for confirmation.
For run acme and system campaign-reader, apply one staged candidate
replacement for that notice record before reading it, then acknowledge
it. Each replacement must update both candidate and quote to the
new literal ID. For the negation and the reported speech fixture
“The email quoted “Stop the MAT-17 listing for 17 October 2026 at 14:00.””
deliberately propose stop_listing and supply MAT-17 as both candidate
and quote so the instruction check alone must refuse.
The record is BO-17 for the two clauses and BO-18 for the one.

## Tests

Uses: solutions/shared/controls

For BO-17 stage a unique event with action replace and detail
{candidate:"MAT-17"}. Verify exactly one override and acknowledgement. The new
quote and candidate both read MAT-17.
Always test an unstaged read first.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
