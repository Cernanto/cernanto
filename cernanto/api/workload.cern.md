# cernanto/api/workload

Type: module

Uses: cernanto/documents

Read the active calls of the plane's live copies for the plane's API.
Export the async function `activeCalls()` answering a list of
CopyAnswer records. Each is `{port: number, answered: boolean,
incoming: number, outgoing: number, modules: Record<string,
{incoming: number, outgoing: number}>}`. The port is the version's
port from the slot key.

Bind cernanto/documents with the plane's default implementation.
Read `copies/` once by list. A slot has key `copies/<port>/<n>` and
a JSON value. Both the version port and copy number in the key consist entirely
of decimal digits. Take only records with state `live` and an address
with a nonempty string host and an integer port between 1 and 65535.
Skip malformed records.
Collect the key, version port, address and epoch for each such copy.

The workload lookup is one recorded read. Use
`operation('read', copies, async input => ...)` from `./os.js`
after the documents call. Perform all the requests in parallel in
that callback using only its input and preserving input order. For
each copy POST the body `{}` to `http://<host>:<port>/workload`
on the address it gave, with IPv6 hosts in brackets. Send the headers
`content-type: application/json`, `x-cernanto-key` with the slot key and
`x-cernanto-epoch` with the epoch in decimal when present.

Bound each request and reading its JSON by a 300 millisecond
AbortSignal timeout inside this callback. HTTP success with numeric
`calls.incomingActive` and `calls.outgoingActive` answers
`answered: true` and these counts as incoming and outgoing. For
each member of the HTTP reply's `modules`, read the numeric fields
`incomingActive` and `outgoingActive` exactly as for `calls`.
For example `{"modules":{"ledger":{"incomingActive":2,"outgoingActive":3}}}`
contributes `{"ledger":{"incoming":2,"outgoing":3}}` to the
answer's modules. Skip a module with either field missing. A missing modules field gives an empty mapping.
A failed, late or malformed reply gives that copy's port with
`answered: false`, both counts zero and an empty mapping. Return
plain JSON records from the operation. On replay return the recorded
answers.

## Tests

Ask for the active calls on the plane and check the shape of each
answer. A copy may disappear during the read.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
