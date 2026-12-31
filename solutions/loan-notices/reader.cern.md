# Read loan movement

Uses: cernanto/decision, cernanto/llm

Implements: solutions/loan-notices/interpretation

Interpret the bank notice in its original layout. Keep the correction
reference and the original transaction reference distinct. Flag an
ambiguous original and conflicting values.

Only give a previous amount if a verbatim passage explicitly identifies
that sum as the old amount. When a revision gives just one amount, it is
the new value. Always omit the previous amount in that case even if the
model proposes one. Never reuse the correction as evidence of an earlier
amount. Do not infer a notice date from an effective date.

Decide the movement kind
and whether the original is ambiguous.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
