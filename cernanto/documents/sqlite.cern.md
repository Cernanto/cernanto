# cernanto/documents/sqlite

Type: module

Implements: cernanto/documents

The documents of a plane of one machine, the laptop's, kept in the
plane's one SQLite database file, `plane.sqlite`, through Node's own
`node:sqlite`, the file the runtime's own records share with the
agents' documents. It reads the file when it is called, answers the
documents interface's operations over its `documents` table,
and serves from the plane's first boot.

## Projected reads

Read rows by the same key, expiry and absence rules as a read.
Run one read operation with the key and selection in the operation
input, returning only the selected JSON text or null from inside
its callback. Never journal or log the whole document on this path.
There is no new stored state, cache or write. Keep ordinary reads
and writes unchanged. Copy each existing field named by
`topLevel` directly from the root of the document. For each named
array, when `equals` is given, retain the complete rows whose `by`
field equals that string, in order. When `equals` is absent, list
the keys in order, as one-field objects with only the `by` field.
For example, for `by: 'agentId'` this gives
`agents: [{agentId: 'team/desk'}, {agentId: 'team/bot'}]`. An absent array gives an empty array. No other
fields of the root are returned.
Use a single fixed, parameterized SELECT. Return only the projection
from SQLite. A malformed JSON record is a read failure. Check
`json_valid` and throw on a bad document, keeping null for absence.
Do not turn a parse error into an empty record.

Bind the two lists of distinct names as JSON arrays. Read the names
with `json_each`. Use `jsonb_each` on the original document at the
requested array path to avoid parsing each row's text again. A path
is `$.` followed by the JSON-quoted field name, bound as data.
Preserve JSON types and distinguish missing fields from explicit
null with the JSON arrow operator. Collect matching object rows
in order with `json_group_array`, and the root fields and arrays
with `json_group_object`. An array wins over a root field of the
same name. Only read rows from an array. In `jsonb_each`, take
object rows with an integer key. An object with nested records in
place of an array gives an empty array, as for an absent array.
Keep the statement as one readable multiline SQL literal with
bound parameters.

## The file

The file lives under the plane's folder, `machine.plane` in the mark,
the file `materialized.json` that `cernanto-agent` wrote into this
copy's working folder, read with the file system's own read once and
kept for the life of the process, and its `machine.root` when the mark
names no `plane`; a mark naming
neither refuses the call with exactly `cernanto-agent's mark names no
root`. The host job, the copies and the cli share the file: it is
opened in write-ahead mode, and a write waits up to five seconds for
another writer.

## The table

THE TABLE, made when absent, is the runtime's own shape in the same
file: `documents(key TEXT PRIMARY KEY, value TEXT, revision INTEGER
NOT NULL, expires INTEGER)` with an index on `expires`. The runtime
writes a record's removal as a row with a null value and `expires`
0, and A REMOVED ROW, one with a null value or with an `expires` at
or before the moment of a read, is absent to that read. A key's
revision starts at 1 and grows by one at every write that lands.

## The operations

READ answers the row's string and its revision, or null and the
revision 0 when there is no row or the row is a removed one.

WRITE is one attempt, all of it or none. Resting on absence
(`expected` null) it lands when no row stands but a removed one,
over a removed row too; resting on a string it lands when the row's
value is that string, the revision grown by one; a removal (`value`
null) rests on the same condition and deletes the row. The answer
carries whether the write landed and the current string after it, a
lost race answering the string that stands.

Each public function uses `operation(mode, input, callback)` from
`./os.js` once. Supply all validated arguments together as the input.
The runtime snapshots them at entry. The callback uses the input
it receives as its first argument for every store access, including
configuration and retries. Its second argument is the attempt.
Use private helpers inside the callback. Results are plain JSON or
void. A job runs the callback live.

Use `operation('read', key, ...)` for read and
`operation('read', prefix, ...)` for list. Return plain records from
the callback, spreading each document into a plain object when
needed for the JSON type. Use `operation('recoverable',
{key, expected, value}, async (input, attempt) => ...)` for write.
The callback's result type is `true | {landed: false, current:
string | null}`. The stable
identity of this write is `attempt.id`. An undefined id means a live
write under the ordinary comparison. A successful change, including a
removal or a success found by receipt, returns only the boolean true
from the callback. A refused comparison returns the actual
`{landed: false, current}`. After the operation, turn true into
`{landed: true, current: value}` using this call's requested value,
keeping the public result the same on first execution and replay.

For a write with an id, the mutation and a receipt of success keyed
by that id commit in the same SQLite transaction. Under the write
lock check the receipt before comparing the document. A receipt
means the original write already landed. Return the original success
with the requested value even if the document has since changed or
been deleted. Leave the document and its revision unchanged. A failed
comparison also leaves them unchanged. Store only the
id in a separate table named document_writes with an operation
column as its primary key. Receipts are private and never listed as
documents.

When `attempt.recovering` is true a previous attempt may have
committed. Until the receipt lookup succeeds, a failure opening the
database, acquiring the lock or reading the receipt leaves the outcome
unresolved. Roll back an open transaction, then throw an Error with
kind `retryable` and the original cause. The next attempt checks the
same id. A fresh attempt propagates the original error. When a commit
of a recorded change fails with uncertain outcome, release the lock
and call `attempt.unconfirmed(error)`. A successful receipt lookup
distinguishes an earlier success from an absent receipt.

LIST answers every row whose key starts with the prefix, removed rows
left out, ordered by key, read as one range over the primary key, so a
listing's cost follows the rows it answers whatever the table holds.

THE TRIM runs inside a write that lands, at most once a minute in a
process: the removed rows whose `expires` is more than a minute behind
the moment are deleted.

## Tests

The tests run on the live plane against its own database file, under
keys of a family named by a random token (`test-<token>/...`), which
they remove at the end, every other key left as it is. They prove the
compare-and-set round trip with the lost race and the null removal, a
listing that sees a write made before it, a removed key absent to
every read until a write resting on absence lands over it, and a key
of plain text: keys that carry a `#`, a `:`, a space and an `=`,
letters beyond Latin and a character beyond the Basic Multilingual
Plane are each read under that exact key and listed under the prefix
that ends right before those characters.

Check the projected read too. Write a document with `version: 1`,
an unrelated root field and two agents with distinct ids and contracts.
Select one by id with `arrays: ['agents']` and `topLevel: ['version']`.
The answer must have version 1 at its root and the agents array with
the matching agent's id and contract intact. Check the exact result. Then
ask without `equals` and check the two agents with just their ids
in order. A missing key returns null, an empty object gives empty
arrays, and a malformed document fails the read. Check all three.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
