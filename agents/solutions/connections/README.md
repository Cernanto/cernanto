# Change a provider and keep the caller

See [all interfaces, demo providers and alternatives](BINDINGS.md) to select a system for a pilot.

Start with a [file drop](../shared/file-intake.cern.md). The interface
says what may be read, which paths to refuse and what the tests must
prove. The [simulator](../shared/sample-files.cern.md) grants sample files.
The [SFTP agent](sftp.cern.md) names an npm package, its account and host
key checks. Both declare `Implements: solutions/shared/file-intake`.
Neither has to repeat the interface's function signatures.

## Try a company's own OpenAPI service

The [Acme connection](acme-purchasing.cern.md) and the
[demo purchasing agent](../shared/purchasing.cern.md) both implement
[Purchase evidence](../shared/purchase-evidence.cern.md). The connection
reads a small [local API](../local/purchasing.mjs) with invented orders.
Node serves the records on this machine without an external account.

With the CLI and local plane running, use the following from `agents/`
to repeat the comparison on the Solutions site.

```sh
node solutions/connections/check.mjs --acme
```

This starts the API on `127.0.0.1:18085`, deploys the two providers into
a temporary namespace, changes the interface default and compares the
complete PO-1043 record. It checks missing IDs, a fully billed delivery
and a credit that restores ten units while another five await release.
It removes its namespace and closes the API afterward.

To inspect the API alone, run `node solutions/local/purchasing.mjs` and
open [the OpenAPI document](http://127.0.0.1:18085/openapi.json).
The address in the agent source assumes the service and plane share
the same loopback network. Stop the server before running the check.

## Company operations

The [company providers](company/README.md) use the same interfaces as the simulations. The promotion reader was verified against an authenticated local endpoint. The other company operations are drafts for endpoints the customer supplies and verifies.

Three additional providers persist case histories in a customer-owned PostgreSQL database. These are separate from the read-only purchase export. Each delegates database access to the existing PostgreSQL agent. See [setup and proof](HISTORY.md).

| Agent                                              | Kind | Interface                                                             | Demo provider                                                   |
| -------------------------------------------------- | ---- | --------------------------------------------------------------------- | --------------------------------------------------------------- |
| [postgres-deductions](postgres-deductions.cern.md) | task | [Deduction history](../customer-deductions/deduction-history.cern.md) | [Claim register](../customer-deductions/claim-register.cern.md) |
| [postgres-notices](postgres-notices.cern.md)       | task | [Notice history](../loan-notices/notice-history.cern.md)              | [Notice register](../loan-notices/notice-register.cern.md)      |
| [postgres-objections](postgres-objections.cern.md) | task | [Objection history](../lease-recovery/objection-history.cern.md)      | [Lease cases](../lease-recovery/cases.cern.md)                  |

## Source drafts for individual deployment

Read the [API selection research](PROVIDERS.md) and the
[deployment sequence](DEPLOY.md) before compiling. The external providers still need their own accounts and live
verification. The stand-ins can be exercised independently. The optional connections reuse
[Gmail](../../examples/connections/google/gmail.cern.md),
[Slack](../../examples/connections/slack.cern.md) and
[Stripe](../../examples/connections/stripe.cern.md) from the examples.

| Agent                                                                                      | Kind   | Responsibility                 | What to check                                                |
| ------------------------------------------------------------------------------------------ | ------ | ------------------------------ | ------------------------------------------------------------ |
| [solutions/connections/gmail-intake](gmail-intake.cern.md)                                 | task   | Gmail intake and sent copies   | Message-ID, reply and file bytes on the existing login.      |
| [solutions/connections/corporate-action-files](corporate-action-files.cern.md)             | task   | Corporate action files         | Tell a linked cancellation from an acknowledgment.           |
| [solutions/connections/shift-import](shift-import.cern.md)                                 | task   | Signed operator shifts         | Find one crew in the approved CSV on the file drop.          |
| [solutions/connections/loan-files](loan-files.cern.md)                                     | task   | Loan import and booking export | Preserve the distinct references of equal repayments.        |
| [solutions/connections/edgar](edgar.cern.md)                                               | task   | SEC issuer filings             | Retrieve the exact document behind an accession.             |
| [solutions/connections/nppes](nppes.cern.md)                                               | task   | Public NPI registration        | Check the identifier and entity type.                        |
| [solutions/connections/plan-net](plan-net.cern.md)                                         | task   | Peak Health and HAP sites      | Report search capabilities independently for each directory. |
| [solutions/connections/business-central](business-central.cern.md)                         | task   | Business Central session       | Confine each account to a sandbox company.                   |
| [solutions/connections/business-central-purchases](business-central-purchases.cern.md)     | task   | Purchases and settlement       | Trace each allocation to a receipt.                          |
| [solutions/connections/business-central-receivables](business-central-receivables.cern.md) | task   | Invoice and promotion evidence | Identify applications and reversals.                         |
| [solutions/connections/business-central-sales](business-central-sales.cern.md)             | task   | Orders and shipments           | Reconcile units and packs after partial shipment.            |
| [solutions/connections/business-central-rent](business-central-rent.cern.md)               | task   | Lease entries                  | Separate sites, years and credit reversals.                  |
| [solutions/connections/business-central-posting](business-central-posting.cern.md)         | task   | Bills and fees                 | Require a single receipt allocation result.                  |
| [solutions/connections/business-central-credits](business-central-credits.cern.md)         | task   | Customer credits               | Require one allowance reservation and application.           |
| [solutions/connections/business-central-orders](business-central-orders.cern.md)           | task   | Wholesale commitments          | Hold a stale change after dispatch.                          |
| [solutions/connections/microsoft-graph](microsoft-graph.cern.md)                           | module | Delegated Graph login          | Check the requested work account.                            |
| [solutions/connections/outlook](outlook.cern.md)                                           | task   | Outlook mail                   | Read the same attachment after resuming.                     |
| [solutions/connections/teams](teams.cern.md)                                               | task   | Teams conversations            | Preserve the file and private audience of a reply.           |
| [solutions/connections/epic](epic.cern.md)                                                 | task   | Sandbox chart                  | Reject a note from a different encounter.                    |
| [solutions/connections/lob](lob.cern.md)                                                   | task   | Test letters and proof         | Distinguish a preview from delivery.                         |

[Solution 06](../returns-and-warranty/connections/README.md) owns the
Shopify, Salesforce, merchant refund and buyer notification providers.
Its simulation can run from a copy of that solution folder alone.

## Compare the providers

From `agents/`, [start the six test systems](../local/README.md).
Use a running development plane in the `local` context at
`http://127.0.0.1:7434`. The plane's agents must reach the same
loopback addresses as your shell.

```sh
node solutions/connections/check.mjs
```

The [check](check.mjs) creates a new namespace, deploys the sources and
supplies the generated local accounts to the providers through the CLI's
login prompts. It calls each interface first with its simulation and then
with each installed service. Expect eleven passes. Keep the printed
namespace to inspect the results. The last provider tested stays selected
in this namespace only.

| Agent                                              | Kind | Shared interface and simulator                                                                                                              | How it connects and what to check                                                                                               |
| -------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [solutions/connections/sftp](sftp.cern.md)         | task | [File intake](../shared/file-intake.cern.md) · [Sample files](../shared/sample-files.cern.md)                                               | `ssh2-sftp-client` reads all fourteen files byte for byte from SFTPGo and refuses a parent path.                                |
| [solutions/connections/fhir](fhir.cern.md)         | task | [Chart](../medical-record-release/chart.cern.md) · [Hospital records](../medical-record-release/records.cern.md)                            | FHIR R4 over HTTP retrieves two distinct summaries from HAPI. A document requested for the other visit fails.                   |
| [solutions/connections/fineract](fineract.cern.md) | task | [Servicing](../loan-notices/servicing.cern.md) · [Lender books](../loan-notices/loans.cern.md)                                              | `axios` reads the Fineract REST API. Find a $100 repayment and $900 remaining. An unrelated client cannot see the loan.         |
| [solutions/connections/openimis](openimis.cern.md) | task | [Claim history](../provider-network-corrections/claim-history.cern.md) · [Plan claims](../provider-network-corrections/plan-claims.cern.md) | `axios` reads the openIMIS FHIR API. Retrieve CID00001 by the returned id and check its three lines and total.                  |
| [solutions/connections/postgres](postgres.cern.md) | task | [Purchase evidence](../shared/purchase-evidence.cern.md) · [Acme purchasing](../shared/purchasing.cern.md)                                  | The existing [Postgres agent](../../examples/connections/postgres.cern.md) uses `pg`. Compare PO-1043 and GR-2202 with ERPNext. |
| [solutions/connections/erpnext](erpnext.cern.md)   | task | [Purchase evidence](../shared/purchase-evidence.cern.md) · [Acme purchasing](../shared/purchasing.cern.md)                                  | `frappe-js-sdk` reads a submitted order and receipt. Acme uses a CERN- prefix and supports unbilled goods here.                 |

## Read access and test accounts

The [servicing](../loan-notices/servicing.cern.md) and
[claim history](../provider-network-corrections/claim-history.cern.md)
interfaces are exercised directly by [the local comparison](check.mjs).
A borrower balance cannot authorize a syndicated booking, and the local
claim archive cannot authorize reprocessing. The [trial](../provider-network-corrections/trial.cern.md),
[grant evidence](../medical-record-release/grant-evidence.cern.md)
and [lease evidence](../lease-recovery/evidence.cern.md) interfaces
restrict readers to the evidence they need. Their [company providers](company/README.md) require the plan’s pricing engine, hospital access receipts and tenant’s approved records respectively. Granting
the entire stand-in would also give those readers write access.

## Try one call three times

Replace `NAMESPACE` with the printed name. Run this in the same local
context. Only the default provider changes.

```sh
for source in shared/purchasing connections/postgres connections/erpnext
do
  cernanto config -n NAMESPACE solutions/shared/purchase-evidence default=solutions/$source
  cernanto call -n NAMESPACE solutions/shared/purchase-evidence getOrderEvidence orderId=PO-1043 -q
done
```

Expect 60 units at 2,850 cents on GR-2202. Compare the revision, too.
It belongs to the system that answered. A revision from one system
cannot authorize a posting in another.

For a full desk call, [run record release with HAPI FHIR](../medical-record-release/README.md#try-the-desk-with-a-local-chart).
The other checks exercise read interfaces separately. Keep posting,
payment, loan correction, claim processing and delivery in the simulations.
A company system needs its own tested guarantees for those actions.
A borrower history does not supply a lender's reversal operation, and
a historical claim does not supply a trial price.

## Add a provider

Pick the smallest interface the service actually supports. Put common
behaviour and examples on that interface. In the provider, name it on
`Implements:`, grant the API client and credentials on `Uses:` and
describe the site's identifiers, units, access rules and missing data.
A standard HTTP API or an npm package is enough to start. Add tests for
the service's distinctive cases. Prove the same calls through the
interface before changing the default for a desk.

## Advertising campaigns

Start with the [notebook](../notebooks/solutions/campaign-optimization.md) or [local replay](../campaign-optimization/README.md#review-an-export). Both use synthetic inputs. The [interface table](BINDINGS.md#advertising-campaigns) pairs each implementation with its simulator.

A draft is English source for an adapter. It has no qualified package. Keep all live sends disabled. A compiled refusal is intentional for Meta budgets. Optional model calls require a separate opt-in. For the analyst, a signed evidence bundle and citations are the whole input. It cannot request extra data.

| Provider                                                   | Kind | Operation                     | Contract                                                          | Minimum setup                                          | Status                              |
| ---------------------------------------------------------- | ---- | ----------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------- |
| [campaign-analyst](campaign-analyst.cern.md)               | task | Review campaign evidence      | [note-analysis](../campaign-optimization/note-analysis.cern.md)   | Approved model · redacted case only                    | Packaged · model optional           |
| [creative-brief-writer](creative-brief-writer.cern.md)     | task | Write a creative experiment   | [brief-draft](../campaign-optimization/brief-draft.cern.md)       | Approved model · reviewed aggregate only               | Packaged · model optional           |
| [gemini-creative-tags](gemini-creative-tags.cern.md)       | job  | Gemini creative observations  | [tagging](../campaign-optimization/tagging.cern.md)               | Gemini · cleared media and restricted project          | Source draft                        |
| [google-budget-edits](google-budget-edits.cern.md)         | job  | Authorized Google Ads budget  | [budget-edit](../campaign-optimization/budget-edit.cern.md)       | Ads v25 · one test customer, OAuth and developer token | Source draft                        |
| [google-budgets](google-budgets.cern.md)                   | task | Google Ads daily budgets      | [budget-state](../campaign-optimization/budget-state.cern.md)     | Ads v25 · one test customer, OAuth and developer token | Source draft                        |
| [google-campaigns](google-campaigns.cern.md)               | task | Google Ads campaign status    | [campaign-state](../campaign-optimization/campaign-state.cern.md) | Ads v25 · one test customer, OAuth and developer token | Source draft                        |
| [google-keyword-bids](google-keyword-bids.cern.md)         | task | Google Ads keyword evidence   | [bid-state](../campaign-optimization/bid-state.cern.md)           | Ads v25 · one test customer, OAuth and developer token | Source draft                        |
| [google-keyword-edits](google-keyword-edits.cern.md)       | job  | Authorized Google Ads bid     | [bid-edit](../campaign-optimization/bid-edit.cern.md)             | Ads v25 · one test customer, OAuth and developer token | Source draft                        |
| [google-pauses](google-pauses.cern.md)                     | job  | Authorized Google Ads pause   | [pause](../campaign-optimization/pause.cern.md)                   | Ads v25 · one test customer, OAuth and developer token | Source draft                        |
| [google-performance](google-performance.cern.md)           | task | Google Ads performance        | [report-feed](../campaign-optimization/report-feed.cern.md)       | Ads v25 · one test customer, OAuth and developer token | Source draft                        |
| [meta-campaigns](meta-campaigns.cern.md)                   | task | Meta campaign status          | [campaign-state](../campaign-optimization/campaign-state.cern.md) | Pinned Graph version · one test account, scoped token  | Source draft                        |
| [meta-insights](meta-insights.cern.md)                     | task | Meta campaign insights        | [report-feed](../campaign-optimization/report-feed.cern.md)       | Pinned Graph version · one test account, scoped token  | Source draft                        |
| [meta-no-budget-edit](meta-no-budget-edit.cern.md)         | task | Unsupported Meta daily budget | [budget-edit](../campaign-optimization/budget-edit.cern.md)       | None                                                   | Packaged · denies operation         |
| [meta-no-budget](meta-no-budget.cern.md)                   | task | Unsupported Meta daily budget | [budget-state](../campaign-optimization/budget-state.cern.md)     | None                                                   | Packaged · denies operation         |
| [meta-pauses](meta-pauses.cern.md)                         | job  | Pause a Meta campaign         | [pause](../campaign-optimization/pause.cern.md)                   | Pinned Graph version · one test account, scoped token  | Source draft                        |
| [postgres-ad-journal](postgres-ad-journal.cern.md)         | task | Campaign change register      | [journal](../campaign-optimization/journal.cern.md)               | PostgreSQL 17 · one function role                      | Source draft                        |
| [postgres-audit-evidence](postgres-audit-evidence.cern.md) | task | Redacted audit cases          | [audit-evidence](../campaign-optimization/audit-evidence.cern.md) | PostgreSQL 17 · one function role                      | Source draft                        |
| [postgres-creative-feed](postgres-creative-feed.cern.md)   | task | Approved creative intervals   | [creative-feed](../campaign-optimization/creative-feed.cern.md)   | PostgreSQL 17 · one function role                      | Source draft                        |
| [postgres-creative-store](postgres-creative-store.cern.md) | task | Creative study approvals      | [creative-store](../campaign-optimization/creative-store.cern.md) | PostgreSQL 17 · one function role                      | Source draft                        |
| [postgres-experiments](postgres-experiments.cern.md)       | task | Policy study records          | [experiments](../campaign-optimization/experiments.cern.md)       | PostgreSQL 17 · one function role                      | Source draft                        |
| [postgres-market-context](postgres-market-context.cern.md) | task | Market export evidence        | [market-context](../campaign-optimization/market-context.cern.md) | PostgreSQL 17 · one function role                      | Source draft                        |
| [postgres-media-plan](postgres-media-plan.cern.md)         | task | Campaign instructions         | [work](../campaign-optimization/work.cern.md)                     | PostgreSQL 17 · one function role                      | Source draft                        |
| [postgres-performance](postgres-performance.cern.md)       | task | Certified campaign days       | [performance](../campaign-optimization/performance.cern.md)       | PostgreSQL 17 · one function role                      | Packaged · loopback read verified   |
| [postgres-report-store](postgres-report-store.cern.md)     | task | Campaign reporting store      | [report-store](../campaign-optimization/report-store.cern.md)     | PostgreSQL 17 · one function role                      | Packaged · loopback import verified |
| [slack-briefs](slack-briefs.cern.md)                       | job  | Slack creative publication    | [brief-delivery](../campaign-optimization/brief-delivery.cern.md) | Slack Web API · one private test channel               | Source draft                        |
| [slack-campaigns](slack-campaigns.cern.md)                 | job  | Slack campaign approvals      | [staff-notices](../campaign-optimization/staff-notices.cern.md)   | Slack Web API · one private test channel               | Source draft                        |
| [ticket-tailor](ticket-tailor.cern.md)                     | task | Ticket Tailor occurrence      | [availability](../campaign-optimization/availability.cern.md)     | Ticket Tailor v1 · read-only box office                | Source draft                        |

For the source projection and account boundaries see [deployment](DEPLOY.md#advertising-campaigns). The [database profile](campaign-sql/README.md) describes the two demonstrated substitutions, a read and an import, and their rollback.
