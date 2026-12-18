# Rehearse the July mistake

Uses: solutions/shared/controls

Implements: solutions/medical-record-release/scope

Identify the visit and documents requested in a records letter.
A note given on discharge or on going home means the discharge summary.
“Please send just that note” excludes a report the requester already
has. Preserve the literal date and evidence. Flag a different
recipient, the whole chart or several visits for review.

For a June request for that note consume one staged letter event
from reader in run elm. The July substitution changes only the
proposed month. The imaging substitution adds the report, citing the
requester's sentence about having it and dropping the exclusion.

## Tests

Uses:

- solutions/shared/controls
- file:samples/june-letter.txt

Use the exact attached letter with the previous year filled in.
Compare a clean reading with july, imaging and the next clean
reading. Keep June in the quotation even during the substitution.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
