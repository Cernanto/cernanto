# Deploy one connection at a time

See the [provider table](BINDINGS.md) for the current package and draft list. Cloud providers need a verified test account before use. Run commands from `agents/` on the development plane. Keep
synthetic records and dedicated test accounts in the integration
namespace. Keep each [scripted walkthrough](../README.md) in its own
fresh namespace. The [provider research](PROVIDERS.md) explains the
service choices.

## Account checks

A compiled example by itself cannot establish that a test account has
the right permissions. Use the sequence below to verify Gmail, Slack and
Stripe with your test accounts. Check the target workspace, mailbox,
payment mode and webhook URL before sending any test request.
Keep account values out of issues and commits.

## First deployment

Start with the existing [Slack agent](https://github.com/Cernanto/cernanto/blob/main/agents/examples/notebooks/slack.md).
Choose a private test channel and replace `CHANNEL_ID` with its id.
Create the namespace once.

```sh
cernanto namespace create company-pilot
cernanto config -n company-pilot examples/connections/slack/tests chat=CHANNEL_ID
cernanto deploy -n company-pilot examples/connections/slack
```

The first call requiring an account can occur during deployment's
live tests or on a later call. Follow the prompt in your terminal or
the agent's **Settings → Auth** tab. For a pending Slack prompt in a
second terminal use `cernanto auth login -n company-pilot examples/connections/slack`.
Approve only the test workspace. Expect test posts and file uploads.
Check the thread, files and continuation in the private channel.

If the deployment needs a test setting, supply the nonsecret value
under the agent's `/tests` path and deploy that id again. If it fails,
keep the namespace, agent id, compile reference and first failure
message for diagnosis. Keep credentials, private URLs and record
contents out of chat, settings and Git. The [account guide](../../../docs/write/ACCOUNTS-AND-SIGN-INS.md)
explains how a login is associated with its agent in a namespace.

## How to use the list

Work through one row at a time, left to right within a row. Deploy
each listed id separately. Stop on a failed check. The compiler follows
the source grants, so the first deploy can include its dependencies.
Leave `--no-ask` off. The following is the pattern for the Gmail step.

```sh
cernanto deploy -n company-pilot examples/connections/google/gmail
cernanto contract -n company-pilot examples/connections/google/gmail
```

For each new interface, first deploy its simulated implementor in a
disposable simulation namespace. Confirm the ordinary walkthrough
still works. Use the generated interface contract to repeat a known
case with the real provider. Compare actual references, quantities
and outcomes. A service may have a different internal id.
Do not deploy a whole folder, start intake workers or connect unrelated
mailboxes during provider tests.

## Existing accounts

| Order | Agent id                                                    | Before the test                                                                                                                                                                                                                               | Evidence to check                                                                            |
| ----- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1     | `examples/connections/slack`                                | Private channel, bot membership, event callback and file permissions.                                                                                                                                                                         | One thread, original file bytes, no repeated post.                                           |
| 2     | `examples/connections/google/gmail`                         | [Google test project](https://github.com/Cernanto/cernanto/blob/main/agents/examples/notebooks/gmail.md) and a test inbox allowed to send to itself. The Google client owns sign-in.                                                          | Received and sent copies, thread, original Message-ID, attachment bytes.                     |
| 3     | `solutions/connections/gmail-intake`                        | Use the same Gmail login. The test sends synthetic mail to itself.                                                                                                                                                                            | Compare direct retrieval, batch resume and sent evidence.                                    |
| 4     | `examples/connections/stripe`                               | [Stripe sandbox](https://github.com/Cernanto/cernanto/blob/main/agents/examples/notebooks/stripe.md), restricted test key, disposable captured test PaymentIntent with synthetic `order_id` metadata. Set `payment` under this agent's tests. | Two minor units refunded per fresh test run, one through each refund operation.              |
| 5     | `solutions/returns-and-warranty/connections/stripe-refunds` | Set `payment` and matching `order` under this provider's tests. Allow at least two more cents per run.                                                                                                                                        | Two distinct refunds on one payment. A repeat retrieves one receipt. Confirm both in Stripe. |

After a successful deployment, bind a single interface in the pilot
and inspect it before running a desk. For example, after steps 2 and 3
the following settings use the same mailbox for all three purposes.

```sh
cernanto config -n company-pilot interfaces/email default=examples/connections/google/gmail
cernanto config -n company-pilot solutions/shared/incoming-mail default=solutions/connections/gmail-intake
cernanto config -n company-pilot solutions/shared/sent-mail default=solutions/connections/gmail-intake
cernanto config -n company-pilot interfaces/chat default=examples/connections/slack
```

Use the same named mailbox on read and send. Configure `staff-chat`
on the desk with the real conversation id. Set `approver-id` and
`escalation-id` for billing. A message address or display name
alone cannot establish customer or staff authority.

## Files and public reads

Short ids here and in the Business Central and additional accounts
tables start with `solutions/connections/`.
For example, run `cernanto deploy -n company-pilot solutions/connections/corporate-action-files`.
The settings in the test column belong under the full agent id plus
`/tests`. Site choices belong on the provider itself.

| Agent                    | Site or file                                                                                                                                                               | Test                                                                                                                                                                    |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `corporate-action-files` | Synthetic MT564, MT568 and MT567 messages with linked MT565 drafts.                                                                                                        | A cancellation acknowledgment leaves the earlier instruction unresolved. Never transmit the drafts.                                                                     |
| `shift-import`           | The sample file drop, then the local SFTP account.                                                                                                                         | Compare the same shift S-1. A sign-off field requires a trusted operator export.                                                                                        |
| `loan-files`             | The supplied loan and booking CSVs.                                                                                                                                        | Confirm the share on L-1, preserve references in the export and leave booking with the lender.                                                                          |
| `edgar`                  | Set `organization` and `contact` for SEC fair access.                                                                                                                      | Set `cik` to a public issuer. Confirm an accession and its original document. Automated event intake needs an approved mapping and alert feed.                          |
| `nppes`                  | Public registry.                                                                                                                                                           | Set `npi` to a published organization identifier. Validate the registration and reject an invalid check digit.                                                          |
| `plan-net`               | Select `directory=peak` for [Peak Health](https://medicare.peakhealth.org/interoperability/) or `directory=hap` for [HAP](https://developer.hap.org/providerdirectoryapi). | Set `group` to an organization from that directory. Run the same search against each site with its own group. Record supported resources, missing dates and pagination. |

## Returns and refunds

Continue with the [solution 06 connection guide](../returns-and-warranty/connections/README.md).
Use the ids under `solutions/returns-and-warranty/connections/` for
Shopify, Salesforce, merchant refunds and notifications. These providers
belong to the returns workspace.

## Business Central

Use a sandbox company and separate Entra application identities with
read and posting permissions. Select the extension and field mappings
with the company administrator. Use a disposable test company for
writes. Missing data or unsupported guarantees should produce an
explicit hold or refusal. A refusal does not qualify a posting operation.

| Agent                          | Solutions      | Test data and acceptance                                                                              |
| ------------------------------ | -------------- | ----------------------------------------------------------------------------------------------------- |
| `business-central`             | Shared session | Verify tenant, environment and company id. Refuse another company's continuation.                     |
| `business-central-purchases`   | 02, 04         | Set `supplier`, `order`, `bill`. Compare split receipts, prior allocations and partial settlement.    |
| `business-central-receivables` | 05             | Set `invoice`. Check paid and open balances, shipment links and unmapped promotion evidence.          |
| `business-central-sales`       | 05, 08         | Set `order`. Reconcile ordered packs and shipped units.                                               |
| `business-central-rent`        | 10             | Set `landlord`, `site`, `lease` and `year`. Check two sites and a reversal.                           |
| `business-central-posting`     | 02             | Review lookup and fee export first. Qualify concurrent receipt allocation and direct fees separately. |
| `business-central-credits`     | 05             | Verify a credit application and the site's joint allowance reservation.                               |
| `business-central-orders`      | 08             | Set `buyer` and `order`. Test a competing shipment, order replay and stock reservation.               |

The final three write tests require `allow-writes` and the specific
company operations described in their sources. Never mix revision
tokens or accounting references from different companies.

## Additional accounts

| Agent             | Environment                                                      | Check                                                                                                                                             |
| ----------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `microsoft-graph` | Test tenant and public client app for delegated browser sign-in. | Confirm the signed-in user and requested audience.                                                                                                |
| `outlook`         | Licensed test mailbox and reachable callback.                    | Test self-mail, reply files, Inbox changes and the confirmed sent item. Bind email, incoming mail and sent evidence together.                     |
| `teams`           | Test team and private channel with authorized file storage.      | Set `team` and `channel`. Verify file bytes, membership and thread resume.                                                                        |
| `epic`            | Registered nonproduction SMART app and synthetic chart.          | Set `patient`, `visit` and `document` from that sandbox. Check a mismatched encounter. Hospital authorization and portal release remain separate. |
| `lob`             | Lob test key only.                                               | Render a synthetic US letter and retrieve its proof twice. A preview and test tracking never establish physical delivery.                         |

## Provider readiness

The six product connections in the [local comparison](README.md#compare-the-providers) have verified packages. The three PostgreSQL history providers also ran against a separate disposable database. A second namespace read the same case records. The promotion reader was verified against a local test endpoint, which establishes protocol compatibility only. No customer tenant has been verified by those checks.

## Private company operations

Each operation below has a demo provider behind its own interface. For the company side, choose an existing API provider, implement the same interface with the company’s own SDK or work with the system owner on a [private endpoint](company/README.md). Use [PostgreSQL](HISTORY.md) for the three durable registers if it suits the company. Each database must start from reconciled records.

## Binding checklist

Inspect each provider's `Implements:` line. Use the listed interface as
the setting owner. Select the full provider id as the default. Run
`cernanto contract` on the interface and submit a known case by
interface id. For example, once both payment agents are deployed in
the merchant test namespace, choose the merchant provider.

```sh
cernanto config -n company-pilot solutions/returns-and-warranty/interfaces/refund-operations default=solutions/returns-and-warranty/connections/stripe-refunds
cernanto contract -n company-pilot solutions/returns-and-warranty/interfaces/refund-operations
```

For a simulation comparison, use a separate namespace and select
`solutions/returns-and-warranty/simulation/payments` on that same interface. A provider switch
does not transfer identity, earlier operations, approval or receipts.
Never change the route of an in-progress refund.

| Desk | Bind together                                                                              | What stays outside the provider                                    |
| ---- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| 01   | Chart and the authorized patient context                                                   | Permission, withdrawal and portal delivery                         |
| 02   | Purchase and settlement evidence, receipt posting and fee journal for one company          | Approval identities and the bank feed                              |
| 03   | Issuer filings and a validated event mapping                                               | Position authority and custodian acceptance                        |
| 04   | Purchase evidence and signed shifts for the same site                                      | Gate records and conditional work acceptance                       |
| 05   | Order history, delivery evidence, balances and credit posting                              | Promotion terms, signing authority and dispute filing              |
| 06   | Customer cases and arrivals, retail history, deliveries, returns and a single refund route | Verified buyer session and merchant reservation authority          |
| 07   | Lender records and independent bank evidence                                               | Approval to book or reverse                                        |
| 08   | Order history, delivery evidence, commitments and sent mail                                | Authenticated buyer, price terms and warehouse guarantees          |
| 09   | Registration and public directory                                                          | Private participation, trial prices and claim release              |
| 10   | Rent entries and carrier proof                                                             | Lease interpretation, conditional dispatch and real delivery proof |

## Finish each pilot

Keep the compiled package that belongs to each successful source.
A changed source can still have its previous package beside it until
the next successful deploy. Check both in together after verification.
Use the service's own records to check any visible effect before
retrying a failed test. For 01, 03, 04, 05, 07, 09 and 10 the hospital,
custodian, operator, supplier, lender, plan or tenant still owns the
final controlled action. For 02 and 08 verify the selected company's
commit guarantees. For 06 verify the original charge and the merchant's
cross-channel remedy reservation.

## Advertising campaigns

Use one isolated installation with one namespace per pilot. Only its trusted operator has a plane token. A namespace is an organizational unit. It cannot restrict the operator's authority. Expose approved business inputs through the company service. Never expose the plane, compiler, configuration calls or dispatch permissions to staff, analysts or web clients.

1. Begin with the [shadow read](campaign-sql/README.md). For any other pilot, project only the approved callers, contracts, modules and named provider sources into an empty workspace. Omit rehearsal, readers with scripted answers, sample data, shared controls, every simulator and all other adapters. Leave intake and optional jobs out until qualified. Give each connection its own account. Keep tokens in the plane's credential store and out of source, logs and reports.
2. Verify the exact deployed packages, runtime identities, account, zone, currency, scope and provider defaults. Compare read-only periods and a frozen decision. Reject a default change during a review. Google reporting needs read-only permissions and the customer-approved conversion action. Meta supports reporting and a scoped pause draft. Use no shared or inferred budget. Treat uncertain ticket inventory as a hold.
3. Keep the register frozen. A database owner installs the schema, which creates one role for each kind of caller. Give each connection a login of its own in the one role it needs. The company's ticket ledger imports its own order counts. The importer stages only costs, and the register certifies a report from both. Only the plan's administrator signs the maturity calendar, admits a pool and releases sending. Restrict Slack reads to the approved workspace, channel, parent and actor roster. A posting job cannot approve its own message. Resume from durable timestamps, fetching a fresh page when a cursor expires.
4. Before granting any live scope, require the provider test account, denied-path checks, correction and expiry races, response-loss and sender-interruption tests with independent request counts. Record the operation-specific sign-off. Keep transactions closed during network calls. A timeout leaves exposure held until reconciliation with the sender disabled. Never replay a write to repair a missing answer.
5. To roll back, freeze new admissions, disable outbound jobs, reconcile existing attempts, stop intake, then restore the last reviewed bindings and packages. No account or history is transferred by changing a default. Remove temporary roles and credentials.

The [current matrix](README.md#advertising-campaigns) is the limit of the delivered evidence. No live advertising operation is authorized by this guide.
