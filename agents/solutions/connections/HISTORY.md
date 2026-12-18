# Keep cases across deployments

The three history interfaces can use PostgreSQL through the [Postgres agent](../../examples/connections/postgres.cern.md). The ordinary notebooks use services with temporary records. These providers write durable case history and need a separate database for a pilot.

| Desk                | What survives                                                       | Keys                                    |
| ------------------- | ------------------------------------------------------------------- | --------------------------------------- |
| Customer deductions | Original claim, aliases, revisions, application and filing evidence | Original reference, with unique aliases |
| Loan notices        | Lender obligations, corrections, cash links and returns             | Facility and bank reference             |
| Lease recovery      | Statement revisions, releases, credits, reversals and open actions  | Tenant, lease, site and year            |

## Prepare a test database

Create an empty PostgreSQL database for one test company. Run [history.sql](history.sql) there as its owner. The local purchase export uses a read-only account. Leave that account and the purchase database unchanged.

Grant the provider role schema usage and only the table permissions needed for its own history. For example, a dedicated lease history role can use the following grants.

```sql
GRANT USAGE ON SCHEMA solution_history TO lease_history;
GRANT SELECT, INSERT, UPDATE ON solution_history.objections TO lease_history;
```

For deductions use `deductions` and `deduction_names`. For loans use `facilities` and `bank_links`. Separate deployments should use different database roles and namespaces when they require separate access. Leave general database administration with the database owner.

## Try a second deployment

From `agents/` deploy the Postgres agent in a fresh test namespace. Use that namespace's default Postgres account. Complete its login when prompted. A first compile of an edited provider runs tests that add synthetic records, so use a dedicated test database.

```sh
cernanto namespace create history-test
cernanto deploy -n history-test examples/connections/postgres
cernanto deploy -n history-test solutions/connections/postgres-objections
cernanto config -n history-test solutions/lease-recovery/objection-history default=solutions/connections/postgres-objections
cernanto call -n history-test solutions/lease-recovery/objection-history recordEntry key:='{"tenant":"Demo","site":"S-01","lease":"L-01","year":2025}' entry:='{"entryId":"letter-1","kind":"release","confirmed":true,"amountCents":1200000}'
cernanto call -n history-test solutions/lease-recovery/objection-history recordEntry key:='{"tenant":"Demo","site":"S-01","lease":"L-01","year":2025}' entry:='{"entryId":"credit-1","kind":"recovery","amountCents":600000}'
cernanto call -n history-test solutions/lease-recovery/objection-history getCase tenant=Demo site=S-01 lease=L-01 year:=2025
```

Repeat the credit. The outstanding amount should remain 600000 cents. Deploy the same provider in a second test namespace pointed at the same database and repeat only the lookup. It should return the same release and credit.

The other two pilot settings are independent.

```sh
cernanto deploy -n history-test solutions/connections/postgres-deductions solutions/connections/postgres-notices
cernanto config -n history-test solutions/customer-deductions/deduction-history default=solutions/connections/postgres-deductions
cernanto config -n history-test solutions/loan-notices/notice-history default=solutions/connections/postgres-notices
```

Before a cutover, reconcile and import the existing history, outstanding items and original operation references. A binding change alone does not transfer them. Keep the demo and pilot databases separate.

## Replay the deductions notebook with one change

Use a new test namespace with the demo company, the PostgreSQL agent and the deductions provider installed. Give the database a fresh test dataset. Keep the retailer, shipping, filing and credit systems simulated.

After installing the demo, select PostgreSQL in that pilot namespace with the following command. Run [the deductions notebook](../notebooks/solutions/customer-deductions.md) unchanged.

```sh
cernanto config solutions/customer-deductions/deduction-history default=solutions/connections/postgres-deductions
```

Run the whole story. The wrong destination should be refused. Both authorized submissions should show the same dispatch and receipt `ACK-17`. Compare the two lookups in the pilot namespace.

```sh
cernanto call solutions/customer-deductions/deduction-history getDeduction reference=SPRING-CLAIM
cernanto call solutions/customer-deductions/claim-register getDeduction reference=SPRING-CLAIM
```

In the verified local run the interface returned the case with 700000 cents outstanding. The simulated register returned no case. The credit and recovery agents used their original compiled packages throughout.
