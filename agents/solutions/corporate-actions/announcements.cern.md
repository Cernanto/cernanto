# Custody announcements

Type: service

Implements: solutions/corporate-actions/custody-offers

Uses:

- file:announcements/data/
- solutions/shared/controls

Keep the structured custody terms and cutoff per event starting at
revision one, counting minutes from opening. Apply staged revisions,
cutoff changes and event cancellations for run alder, system notices,
record the event once. Wait for a change after a revision until a
deadline. Show the current and prior terms by reference.

Also offer one ordered amendment feed across all events. Give each
change its own durable position within this book. Show the latest
position and wait for the next event and revision after a position
until a deadline, including amendments already recorded.

## Tests

Uses: solutions/shared/controls

On two events, advance the second while the first stays quiet.
Check the feed returns that second amendment, both when already
recorded and when a reader is waiting.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
