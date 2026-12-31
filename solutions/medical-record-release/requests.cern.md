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
When the mailbox opens, fix {previousYear} to the preceding UTC
calendar year. Use that same year in the supplied letters and every
later upload, even if the calendar year changes while the mailbox is open.

Take only the letter's wording from a visitor's text file. Get the
mailbox, patient, requester, authorization, verification and recipient
from the simulated signed-in session for REQ-001. Never trust an
identity or destination in the text. Refuse blank letters. Expand
{previousYear} as above and preserve all other wording.

If the visitor has already uploaded the same expanded text, return
its reference immediately without staging it again. For a new letter,
add one to the current request count and skip any numbers already in
use. Prefix the number with REQ- and use at least three digits.
Save revision 1 as a complete letter with no form selections. Never
replace a request. The desk can read it immediately by reference.
List all references in order, including uploads after the examples.

In the requested run, stage each submission once under system
`requests` and record `records`. Use the request reference as the
`submit` event's reference. The event detail is the complete original
request itself, with fields such as reference and patient directly
in the detail. Use this same format for uploads. Refuse conflicting
repeats. When returning a submission, validate the request in the
event detail and return it as staged. Wait for the oldest unacknowledged
submission, including one already staged, until the deadline. Keep the
starting examples out of the feed unless someone explicitly stages them.

Each new upload wakes the intake feed in run elm once. Serve waits
one at a time, in order, even if a queued deadline passes. Return the
next position and reference after the supplied position, starting at
zero. A repeated position gets the same saved arrival.

If the mailbox hasn't reached that position yet, wait for the next
unacknowledged event. Pass the original deadline through to the feed.
Intake needs only the event reference. Acknowledge each event once
as `arrived` and keep its reference in arrival order. Return nothing
if the feed has nothing due. Keep uploads and arrivals off the console.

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
