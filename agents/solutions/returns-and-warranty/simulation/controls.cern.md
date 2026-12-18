# Returns demo controls

Type: service

Stage a simulated event for one system and record in one run, and let
the visitor see when it was applied. Keep events in arrival order with
their reference, action and optional JSON detail. Repeating a reference
in the same run returns the original event, refusing changed contents.

Wait for the oldest unacknowledged event for that run, system and record
until the given deadline, including one already staged. Answer immediately
if the deadline has passed, with the event if present or nothing otherwise.
An event remains available until acknowledged. Record its outcome once and
show the history including outstanding events.

Let a visitor pause a named operation before it commits, wait until it
reaches the pause and release it. A matching operation announces its arrival
and waits for release until its deadline. Without an armed pause it proceeds
immediately. Expiry refuses the operation. A release belongs to its run and
pause alone.

## Tests

Use distinct runs. Include a duplicate while awaiting acknowledgment,
a different record waiting at the same time, release during a pause and
a late release after expiry.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
