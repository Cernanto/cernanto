# cernanto/controller/reservation

Type: module

Determine which process owns a copy and whether its published address,
status and gate belong to that process. This is a pure check of a slot
record. Read nothing else.

Given the record, answer which part is current. The record can have
an epoch (a number), an attempt (a string), and a process carrying an
epoch and attempt of its own. Other fields have no bearing and records
can be incomplete.

A reservation is current only when the process carries a nonempty
attempt and its epoch equals the slot's epoch, both epochs present.
An entry is current only when the reservation is current and the
entry's attempt equals the process attempt. The entry's attempt is
the record's top-level `attempt`. A restore's previous attempt has
no authority. Timestamps never decide ownership.

Provide the two checks as plain functions `currentReservation` and
`currentEntry`, each taking the slot record directly and returning a
boolean immediately, with no promise. The module's one call `status`
takes the same record and answers the two checks together as
`{reservation: boolean, entry: boolean}`.

## Tests

Check a valid publication, a move keeping an old matching pair, a new
reservation preceding publication, a missing process, missing epochs,
a missing attempt, and restoration with the former attempt still in
the entry. Change timestamps in both directions and expect the same
answers.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
