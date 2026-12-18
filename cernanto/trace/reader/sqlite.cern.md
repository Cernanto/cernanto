# cernanto/trace/reader/sqlite

Type: module

Implements: cernanto/trace/reader

Read a laptop plane's traces from the SQLite files its agents'
processes write, one file per agent's life, with Node's own
`node:sqlite`, each file opened read-only by the call that reads it.

## The files

The files are in the folder `traces` under the plane's folder:
`machine.plane` in the mark, the file `materialized.json` that
`cernanto-agent` wrote into this copy's working folder, read with the
file system's own read once and kept for the life of the process, else
its `machine.root`; a mark
naming neither refuses the call with exactly `cernanto-agent's mark names
no root`. A life's file is `<service>.<life>.sqlite`, the service
spelled with every character outside `A-Za-z0-9_-` written as `%` and
the two lowercase hex digits of each of its UTF-8 bytes. A FILE'S NAME
IS BOUNDED AND AN AGENT'S ID IS NOT: where that spelling is longer
than 120 characters, the service's part of the name is the spelling's
first 80 characters, then `~`, then the first 32 lowercase hex digits
of the sha256 of the service's own text, its UTF-8 bytes as they are,
which is how the runtime that writes the file names it. A life whose
file is not there reads as empty. A read waits up to five seconds for
an agent's process writing the file.

## The tables

The tables are the runtime's, expiries in epoch milliseconds, the
column `story` holding a request's id:

- `records(story, attempt, seq, kind, run, call, place, at, expires,
  text)`, the primary key `(story, attempt, seq, kind, run)`;
- `facts(story, attempt, run, fact, call, agent, began, expires,
  text)`, the primary key `(story, attempt, run, fact)`, an index on
  `(agent, began)` and one on `call`;
- `children(parent, child, agent, attempt, seq, turn, expires)`, the
  primary key `(parent, child)`, both a request's id;
- `totals(writer, calls_in, calls_out, tokens_in, tokens_out,
  cost_usd, unpriced, since, last_at, save_grant, save_count)`, with no
  expiry.

A row whose `expires` is at or before the moment of a read is left out
of it. A run reads `<grant>.<count>`, and runs order by the grant,
then by the count, each as a number.

## Tests

The tests write a life's file of their own into the plane's `traces`
folder, under the service `test_` and a random suffix and a random life
id, with the runtime's four tables and the rows they choose (two runs
of one request, a record past its expiry, two calls' facts, a child,
two copies' totals), read every function back, and remove the file at
the end. They do the same once more under a service of more than two
hundred and fifty characters with slashes in it, written under the
bounded name, and read its calls back.

The service argument to each of the four reads is the exact whole
agent id, with slashes intact. Say this in all four service parameter
comments. The implementation keeps its existing storage encoding.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
