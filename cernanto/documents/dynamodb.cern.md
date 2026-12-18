# cernanto/documents/dynamodb

Type: module

Implements: cernanto/documents
Uses: cernanto/config, npm:@aws-sdk/client-dynamodb@3.1159.0, npm:@aws-sdk/lib-dynamodb@3.1159.0, npm:@aws-sdk/client-s3@3.1159.0

The documents of a plane that runs on AWS, kept as items of one
DynamoDB table, the plane's own, the table the runtime keeps its
records in; a string above 64 KiB rides the plane's bucket beside it.
It reads the table when it is called and answers the documents
interface's operations over it; a call made where no place is
named, and a listing that names less than a key's family, are
refused in words.

## Projected reads

Read rows by the same key, expiry and absence rules as a read.
Run one read operation with the key and selection in the operation
input, returning only the selected JSON text or null from inside
its callback. Never journal or log the whole document on this path.
The shared single-item lookup (`getItem`) logs the key and whether
an item was found. Never inspect or print the returned item or
its value in that diagnostic, even for small inline documents.
There is no new stored state, cache or write. Keep ordinary reads
and writes unchanged. Copy each existing field named by
`topLevel` directly from the root of the document. For each named
array, when `equals` is given, retain the complete rows whose `by`
field equals that string, in order. When `equals` is absent, list
the keys in order, as one-field objects with only the `by` field.
For example, for `by: 'agentId'` this gives
`agents: [{agentId: 'team/desk'}, {agentId: 'team/bot'}]`. An absent array gives an empty array. No other
fields of the root are returned.
Use the existing consistent read and object resolution inside the
operation, filtering there before the result leaves the store adapter.
Keep arbitrary field names as data.

## The place and the identity

THE PLACE is `machine.store` in the mark, the file `materialized.json`
that `cernanto-agent` wrote into this copy's working folder, read with
the file system's own read once and kept for the life of the process,
when it is a
`dynamodb:` url,
`dynamodb://<region>/<table>?bucket=<bucket>`; when the mark names
another kind of place (a laptop's `file:` url), the configuration's
setting `place` names it, read through
cernanto/config. A process with neither refuses every call with
exactly `no DynamoDB place is named`. THE IDENTITY is the SDK's
default chain: the instance role through the metadata service on a
server, the operator's own sign-in on a laptop; the bucket is reached
with the same identity.

## The table

THE TABLE'S SHAPE is the runtime's: a partition key `pk` and a sort
key `sk`, both strings, the TTL on the attribute `expires`, every
kind of item an attribute set on it. A document's partition is `d#`
followed by the key's family, the key's text up to its first `/`
(`d#settings` for `settings/hosts.leaseMs`, `d#copies` for
`copies/20001/0`; a key with no slash is its own family); the sort
key is the whole key. The item carries `value` (the string,
when it is within 64 KiB), `revision` (a number, 1 at the first write
that lands and one more at every later one) and `nonce` (a random word
of the write's own, which a write resting on what stood names beside
the revision in its condition, so a key removed and made anew takes
the writes that rest on its new life alone). Every read is strongly
consistent (`ConsistentRead`).

A STRING ABOVE 64 KiB RIDES THE BUCKET the place names, and a place
naming no bucket refuses such a string in words. The item carries
`ref` in place of `value`, the key of the object
`documents/<the key>/<the revision>/<a nonce of this write's own>`,
one object per write, where the string is put as `text/plain;
charset=utf-8` before the item is written and read back from when the
item is read, listed or compared. An object found gone under a read,
a listing or a compare is followed once more through the item as it
stands now; an object gone a second time fails the call in words. The
object a landed write replaced, and a removed string's object, leave
the bucket a minute after the write landed; a process that ends
within that minute leaves the object where it is. A refused write
(the compare failed) reads its item once more before its object
goes: an item carrying the write's own nonce is the write landed,
answered so; otherwise the object leaves a minute later. A write the
store did not answer (its outcome unknown) leaves its object in the
bucket.

## The operations

READ answers the item's string and its revision as text, or null and
the revision 0 when there is no item.

WRITE is one conditional change resting on what stands. A comparison
refusal ends the call. A store contention that applied no change is
retried within this operation, as described below.
Resting on absence (`expected` null) it lands when no item stands;
resting on a string it lands when the item's string is that string,
at the next revision, and a string that moved is refused; a removal
(`value` null) rests on the same condition and deletes the item. The
answer says whether the write landed and carries the current string
either way, read again when the store refused the condition.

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

With an id, the successful mutation and its receipt are one atomic
TransactWriteCommand of the document client. Keep the comparison
conditions above for both Put and Delete. The second action inserts
a private receipt if absent on the same table (pk 'op#' followed by
the operation id, sk 'done', no document payload). It never appears among
documents. Read the receipt consistently before starting any write
or object upload. A receipt always answers the original success,
even if someone else has since changed the key. If the expected value differs after the first read, check the
receipt again before refusing in case another owner has just won.
After ANY transaction error, including a transport failure, check
the receipt consistently before classifying the error. When the
receipt exists answer the same success. A cancelled transaction
whose first condition failed without a receipt is a lost compare,
with the same treatment of a refused write as above. Propagate other
failures without claiming an outcome.

CONTENTION. For a TransactionCanceledException with a cancellation
reason TransactionConflict on either action, or a standalone
TransactionConflictException on a plain or recorded write, the store
has cancelled that attempt. Check the original receipt first where an
id exists, including for a delete. Read the document consistently.
Return a lost comparison with the current string when the expected
string no longer matches. Otherwise retry the conditional change from
the fresh document with the same operation identity and short bounded
exponential backoff, up to six attempts in all. After the sixth
conflict throw an Error with `kind: 'retryable'`, the original
contention message and the original error as its cause. This applies
to a standalone conflict and a cancelled transaction alike. A journaled
caller can then retry the same operation with its original id.
The receipt's protection and the
nonce check before discarding a proven losing upload apply on every
attempt. A transport error of unknown outcome is distinct from such a
conflict. A failed receipt lookup follows the rules below.
This rule covers plain writes, recorded writes, large values and
deletes. An actual failed comparison keeps the rule above.
Keep a fresh object reference for each actual upload so a losing
writer can never remove the winning writer's object. An ambiguous
reply can be the committed writer's own reply. Store the winning
upload reference on the transaction's receipt and never schedule
that reference for deletion. After an ambiguous response only a
different upload proven to have lost may be cleaned up, and a
failed receipt lookup never authorizes a deletion. When a removal
or replacement is known to have succeeded, the object it replaced
must be cleaned up as usual. Keep that predecessor's object reference
as 'replaced' on the winning receipt in the same transaction, also for
removals and inline replacements. On every successful receipt read
schedule the usual delayed deletion of exactly that replaced object,
never the winning upload. The delayed delete is idempotent.

A failure resolving the store or reading a receipt before dispatch in
a fresh operation propagates the original error. On recovery (`attempt.recovering`),
a previous request may have committed. If getting the place (including a missing
configuration) or looking up the receipt fails, throw an Error with
kind `retryable` and the original cause so the operation retries the
lookup with the same id. Resolve an unavailable place afresh on the
next attempt. These rules include the check before
refusing a comparison. When the receipt cannot be read while checking
a transaction that was just sent, call `attempt.unconfirmed(error)`
with the original cause. This leaves the intent open for recovery.
Keep these choices inside this provider.

LIST answers every item of the family whose key begins with
the prefix, ordered by key, as one range read within the family's
partition, however many pages the store answers them in. A prefix names at least its family (`settings/`,
`copies/20001/`): a listing under an empty prefix and a prefix that
ends before its first `/` are refused in words.

## Tests

Uses: cernanto/config, npm:@aws-sdk/client-s3@3.1159.0, npm:@aws-sdk/lib-dynamodb@3.1159.0, npm:fs-extra

The tests learn the place the way the module does (the mark's
`machine.store` when it is a `dynamodb:` url, otherwise the
configuration's `place` through cernanto/config)
and make their own SDK clients for the table and the bucket it names,
with the same default chain of identity. They run live against that
table, under keys of a family named by a random token
(`test-<token>/...`), which they remove at the end, every other key
left as it is. They prove the compare-and-set round trip with the
lost race and the null removal, a listing that sees a write made
before it, a removed key absent to every read until a write resting
on absence lands over it, a key of plain text (keys that carry a `#`,
a `:`, a space and an `=`, letters beyond Latin and a character beyond
the Basic Multilingual Plane are each read under that exact key and
listed under the prefix that ends right before those characters), and
a string of 300 KiB that rides the
bucket: written resting on absence, read back whole, listed whole,
written over with another resting on it, removed, and its objects
gone from the bucket once the minute after the removal has passed,
read through the SDK and waited for.

Check the projected read too. Write a document with `version: 1`,
an unrelated root field and two agents with distinct ids and contracts.
Select one by id with `arrays: ['agents']` and `topLevel: ['version']`.
The answer must have version 1 at its root and the agents array with
the matching agent's id and contract intact. Check the exact result. Then
ask without `equals` and check the two agents with just their ids
in order.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
