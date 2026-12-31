# Postgres · What time is it on the database server?

Ask your test database for the time. Then change a greeting without changing a single character of SQL.

Use a PostgreSQL test database you control in a separate namespace. Each command runs the SQL you supply. Press **Shift+Enter** to step through.

## 1. Start Postgres

```
$ cernanto deploy examples/connections/postgres
```

## 2. Read the English

Look for `npm:pg@^8` under `Uses:`. The program asks for the account details in separate fields, "never as one url the person must assemble".

```
$ cernanto source examples/connections/postgres
```

The driver receives SQL and its values separately.

```ts
const raw: unknown = await client.query(sql, params);
```

[See the surrounding TypeScript](#/agents/examples/connections/postgres?tab=code&file=code/index.ts&line=105)

---

## 3. Check access

Use a read-only account for the queries below. The first query can pause for sign-in. Enter connection details in [Postgres settings](#/agents/examples/connections/postgres?tab=settings) and let the original query finish.

## 4. Try the test account

The first cell asks the database for the time. The second sends a parameter separately from the SQL statement so the database treats the value as data.

<!-- lab manual: needs a database of your own, connected in step 3 -->

```
$ cernanto call examples/connections/postgres query statement="select now() as at"
```

<!-- lab manual: runs a statement on a database of your own -->

```
$ cernanto call examples/connections/postgres query statement='select $1::text as greeting' parameters:='["hello"]'
```

Try replacing `hello` with `hello, Ada` in the parameters field. Leave the SQL unchanged. The driver receives the statement and values separately, so the whole greeting appears in one column. [How the Postgres agent passes parameters](https://cernanto.com/docs/search-and-registry#from-the-line-to-the-code)

> **Check Rows → Greeting.** You should see one row with the entire phrase. Keep the database user read-only for this experiment.

## Verify an edit

**Only if you recompile.** The live tests create a temporary test table, insert and read data, then drop that table. Use a disposable database with those permissions. The two sample queries above only read data.

---

**[Look up a contact through an API](hubspot.md)** · [All examples](index.md)
