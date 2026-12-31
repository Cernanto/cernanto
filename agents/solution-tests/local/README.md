# Local services for solution testing

Run these commands from the `agents/` workspace with Node 26, the
`docker` CLI with Compose v2 or later, and OpenSSH (`sftp` and
`ssh-keygen`). Use a local context such as OrbStack on macOS.
The service checks run without a Cernanto plane. All records are synthetic.
Keep company data and credentials out of these systems.

```sh
node solution-tests/local/services.mjs up
node solution-tests/local/apps.mjs up
```

Each command starts one independent Compose project, creates missing
sample records and checks the reader accounts. The first starts
PostgreSQL, SFTPGo and HAPI FHIR (`cernanto-solutions-local`).
The second starts ERPNext, Apache Fineract and openIMIS
(`cernanto-solution-apps`). Allow several minutes for databases and
first-time migrations. The openIMIS images use Linux amd64 and need
emulation on Apple silicon.

After both commands succeed, [compare the providers](../../solutions/connections/README.md)
on a local plane. Starting the services alone never changes a walkthrough.

| Command                                                                                         | What it does                                                                             |
| ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `node solution-tests/local/services.mjs check`                                                  | Verify database access, file bytes and the two visits without seeding.                   |
| `node solution-tests/local/apps.mjs check`                                                      | Verify the three application accounts and their sample data.                             |
| `node solution-tests/local/services.mjs status` and `node solution-tests/local/apps.mjs status` | Show local addresses and running services. Initialization jobs should exit successfully. |
| `node solution-tests/local/services.mjs stop` and `node solution-tests/local/apps.mjs stop`     | Stop the respective projects, retaining their data for the next `up`.                    |

## Local addresses

| Service         | Local address                                               | What to inspect                                                                         |
| --------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| PostgreSQL      | `127.0.0.1:15432`                                           | Twelve sample tables and one export revision                                            |
| SFTPGo          | `intake@127.0.0.1:12222`                                    | Fourteen read-only files, including invoices A and H and three bank statements          |
| HAPI FHIR R4    | [Capability statement](http://127.0.0.1:8090/fhir/metadata) | Patient PT-001, June and July visits, two distinct discharge PDFs and consent AUTH-001  |
| ERPNext         | [Acme site](http://127.0.0.1:18080)                         | Submitted purchase order CERN-PO-1043, receipt CERN-GR-2202 and sales order CERN-SO-170 |
| Apache Fineract | `http://127.0.0.1:18081/fineract-provider/api/v1`           | Tenant default, client CERN-CLIENT-1, loan CERN-LOAN-1 and a repayment                  |
| openIMIS        | [FHIR API](http://127.0.0.1:18083/api/api_fhir_r4/)         | Claims and insurance plans from the distributed sample database                         |

All published ports bind to IPv4 loopback. The HAPI server has no login.
These are local test installations. Fineract and openIMIS run as API
services. The agents do not require a web interface.

## PostgreSQL

Open a SQL prompt with the same account intended for the
[Postgres agent](https://github.com/Cernanto/cernanto/blob/main/agents/examples/notebooks/postgres.md).

```sh
node solution-tests/local/services.mjs sql
```

The database is `solutions` and the login is `solution_agent`. It can read
the `demo` schema and create tables in its own schema for transaction
tests. HAPI uses a separate database and login. The purchase export has
no event dates, so it uses the import time in `demo.snapshot` for undated
entries. Only released credits return units to the available balance.

```sql
SELECT r.po, r.receipt, r.quantity, o.price_cents, r.quantity * o.price_cents AS total_cents
FROM demo.receipts r JOIN demo.purchase_orders o USING (po, line)
WHERE r.receipt = 'GR-2202' AND o.entity = 'Acme';
```

Expect 60 units of PO-1043 at 2,850 cents each, or €1,710. Compare
with [invoice A](../../solutions/supplier-invoices/samples/A.pdf). Use `\dt demo.*`
to list the other tables and `\q` to leave the prompt.

## SFTPGo

The server accepts the local intake key. Its administrative web interface
is disabled. To inspect the files using a pinned host key, run

```sh
state="$HOME/.local/share/cernanto/solution-services"
sftp -F /dev/null -P 12222 -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes \
  -o UserKnownHostsFile="$state/known_hosts" -i "$state/intake" intake@127.0.0.1
```

In the SFTP prompt, try `ls /supplier-invoices/samples` and
`ls /shared/examples`. The check downloads all fourteen files,
compares the bytes with the [original sample list](files.mjs), and
confirms that an attempted upload is denied.

To simulate an arrival, place a new synthetic file in the corresponding
folder under `$state/incoming` on the host. The SFTP client can read it
without permission to change it. The supplied files keep their original
paths on later runs.

## HAPI FHIR

Open the [two encounters](http://127.0.0.1:8090/fhir/Encounter?patient=PT-001)
and [consent](http://127.0.0.1:8090/fhir/Consent/AUTH-001). Compare the
[June document](http://127.0.0.1:8090/fhir/DocumentReference/PT-001-1-DS)
and [July document](http://127.0.0.1:8090/fhir/DocumentReference/PT-001-2-DS).
The encounter year is set at first initialization. The check follows each
document's Binary reference and compares the returned PDF with the matching
file in the simulated chart. This exercises reads only. A hospital must
separately establish release permissions.

## ERPNext, Fineract and openIMIS

[ERPNext setup](seed-erpnext.py) creates Acme and a reader with a token.
The site stores amounts in euros. Compare the receipt price of €28.50
with the 2,850 cents from the purchase interface.

[Fineract setup](seed-fineract.mjs) initializes the isolated tenant,
changes its bootstrap password and creates a separate reader.
It disburses $1,000 and records one $100 repayment on the synthetic
client. Repeating setup checks the outstanding $900.

[openIMIS setup](seed-openimis.py) gives the local reader claim and
plan view rights on the sample districts. The claim history is a
separate example from the provider correction workflow. The record id
can differ from the business reference.

## Local data

The private directory `~/.local/share/cernanto/solution-services/` holds
the intake key, server identity, sample files and generated passwords.
The application passwords are in `apps.env`, the ERPNext reader
token in `erp.json` and the database reader password in `postgres-agent`.
Keep this directory private and outside Git. Retain it with the named
volumes. The [login helper](accounts.mjs) selects only the local test
accounts. Never use these credentials on another plane.
