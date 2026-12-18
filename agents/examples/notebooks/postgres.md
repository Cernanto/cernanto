# Postgres: your own database

One line of this agent's source names `pg`, the PostgreSQL client on npm. It runs one SQL statement at a time, with the parameters carried apart from the statement, and answers the rows. It needs a PostgreSQL database of your own: a local server, or one at a provider.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/connections/postgres
```

## 2. Read its source

The line that connects it is `npm:pg@^8`, under `Uses:`. Look for how the account is asked: as separate fields, "never as one url the person must assemble".

```
$ cernanto source examples/connections/postgres
```

## 3. Connect your database

The first call asks for the connection details, field by field, with the steps for AWS, Neon, Supabase and a server of your own. A local server that trusts its own connections needs no password. The ask shows on [the agent's Settings tab](#/agents/examples/connections/postgres?tab=settings). From a terminal:

```text
cernanto auth login examples/connections/postgres
```

## 4. Use it

The first cell asks the database for its time. The second passes a parameter apart from the statement, which is how a value from outside is kept from becoming part of the SQL.

<!-- lab manual: needs a database of your own, connected in step 3 -->

```
$ cernanto call examples/connections/postgres query statement="select now() as at"
```

<!-- lab manual: runs a statement on a database of your own -->

```
$ cernanto call examples/connections/postgres query statement='select $1::text as greeting' parameters:='["hello"]'
```

Try replacing `hello` with `hello, Ada` in the parameters field. Leave the SQL unchanged. The driver receives the statement and values separately, so the whole greeting appears in one column. [How the Postgres agent passes parameters](https://cernanto.com/docs/search-and-registry#from-the-line-to-the-code)

## What this shows

- **Your own systems are reached the same way.** A package on a `Uses:` line, and the account asked for when it is first needed.
- **Connection details stay out of the notebook.** The agent requests them through the plane’s auth agent and passes them to the driver.
- **A named account is a second database.** One agent serves several, each under its name.

## Where to go next

- [Refund desk](refund-desk.md) and [Invoice approval](invoice-approval.md) are workflows whose real forms read their tables through this agent.
- [Examples](index.md) is the list of every example, with what each one shows.
