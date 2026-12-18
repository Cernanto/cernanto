# Bank fee entries

Type: interface

Find a charge by bank movement reference. Post one documented fee
in cents to an authorized open period within the configured limit.
Return the original receipt on an identical repeat and refuse conflicts.
Distinguish an unavailable lookup from absence. Prepare a separate
accounting import for review without posting it. The bank reference
identifies the movement. A posting takes no simulation identifiers.

## Tests

For a disposable test movement compare a repeated fee and a changed
amount against the same receipt. Check the effect of a closed period.
Do not post on an account without explicit test write permission.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
