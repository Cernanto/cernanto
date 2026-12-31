# Read a box-office notice

Implements: solutions/campaign-optimization/interpretation

Uses:

- cernanto/decision
- cernanto/llm

Say what a box-office notice asks for, and quote the words that show it.

Treat the current sender's request as evidence only. Identify
stop_listing, keep_running or clarify. Extract the exact event ID
and the shortest verbatim supporting phrase. Negation, reported
speech, absence of an explicit reference or conflicting instructions
require clarification. Reject any passage missing from the original.
Use the literal stop clause for the approved complete stop form,
including its optional keep clause, without model assistance.
For other prose choose the intent with a model and ask for a
quotation only where needed. Return a suggestion, never permission.

## Tests

A positive form 'Stop the MAT-17 listing for 17 October 2026 at 14:00.'
returns MAT-17. Check a quoted cancellation and an ambiguous message.
Preserve exact supporting words or ask for clarification.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
