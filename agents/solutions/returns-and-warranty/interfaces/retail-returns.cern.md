# Return inspections and reservations

Type: interface

Find or open a return for one verified buyer, order and purchased unit.
Wait for a passed or failed inspection by return reference until
the deadline, including an existing verdict.

Reserve one remedy across all channels for the delivered, inspected
unit. Require the verified buyer, order, unit, remedy and operation
reference together when reserving. Recheck eligibility. Tell a new
reservation from one already made, even on an identical retry.
Look up a unit's reservation, including its operation, remedy,
status and receipt, even while pending. Record the matching
receipt once. Return the original on an identical repeat, refuse
conflicting facts and distinguish an unknown result from a refusal.

## Tests

On a disposable inspected unit compare a repeated reservation
with a competing remedy. Check which reservation remains and
which receipt belongs to the unit. Use authorized test units only.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
