# Company simulations

Open **Notebooks → Welcome** in the default namespace and go to **Try the solutions**. The clone cell uses the public `solutions` branch when available. Choose the new namespace, open [Solutions](notebooks/index.md) and try [Mira's refund](notebooks/solutions/returns.md) or [the coffee invoices](notebooks/solutions/supplier-invoices.md). Every story uses synthetic data and a scripted reader. No model key or business login is required.

Give the simulation its own namespace. A fresh installation selects the simulated systems once. The notebooks preserve the selected providers, including any you changed. Keep pilots in another namespace. Each notebook asks you to check a company record after a decision. You can run the eleven different stories in the same copy. To replay one from the beginning, start a fresh copy.

## Local setup

For a local campaign comparison you need two precompiled agents and the sample data. Both are in this checkout. From the `agents/` folder [run the local trial](notebooks/solutions/data/campaign-local.md). Keep inputs and reports outside Git.

For the full simulated workspace follow the steps below.

You can try all eleven from a checkout before the public branch is available. From the `agents/` folder with a local plane running, make a disposable workspace. These commands use `rsync` on macOS or Linux to leave out external connections, ordinary readers and background workers. The `file-intake` and `request-intake` interfaces stay in the workspace. The notebooks go at its root, beside the agents and their packages.

```sh
company=$(mktemp -d)
rsync -a --exclude=connections --exclude=local --exclude=notebooks --include='/solutions/campaign-optimization/evaluate.mjs' --exclude='*.mjs' \
  --include='file-intake.cern*' --include='request-intake.cern*' --exclude='*intake.cern*' --exclude='advice-worker.cern*' --exclude='reader.cern*' \
  interfaces solutions "$company/"
cp solutions/workspace.json "$company/cernanto.json"
cp -R solutions/notebooks "$company/"
cd "$company"
git init -b main
git add cernanto.json interfaces solutions notebooks
git -c user.name="Local Demo" -c user.email=demo@example.com commit -m "Install the solution workspace"
cernanto git clone "$PWD" --branch main --follow -n solutions
```

Choose a new namespace name in the clone command if `solutions` already exists. Open **Notebooks → Solutions** in that namespace. The install uses the supplied packages. The [workspace marker](workspace.json) supplies the initial providers. The ordinary `agents/` workspace has its own marker and keeps its own choices. In a terminal, run notebook commands from the temporary workspace with `-n solutions`. Use a release with workspace defaults support. Before running the first case, `cernanto config -n solutions solutions/shared/purchase-evidence default` should show `solutions/shared/purchasing`. Return to `agents/` for the development checks below.

## From simulation to a pilot

Use the [interface and provider table](connections/BINDINGS.md) to look up the demo agent, packaged alternatives and drafts for each capability. The workspace declares all business and reader interfaces. A full deploy or clone selects those providers in an empty namespace. The agent and the notebook both use the interface. A direct call to a stand-in is how the visitor plays a customer, changes simulated evidence or inspects the private outbox. The receiving systems keep the records you can inspect directly.

A desk can grant an interface and still call its own policy and calculation agents directly. The provider owns access to the external system. Only the simulation and its tests need controls such as losing a reply. An absent binding stops the operation. A real connection failure never selects a simulated provider.

Start with one read-only interface in a **separate** test namespace. Compare one record with the original system and keep every write simulated. The [deployment sequence](connections/DEPLOY.md) and [API choices](connections/PROVIDERS.md) cover the optional service agents. Cloud drafts need individual verification.

For persistent records, try [the PostgreSQL history providers](connections/HISTORY.md). For a company-owned authority, check the [private service contract](connections/company/README.md) with the team responsible for the system. A draft alone cannot supply a missing transaction, login or business approval.

Try the [six local connections](connections/README.md) to see one call against a simulation and an installed service. [Start the test systems](local/README.md) separately. The [refund desk](returns-and-warranty/README.md) has [its own connections](returns-and-warranty/connections/README.md).

## Choose a notebook

| Solution                                                                                                        | Decision to inspect                                                                                       |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [01 · Medical record release](notebooks/solutions/medical-record-release.md)                                    | A June letter read as July, followed by an extra document the requester declines.                         |
| [02 · Supplier invoices and their settlement](notebooks/solutions/supplier-invoices.md)                         | A €1,710 invoice read as €855, and a real €855 partial charge.                                            |
| [03 · Corporate actions: an election that changes after it was sent](notebooks/solutions/corporate-actions.md)  | Receipt of a cancellation while the old instruction is still active.                                      |
| [04 · Industrial contractor charges and work acceptance](notebooks/solutions/contractor-acceptance.md)          | Two equally priced approvals for different crews.                                                         |
| [05 · Business customer deductions and billing disputes](notebooks/solutions/customer-deductions.md)            | One unnamed promotion and two possible allowances.                                                        |
| [06 · Returns, refunds and warranty for a customer](notebooks/solutions/returns.md)                             | Two returns, a missing payment response and an expired retry key.                                         |
| [07 · Loan notices](notebooks/solutions/loan-notices.md)                                                        | Two corrections that balance to the same total but reverse different entries.                             |
| [08 · Sales order processing, confirmation and changes](notebooks/solutions/sales-orders.md)                    | Two valid pack sizes and a requested total below the shipped quantity.                                    |
| [09 · Provider network corrections and claim reprocessing](notebooks/solutions/provider-network-corrections.md) | One physician at two clinics and a partial batch of claim receipts.                                       |
| [10 · Commercial lease overcharges and dispute recovery](notebooks/solutions/lease-recovery.md)                 | A repair classified as a replacement and a missing delivery signature.                                    |
| [11 · Advertising campaigns](notebooks/solutions/campaign-optimization.md)                                      | Two rules increase 200 settings apiece. Change one cent and follow the allocation into the compiled code. |

## Try a file

Open **Try your own document** in the corresponding solution folder’s README. Each
one includes a download, the field to attach it to in the UI, a CLI
example and one change to test. Start with [the invoice PDF](supplier-invoices/README.md#try-your-own-document),
[three copies of a bank transaction](supplier-invoices/README.md#compare-three-bank-files)
or [two attachments on a staff post](shared/README.md#attach-a-file-to-a-staff-conversation).
Use synthetic files only. A configured model can receive the contents
of a document when the ordinary reader needs language judgment.

## Run your own case

For terminal regression checks from an `agents/` checkout, use Node 26. Use `--prepare` with any story number to load the simulated systems and
bind the scripted reader without submitting a case. Add `--ordinary` to
use that solution's ordinary reader on the same records. Each command
prints a fresh namespace. Use a separate namespace for each reading.

```sh
node solutions/play.mjs 08 --prepare
node solutions/play.mjs 08 --prepare --ordinary
```

For example, replace `NAMESPACE` below with one printed name. Submit a
realistic order, inspect the reservation and open the decision trace.
Repeat in the other namespace with exactly the same order. Try changing
the pack size without changing its printed total.

```sh
cernanto call -n NAMESPACE solutions/sales-orders/desk handleSubmission submission=WEB-3 session=session-1 --file document=solutions/sales-orders/samples/WEB-3.txt -q
cernanto call -n NAMESPACE solutions/shared/sales findOrders sessionToken=session-1 purchaseNumber=WEB-3 -q
cernanto trace -n NAMESPACE solutions/sales-orders/desk
```

The scripted order is stored under `WEB-3`. For a different order,
use the PO returned in the desk's answer. A held order has no reservation.

The [controls service](shared/controls.cern.md) can stage a change, hold
an operation and show which events were applied. The [notebooks](notebooks/index.md) show the individual calls. The automated checks also cover races, repeat deliveries and worker intake.
The [inspection example](returns-and-warranty/README.md#wait-for-an-inspection)
shows how two people can operate the same demo from separate terminals.

## Read the agents as examples

Start with a decision and follow its evidence. In the refund story,
the [reader](returns-and-warranty/reader.cern.md) identifies the kind
of request and quotes the customer's words. The [authority rule](returns-and-warranty/authorization.cern.md)
belongs in one module because both [Care](returns-and-warranty/care.cern.md)
and [Returns](returns-and-warranty/returns.cern.md) need it. Only
Returns can reserve a unit or request a payment. To change the wording
a buyer must confirm, edit the rule once and try the same conversation.

For a second example, follow the [supplier credit](supplier-invoices/credit.cern.md)
from the original letter to the [allocation](supplier-invoices/entry.cern.md).
The first decision explains the evidence for a reduction. The second
owns the posting and its recovery. Change a sample in a disposable
copy and inspect the receiving ledger even when the desk sounds certain.

A test can grant the simulated provider that owns the evidence.
Compare the [medical desk's tests](medical-record-release/desk.cern.md#tests)
with the [refund interface tests](returns-and-warranty/interfaces/refund-operations.cern.md#tests).
The first check the recipient's mailbox. The second describe obligations
every refund provider shares. See [Writing agents](../../docs/WRITING-AGENTS.md)
for the general rules.

## Try continuous intake

Use `node solutions/play.mjs 04 --prepare --intake` to deploy the
simulated systems and bind their interfaces before starting the
contractor intake worker. Substitute any other story number to start
its intake workers. Add `--ordinary` when the plane has model access. Use the
printed trace commands to inspect the next handoff. A worker may also
pick up waiting records from the initial dataset.

For worker checks, keep each story in its own namespace. These terminal checks install a subset of the agents and set its bindings explicitly. A complete demo installation leaves workers out so the visitor can take each step.
The [lease example](lease-recovery/README.md#follow-a-statement)
shows how to submit a change to a running worker.

## Test an edit against fresh company records

A deployment tests the edited agent against the providers in its namespace.
A refund, approval or reservation can outlive a test. Use a new company
for each independent test run. From `agents/`, prepare only the simulated
providers, then use the printed namespace in place of `NAMESPACE`.

```sh
node solutions/play.mjs 06 --prepare --providers-only
cernanto deploy -n NAMESPACE solutions/returns-and-warranty/care
```

This binds the scripted reader and company systems before the desk
is compiled. It starts no intake workers and never clears the company
you were inspecting. Repeat both commands after the next edit, with
the new name. To exercise a duplicate, stay in the same namespace
and repeat the original message. Run the walkthrough in another fresh
company so a test payment cannot spend the buyer's balance in the story.

A fresh invoice company works the same way. Use
`node solutions/play.mjs 02 --prepare --providers-only`, then run
`cernanto deploy -n NAMESPACE solutions/supplier-invoices/desk`.
The first delivery of H consumes 30 of 60 units. Its second delivery
must show the first receipt. A duplicate on the very first delivery
means the test has no proof that the desk posted anything.

For a mock with a specific purpose, see the [notice desk](lease-recovery/notice.cern.md#tests).
Its test supplies the same failed dispatch reply with different receipt
evidence. The case history and carrier stay live. The walkthrough
uses the simulated lease system and checks the actual letter.

## How the examples run

The terminal checks deploy from a temporary copy. They never write compiled
packages back into the source folder. If you edit an agent, deploy it
explicitly in your own workspace to keep the compiled package. The
verification run below fails if a package has to be compiled.

The standalone workspace selects each stand-in in `cernanto.json`.
A missing binding stops the operation. Never use a sample confirmation to
settle an uncertain action in another system.

Each intake worker follows one feed. A mailbox can wait for new mail
while a separate worker handles bank statements. When a message arrives,
the worker waits for the desk to accept the case, then listens for the
next message. The desk can keep working on the first case for days.

Within one version the plane journals accepted handoffs and wait
positions for replay after a crash. A new version needs a starting
position and reconciliation of previous handoffs. These examples
do not keep a business checkpoint across versions.

The deduction register, lease cases and loan notice register are
simulated company systems. A new version starts with the supplied
records. Before replacing them in a pilot, make the company database
responsible for the history, unique business references and version
checks. Resume from its last accepted positions or replay an overlapping
window and reconcile the receipts before enabling writes.

| Solution            | First feed                                          | Second feed                                                     |
| ------------------- | --------------------------------------------------- | --------------------------------------------------------------- |
| Supplier invoices   | [Billing mail](supplier-invoices/intake.cern.md)    | [Bank movements](supplier-invoices/bank-intake.cern.md)         |
| Corporate actions   | [Issuer filings](corporate-actions/intake.cern.md)  | [Custodian notices](corporate-actions/custodian-intake.cern.md) |
| Customer deductions | [Retailer mail](customer-deductions/intake.cern.md) | [Applied payments](customer-deductions/payment-intake.cern.md)  |
| Loan notices        | [Lender notices](loan-notices/intake.cern.md)       | [Cash receipts](loan-notices/cash-intake.cern.md)               |
| Lease recovery      | [Statements](lease-recovery/intake.cern.md)         | [Ledger credits](lease-recovery/credit-intake.cern.md)          |

## Verify the walkthroughs

The terminal suite checks the agents and additional timing cases. It does not drive the notebook UI.

Run `node solutions/play.mjs --verify 06 08` for the refund and sales
stories, including their timing variants. Leave the numbers off for
all eleven. The check runs sequentially, prints each namespace and duration,
and exits unsuccessfully if any walkthrough fails. A full run creates
19 disposable namespaces. Verification removes
the namespaces it created, including failed trials. Pass `--keep` to
retain them for investigation. Individual interactive runs stay available
until you remove their printed namespace.

The scripted checks compare the decision with the actual messages,
receipts and records in the simulated systems. They test selected cases.
Only the [refund comparison](returns-and-warranty/README.md#compare-decisions)
includes separate rules and model clients. Count the entire sequence
as one trial. Ordinary mode adds a conversational status inquiry.

## How to explore

The terminal checks create fresh namespaces and print their names. The notebooks use the namespace you select. The
[demo launcher](demo.mjs) and the [independent returns launcher](returns-and-warranty/workspace.mjs)
use the public CLI to stage simulated providers and exclude external
services. Keep the namespace
while investigating the outcome. Repeat in a new one to reset the
records. Each namespace keeps its own in-memory company history.
When finished, `cernanto namespace delete NAMESPACE` removes all agents
and settings in that copy. Use only the disposable name printed for that run.

Use `cernanto calls -n NAMESPACE` to find the call that made the decision.
Inspect its trace and the [simulated system](shared/README.md) that owns
the result. Use the individual README to change one business rule in
a separate copy. Retain the original evidence for comparison.

**Reading errors are injected deliberately.** A scripted reading tests the
desk's safeguards. An ordinary language run measures what the reader
actually understood. Score both the mistakes and the valid work completed.
Check the receiving system before attributing a refusal to the desk.

These examples are for a disposable development plane. Keep real accounts
and company records separate. The real-system sections describe the future
integration boundary and the tests needed before an action can be enabled.
