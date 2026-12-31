# Try the campaign register in PostgreSQL

The team already has a reporting system. Start by replacing only the read that tells the desk which days have closed. The [PostgreSQL adapter](../postgres-performance.cern.md) and [reporting simulator](../../campaign-optimization/warehouse.cern.md) both implement [performance](../../campaign-optimization/performance.cern.md).

[Open the campaign notebook](../../notebooks/campaign-optimization.md) for the simulated account. [Review the three provider runs](../../campaign-optimization/comparison/RESULTS.md) before connecting a test database.

## Review the SQL in isolation

Install [001-register.sql](001-register.sql) in a new disposable database, as a superuser or as a role that may create roles. It creates the roles below, gives every table to an owner without a login, and leaves PUBLIC nothing. Never load sample data into an operating database.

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
