# Try the campaign register in PostgreSQL

The team already has a reporting system. Start by replacing only the read that tells the desk which days have closed. The [PostgreSQL adapter](../postgres-performance.cern.md) and [reporting simulator](../../campaign-optimization/warehouse.cern.md) both implement [performance](../../campaign-optimization/performance.cern.md).

## Run the isolated check

Use the repository CLI and local plane, Docker with a PostgreSQL 17 image, and no external accounts. Run from `agents/`.

```sh
node solutions/connections/campaign-sql/check.mjs
```

[The check](check.mjs) creates a disposable database on a random loopback port. It installs the schema, fills it with [Lantern's cases and pools](lantern.mjs) from the simulator's own files and runs the [register's tests](test.sql), which roll back. Two connections then store two reviews at once. One holds its €12, and the other goes on hold because its view is out of date. The [interruption test](interruption.mjs) uses two further databases in that same temporary PostgreSQL instance. It stops its own child process after the grant and, separately, after the independent receiver commits. The observed counts must be zero and one, with no second permission in either case. This tests the register and a counting receiver. Each vendor job still needs its own interruption trial.

The check also compares what each role can reach with the table below. It creates two logins with an ephemeral password, one in the reading role and one in the importer's. The reading login is refused a direct table read and a call into the register. The check removes the login files, namespaces and database instance after use.

[Three separate reviews](../check-campaigns.mjs) use the same compiled desk and policy with distinct case identities.

| Case        | Read path                     | Expected                                                                                |
| ----------- | ----------------------------- | --------------------------------------------------------------------------------------- |
| SHADOW-19-A | Simulated reporting           | €132 for the evening performance                                                        |
| SHADOW-19-B | Local PostgreSQL              | Identical dates, basis, currency, conversion counts, program version and recommendation |
| SHADOW-19-C | PostgreSQL with its role gone | Read denied. No fallback, attempts or holds                                             |

Compare the [recorded answers](../../campaign-optimization/comparison/provider-swap.json). On 10 October €510 has been reported but orders are provisional. Only the complete days through 9 October qualify.

The installed agents then change the simulated account: two raises of one review, a stop on Google and one on Meta, and one approved keyword bid in a second namespace. The check [repeats each decision](evidence.mjs) in an empty PostgreSQL register, with the evidence the agents sent. The register must grant each change once, end every hold and record the new amounts.

Last, the [importer](../../campaign-optimization/sync.cern.md) publishes the next report twice, once into the [simulated warehouse](../../campaign-optimization/warehouse.cern.md) and once into PostgreSQL through the [report store](../postgres-report-store.cern.md). Repeating either import must return the first manifest, and both stores must then give the desk the same days. The runner restores the simulated defaults and discards the installation.

## Review the SQL in isolation

Install [001-register.sql](001-register.sql) in a new disposable database, as a superuser or as a role that may create roles. It creates the roles below, gives every table to an owner without a login, and leaves PUBLIC nothing. [lantern.mjs](lantern.mjs) prints the sample company as SQL for an empty test schema. Never load it into an operating database.

For an independent read pilot create a dedicated login through your database operator. Grant only `USAGE ON SCHEMA campaign` and `EXECUTE ON FUNCTION campaign.performance(text,jsonb)`. Supply host, port, database, user, password and optional CA when the adapter requests its `postgres-performance` account. Only the local test uses unencrypted loopback. Require verified TLS for remote databases. No credentials belong in a source, plan, notebook or command history.

The owner supplies the installation's one row and the projections of the company's own records. The administrator signs the calendar that says when a day is mature. The ticket ledger imports its order counts and the report importer stages the costs. Publishing certifies a report from both and moves the head. Give every connection a login of its own in one role. The ledger's import, administration and settlement roles stay outside the agent workspace. Keep the writer frozen. A read test does not qualify any mutation, chat, ticket or attribution connector.

| Role                  | Reaches                                                                                                | For                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `campaign_inputs`     | `work`, `performance`, `creative_feed`, `market_context` and the route, close, policy and period views | Read an admitted case, its authority, certified periods and approved context       |
| `campaign_register`   | `journal`                                                                                              | Reserve, post, authorize and record an attempt under a fixed scope                 |
| `campaign_approvals`  | `import_approval`                                                                                      | Bring in who signed or declined which exact terms                                  |
| `campaign_plan`       | `administer`                                                                                           | Sign the calendar, admit pools and cases, replace terms, release or freeze sending |
| `campaign_orders`     | `import_orders`                                                                                        | Bring in the ticket ledger's own order counts                                      |
| `campaign_reports`    | `report_store`                                                                                         | Stage a complete export of costs and publish it against the expected head          |
| `campaign_studies`    | `experiments`, `creative_store`                                                                        | Retain findings, bounded advice, observations and publication records              |
| `campaign_audit`      | `audit_evidence`, `media_audit`                                                                        | Supply only the allowed evidence for a finding, and events without their text      |
| `campaign_settlement` | `settle_existing_attempt`, `open_attempt`                                                              | Operator only. Settle an exact sent attempt from independent evidence              |

If the outcome of a send is uncertain, do not send it again. Retain exposure, freeze new work and reconcile the exact account, operation and provider receipt. Restoring a binding cannot move balances or review history. See the [deployment checklist](../DEPLOY.md#advertising-campaigns).
