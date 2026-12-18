# Hospital requests

Type: service

Implements: solutions/medical-record-release/request-intake

Uses:

- solutions/shared/controls
- file:requests/data/

Keep the supplied synthetic submissions in the records mailbox. Show
each original by reference with its revision, verified intake identity,
patient, intended destination and the complete form or letter. A sender
address alone grants no verified identity.
At opening, expand {previousYear} in each supplied letter into the
preceding UTC calendar year so every original has its complete date.

In run elm, system requests and record records, take staged submissions
once. Refuse a conflicting repeat. Wait for the next new submission after
a position until a deadline, including one already staged. Keep the
starting examples out of the feed.

Accept a visitor's text file as a new letter under a fresh request
reference. Use the simulated signed-in records session of REQ-001
for its patient, requester, authorization, verification and recipient.
Only the letter text can come from the file. Keep its wording, expanding
{previousYear} as on the supplied letters. Record a complete letter,
never a form. Show it immediately by reference for the ordinary desk.
Return the reference on an identical repeat, refuse blank letters and
never replace an existing request or trust an identity in the text.

Each new uploaded letter wakes the records intake feed once in run
elm. An identical upload returns the existing reference without a
second arrival. For intake wait in the records mailbox for an arrival
after the supplied position, until its deadline. Consume staged
submissions from elm internally. Expose only the next position and
reference. Exclude the starting examples, acknowledge each event
once and retain the arrival for a repeated position.

## Tests

Uses: solutions/shared/controls

Check a submitted letter for PT-001 with a different destination in
the wording. The recorded destination remains BOX-1. Verify the
original is readable, a replay is harmless and a changed repeat fails.
Start with no arrivals, upload the same letter twice and check the
one arrival by position. The next position must have nothing due.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
