# Solutions

Open [Solutions](notebooks/index.md) and choose a decision you make at work. For a first run, open [invoice A](notebooks/data/A.pdf) and [check the supplier’s bill](notebooks/supplier-invoices.md). No company account or model is required for the main cases.

## Local setup

In Cernanto, choose **default → Notebooks → 7 · Choose your next project → Try the solutions**. If the `solutions` namespace is already in use, change the name after `-n` before you run the clone cell. Run the cell once. Choose **Open the namespace solutions → Notebooks → Solutions**. If you chose a different name, open that namespace instead.

The first installation uses [simulated providers](workspace.json). The companies share some services. Clearing results leaves the company records and provider choices intact. Use a fresh copy for a replay. Keep live providers and sensitive documents out of the demo.

**Upgrading from 0.9.8?** The Solutions UI recognizes old bookmarks. In CLI commands, use the shorter notebook name, such as `returns` in place of `solutions/returns`. If you copied a notebook, update its file arguments from `notebooks/solutions/data/` to `notebooks/data/`. Agent IDs still start with `solutions/`.

## Choose a case

| Notebook                                                         | English source                            | Try a model                                                                       |
| ---------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------- |
| [Supplier invoices](notebooks/supplier-invoices.md)              | [Programs](supplier-invoices/)            | [Try a document](notebooks/supplier-invoices.md#try-your-own-document)            |
| [Sales orders](notebooks/sales-orders.md)                        | [Programs](sales-orders/)                 | [Try a document](notebooks/sales-orders.md#try-your-own-document)                 |
| [Returns and warranty](notebooks/returns.md)                     | [Programs](returns-and-warranty/)         | [Try a document](notebooks/returns.md#try-your-own-document)                      |
| [Contractor charges](notebooks/contractor-acceptance.md)         | [Programs](contractor-acceptance/)        | [Try a document](notebooks/contractor-acceptance.md#try-your-own-document)        |
| [Corporate actions](notebooks/corporate-actions.md)              | [Programs](corporate-actions/)            | [Try a document](notebooks/corporate-actions.md#try-your-own-document)            |
| [Loan servicing](notebooks/loan-notices.md)                      | [Programs](loan-notices/)                 | [Try a document](notebooks/loan-notices.md#try-your-own-document)                 |
| [Customer deductions](notebooks/customer-deductions.md)          | [Programs](customer-deductions/)          | [Try a document](notebooks/customer-deductions.md#try-your-own-document)          |
| [Lease recovery](notebooks/lease-recovery.md)                    | [Programs](lease-recovery/)               | [Try a document](notebooks/lease-recovery.md#try-your-own-document)               |
| [Network corrections](notebooks/provider-network-corrections.md) | [Programs](provider-network-corrections/) | [Try a document](notebooks/provider-network-corrections.md#try-your-own-document) |
| [Medical records](notebooks/medical-record-release.md)           | [Programs](medical-record-release/)       | [Try a document](notebooks/medical-record-release.md#try-your-own-document)       |
| [Campaign budgets](notebooks/campaign-optimization.md)           | [Programs](campaign-optimization/)        | [Try a document](notebooks/campaign-optimization.md#try-your-own-document)        |

## Add a case

Keep the agent sources in the case folder. Put the walkthrough beside `notebooks/index.md` and its sample inputs under `notebooks/data/`. Link to the page as `[My case](my-case.md)` and to a sample as `[Invoice](data/invoice.pdf)`. A cell uses the workspace path `--file invoice=notebooks/data/invoice.pdf`. Add the case to the index and the **Next** links.

## What a pilot needs

The simulation deliberately supplies a mistaken interpretation in some cases. The optional reader in each notebook runs a model on the same kind of input without switching providers. The three loop comparisons use the same policy and contract as the corresponding compiled module. None has a tool that can send, reserve, publish or pay.

Start with [one read-only interface](connections/BINDINGS.md) in a separate test workspace. Check a historical record and a duplicate. Keep writes simulated until the receiving system can enforce authorization and recover a receipt after a lost reply. A draft provider still needs its own account and verification.

- [Shared company records](shared/README.md) and [shop records](returns-and-warranty/simulation/README.md)
- [Provider status](connections/README.md), [deployment order](connections/DEPLOY.md) and [persistent histories](connections/HISTORY.md)
- [Campaign measurements](campaign-optimization/comparison/RESULTS.md) and [refund comparison results](returns-and-warranty/COMPARISONS.md)

The Git collection omits background workers and external providers. In a pilot, an intake worker waits for new documents and hands them to a desk. Preserve business references and reconcile outstanding work across version changes. Keep committed history in the company system.

| Solution            | First feed                                          | Second feed                                                     |
| ------------------- | --------------------------------------------------- | --------------------------------------------------------------- |
| Supplier invoices   | [Billing mail](supplier-invoices/intake.cern.md)    | [Bank movements](supplier-invoices/bank-intake.cern.md)         |
| Corporate actions   | [Issuer filings](corporate-actions/intake.cern.md)  | [Custodian notices](corporate-actions/custodian-intake.cern.md) |
| Customer deductions | [Retailer mail](customer-deductions/intake.cern.md) | [Applied payments](customer-deductions/payment-intake.cern.md)  |
| Loan notices        | [Lender notices](loan-notices/intake.cern.md)       | [Cash receipts](loan-notices/cash-intake.cern.md)               |
| Lease recovery      | [Statements](lease-recovery/intake.cern.md)         | [Ledger credits](lease-recovery/credit-intake.cern.md)          |
