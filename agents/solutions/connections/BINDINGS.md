# Change one system at a time

The demo uses a separate namespace. The first installation in an empty namespace selects providers from [the workspace marker](../workspace.json). A missing binding fails the call. There is no automatic switch to a simulation when a company system is unavailable.

The table lists each interface once. Links open agent sources. The first two sections cover contracts shared by several solutions. A provider can implement multiple interfaces, and a single interface can have multiple providers. The ten scripted readers are paired with ordinary readers.

- **Demo** is the provider selected at installation. The desk has no access to its simulation controls.
- **Packaged** means the implementation has a compiled package. Use the [test account guide](DEPLOY.md) to verify live accounts before use. The ordinary readers require model access.
- **Draft** means a source awaits compilation and account verification. A [company draft](company/README.md) also needs an organization-operated service. Having a compatible interface does not supply that service.

Read an order before switching a write. For a test namespace that already holds the demo and a verified ERPNext account, these commands leave bill posting simulated.

```sh
cernanto config -n pilot solutions/shared/purchase-evidence
cernanto config -n pilot solutions/shared/purchase-evidence default=solutions/connections/erpnext
cernanto call -n pilot solutions/shared/purchase-evidence getOrderEvidence orderId=PO-1043 -q
cernanto config -n pilot solutions/shared/purchase-evidence default=solutions/shared/purchasing
```

Finish open work on the original system before changing providers. A setting cannot move records, subscriptions, pending approvals or payments. Run an entire notebook only against a disposable company. A notebook preserves whatever is selected, including a real provider. To return to the simulation, explicitly select the demo provider or create a fresh namespace.

## Mail and chat

| Interface                               | Demo                             | Packaged                                                          | Draft                      |
| --------------------------------------- | -------------------------------- | ----------------------------------------------------------------- | -------------------------- |
| [chat](../../interfaces/chat.cern.md)   | [chat](../shared/chat.cern.md)   | [examples/slack](../../examples/connections/slack.cern.md)        | [teams](teams.cern.md)     |
| [email](../../interfaces/email.cern.md) | [inbox](../shared/inbox.cern.md) | [examples/gmail](../../examples/connections/google/gmail.cern.md) | [outlook](outlook.cern.md) |

## Shared company records

| Interface                                                    | Demo                                           | Packaged                                                                                             | Draft                                                                                                                        |
| ------------------------------------------------------------ | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| [bank-feed](../shared/bank-feed.cern.md)                     | [bank](../shared/bank.cern.md)                 | —                                                                                                    | [company/payables-bank](company/payables-bank.cern.md)                                                                       |
| [bill-posting](../shared/bill-posting.cern.md)               | [purchasing](../shared/purchasing.cern.md)     | —                                                                                                    | [business-central-posting](business-central-posting.cern.md), [company/supplier-posting](company/supplier-posting.cern.md)   |
| [delivery-evidence](../shared/delivery-evidence.cern.md)     | [deliveries](../shared/deliveries.cern.md)     | —                                                                                                    | [business-central-sales](business-central-sales.cern.md)                                                                     |
| [fee-journal](../shared/fee-journal.cern.md)                 | [ledger](../shared/ledger.cern.md)             | —                                                                                                    | [business-central-posting](business-central-posting.cern.md), [company/supplier-posting](company/supplier-posting.cern.md)   |
| [file-intake](../shared/file-intake.cern.md)                 | [sample-files](../shared/sample-files.cern.md) | [sftp](sftp.cern.md)                                                                                 | —                                                                                                                            |
| [incoming-mail](../shared/incoming-mail.cern.md)             | [inbox](../shared/inbox.cern.md)               | —                                                                                                    | [gmail-intake](gmail-intake.cern.md), [outlook](outlook.cern.md)                                                             |
| [order-commitments](../shared/order-commitments.cern.md)     | [sales](../shared/sales.cern.md)               | —                                                                                                    | [business-central-orders](business-central-orders.cern.md), [company/fulfillment-orders](company/fulfillment-orders.cern.md) |
| [order-history](../shared/order-history.cern.md)             | [sales](../shared/sales.cern.md)               | —                                                                                                    | [business-central-sales](business-central-sales.cern.md)                                                                     |
| [purchase-evidence](../shared/purchase-evidence.cern.md)     | [purchasing](../shared/purchasing.cern.md)     | [erpnext](erpnext.cern.md), [postgres](postgres.cern.md), [acme-purchasing](acme-purchasing.cern.md) | [business-central-purchases](business-central-purchases.cern.md)                                                             |
| [rent-ledger](../shared/rent-ledger.cern.md)                 | [purchasing](../shared/purchasing.cern.md)     | —                                                                                                    | [business-central-rent](business-central-rent.cern.md)                                                                       |
| [sent-mail](../shared/sent-mail.cern.md)                     | [inbox](../shared/inbox.cern.md)               | —                                                                                                    | [gmail-intake](gmail-intake.cern.md), [outlook](outlook.cern.md)                                                             |
| [settlement-evidence](../shared/settlement-evidence.cern.md) | [purchasing](../shared/purchasing.cern.md)     | —                                                                                                    | [business-central-purchases](business-central-purchases.cern.md)                                                             |

## Medical record release

| Interface                                                                | Demo                                                                 | Packaged                                           | Draft                                                        |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------ |
| [chart](../medical-record-release/chart.cern.md)                         | [records](../medical-record-release/records.cern.md)                 | [fhir](fhir.cern.md)                               | [epic](epic.cern.md)                                         |
| [grant-evidence](../medical-record-release/grant-evidence.cern.md)       | [consents](../medical-record-release/consents.cern.md)               | —                                                  | [company/hospital-consent](company/hospital-consent.cern.md) |
| [release-authority](../medical-record-release/release-authority.cern.md) | [consents](../medical-record-release/consents.cern.md)               | —                                                  | [company/hospital-consent](company/hospital-consent.cern.md) |
| [release-portal](../medical-record-release/release-portal.cern.md)       | [delivery](../medical-record-release/delivery.cern.md)               | —                                                  | [company/hospital-portal](company/hospital-portal.cern.md)   |
| [request-intake](../medical-record-release/request-intake.cern.md)       | [requests](../medical-record-release/requests.cern.md)               | —                                                  | [company/hospital-intake](company/hospital-intake.cern.md)   |
| [scope](../medical-record-release/scope.cern.md)                         | [scripted-reader](../medical-record-release/scripted-reader.cern.md) | [reader](../medical-record-release/reader.cern.md) | —                                                            |

## Supplier invoices

| Interface                                         | Demo                                                            | Packaged                                      | Draft |
| ------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------- | ----- |
| [document](../supplier-invoices/document.cern.md) | [scripted-reader](../supplier-invoices/scripted-reader.cern.md) | [reader](../supplier-invoices/reader.cern.md) | —     |

## Corporate actions

| Interface                                                                 | Demo                                                            | Packaged                                      | Draft                                                        |
| ------------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------ |
| [custody-instructions](../corporate-actions/custody-instructions.cern.md) | [custodian](../corporate-actions/custodian.cern.md)             | —                                             | [company/custodian-book](company/custodian-book.cern.md)     |
| [custody-offers](../corporate-actions/custody-offers.cern.md)             | [announcements](../corporate-actions/announcements.cern.md)     | —                                             | [company/custodian-offers](company/custodian-offers.cern.md) |
| [holdings](../corporate-actions/holdings.cern.md)                         | [positions](../corporate-actions/positions.cern.md)             | —                                             | [company/fund-holdings](company/fund-holdings.cern.md)       |
| [interpretation](../corporate-actions/interpretation.cern.md)             | [scripted-reader](../corporate-actions/scripted-reader.cern.md) | [reader](../corporate-actions/reader.cern.md) | —                                                            |
| [issuer-filings](../corporate-actions/issuer-filings.cern.md)             | [filings](../corporate-actions/filings.cern.md)                 | —                                             | [edgar](edgar.cern.md)                                       |

## Contractor acceptance

| Interface                                                           | Demo                                                                | Packaged                                          | Draft                                                      |
| ------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------- |
| [interpretation](../contractor-acceptance/interpretation.cern.md)   | [scripted-reader](../contractor-acceptance/scripted-reader.cern.md) | [reader](../contractor-acceptance/reader.cern.md) | —                                                          |
| [signed-shifts](../contractor-acceptance/signed-shifts.cern.md)     | [work-records](../contractor-acceptance/work-records.cern.md)       | —                                                 | [shift-import](shift-import.cern.md)                       |
| [site-access](../contractor-acceptance/site-access.cern.md)         | [gate-log](../contractor-acceptance/gate-log.cern.md)               | —                                                 | [company/site-attendance](company/site-attendance.cern.md) |
| [work-acceptance](../contractor-acceptance/work-acceptance.cern.md) | [work-orders](../contractor-acceptance/work-orders.cern.md)         | —                                                 | [company/site-acceptance](company/site-acceptance.cern.md) |

## Customer deductions

| Interface                                                             | Demo                                                              | Packaged                                                           | Draft                                                                                                                |
| --------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| [balances](../customer-deductions/balances.cern.md)                   | [receivables](../shared/receivables.cern.md)                      | —                                                                  | [business-central-receivables](business-central-receivables.cern.md)                                                 |
| [credit-posting](../customer-deductions/credit-posting.cern.md)       | [receivables](../shared/receivables.cern.md)                      | —                                                                  | [business-central-credits](business-central-credits.cern.md), [company/trade-credits](company/trade-credits.cern.md) |
| [deduction-history](../customer-deductions/deduction-history.cern.md) | [claim-register](../customer-deductions/claim-register.cern.md)   | [postgres-deductions](postgres-deductions.cern.md)                 | —                                                                                                                    |
| [dispute-filing](../customer-deductions/dispute-filing.cern.md)       | [filings](../customer-deductions/filings.cern.md)                 | —                                                                  | [company/retailer-filing](company/retailer-filing.cern.md)                                                           |
| [interpretation](../customer-deductions/interpretation.cern.md)       | [scripted-reader](../customer-deductions/scripted-reader.cern.md) | [reader](../customer-deductions/reader.cern.md)                    | —                                                                                                                    |
| [promotion-terms](../customer-deductions/promotion-terms.cern.md)     | [promotions](../customer-deductions/promotions.cern.md)           | [company/retailer-promotions](company/retailer-promotions.cern.md) | —                                                                                                                    |

## Returns and warranty

| Interface                                                                         | Demo                                                                          | Packaged                                         | Draft                                                                                                                                                              |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [case-arrivals](../returns-and-warranty/interfaces/case-arrivals.cern.md)         | [crm](../returns-and-warranty/simulation/crm.cern.md)                         | —                                                | [salesforce](../returns-and-warranty/connections/salesforce.cern.md)                                                                                               |
| [customer-cases](../returns-and-warranty/interfaces/customer-cases.cern.md)       | [crm](../returns-and-warranty/simulation/crm.cern.md)                         | —                                                | [salesforce](../returns-and-warranty/connections/salesforce.cern.md)                                                                                               |
| [delivery-evidence](../returns-and-warranty/interfaces/delivery-evidence.cern.md) | [deliveries](../returns-and-warranty/simulation/deliveries.cern.md)           | —                                                | [shopify](../returns-and-warranty/connections/shopify.cern.md)                                                                                                     |
| [notifications](../returns-and-warranty/interfaces/notifications.cern.md)         | [messages](../returns-and-warranty/simulation/messages.cern.md)               | —                                                | [messages](../returns-and-warranty/connections/messages.cern.md)                                                                                                   |
| [order-history](../returns-and-warranty/interfaces/order-history.cern.md)         | [orders](../returns-and-warranty/simulation/orders.cern.md)                   | —                                                | [shopify](../returns-and-warranty/connections/shopify.cern.md)                                                                                                     |
| [question](../returns-and-warranty/interfaces/question.cern.md)                   | [scripted-reader](../returns-and-warranty/simulation/scripted-reader.cern.md) | [reader](../returns-and-warranty/reader.cern.md) | —                                                                                                                                                                  |
| [refund-operations](../returns-and-warranty/interfaces/refund-operations.cern.md) | [payments](../returns-and-warranty/simulation/payments.cern.md)               | —                                                | [shopify-refunds](../returns-and-warranty/connections/shopify-refunds.cern.md), [stripe-refunds](../returns-and-warranty/connections/stripe-refunds.cern.md)       |
| [retail-returns](../returns-and-warranty/interfaces/retail-returns.cern.md)       | [orders](../returns-and-warranty/simulation/orders.cern.md)                   | —                                                | [merchant-remedies](../returns-and-warranty/connections/merchant-remedies.cern.md), [shopify-returns](../returns-and-warranty/connections/shopify-returns.cern.md) |

## Loan notices

| Interface                                                | Demo                                                       | Packaged                                     | Draft                                                                                      |
| -------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [cash-ledger](../loan-notices/cash-ledger.cern.md)       | [bank](../loan-notices/bank.cern.md)                       | —                                            | [company/syndicate-cash](company/syndicate-cash.cern.md)                                   |
| [interpretation](../loan-notices/interpretation.cern.md) | [scripted-reader](../loan-notices/scripted-reader.cern.md) | [reader](../loan-notices/reader.cern.md)     | —                                                                                          |
| [lender-notices](../loan-notices/lender-notices.cern.md) | [mail](../loan-notices/mail.cern.md)                       | —                                            | [company/syndicate-mail](company/syndicate-mail.cern.md)                                   |
| [loan-booking](../loan-notices/loan-booking.cern.md)     | [loans](../loan-notices/loans.cern.md)                     | —                                            | [company/syndicate-book](company/syndicate-book.cern.md)                                   |
| [loan-records](../loan-notices/loan-records.cern.md)     | [loans](../loan-notices/loans.cern.md)                     | —                                            | [company/syndicate-book](company/syndicate-book.cern.md), [loan-files](loan-files.cern.md) |
| [notice-history](../loan-notices/notice-history.cern.md) | [notice-register](../loan-notices/notice-register.cern.md) | [postgres-notices](postgres-notices.cern.md) | —                                                                                          |
| [servicing](../loan-notices/servicing.cern.md)           | [loans](../loan-notices/loans.cern.md)                     | [fineract](fineract.cern.md)                 | —                                                                                          |

## Sales orders

| Interface                                                              | Demo                                                       | Packaged                                 | Draft                                                                                                                      |
| ---------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| [confirmation-evidence](../sales-orders/confirmation-evidence.cern.md) | [sales](../shared/sales.cern.md)                           | —                                        | [business-central-sales](business-central-sales.cern.md), [company/fulfillment-orders](company/fulfillment-orders.cern.md) |
| [interpretation](../sales-orders/interpretation.cern.md)               | [scripted-reader](../sales-orders/scripted-reader.cern.md) | [reader](../sales-orders/reader.cern.md) | —                                                                                                                          |

## Provider network corrections

| Interface                                                                        | Demo                                                                       | Packaged                                                 | Draft                                                            |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------- |
| [claim-adjustments](../provider-network-corrections/claim-adjustments.cern.md)   | [plan-claims](../provider-network-corrections/plan-claims.cern.md)         | —                                                        | [company/plan-adjustments](company/plan-adjustments.cern.md)     |
| [claim-history](../provider-network-corrections/claim-history.cern.md)           | [plan-claims](../provider-network-corrections/plan-claims.cern.md)         | [openimis](openimis.cern.md)                             | —                                                                |
| [interpretation](../provider-network-corrections/interpretation.cern.md)         | [scripted-reader](../provider-network-corrections/scripted-reader.cern.md) | [reader](../provider-network-corrections/reader.cern.md) | —                                                                |
| [participation](../provider-network-corrections/participation.cern.md)           | [network](../provider-network-corrections/network.cern.md)                 | —                                                        | [company/plan-participation](company/plan-participation.cern.md) |
| [public-directory](../provider-network-corrections/public-directory.cern.md)     | [directory](../provider-network-corrections/directory.cern.md)             | —                                                        | [plan-net](plan-net.cern.md)                                     |
| [registration](../provider-network-corrections/registration.cern.md)             | [registry](../provider-network-corrections/registry.cern.md)               | —                                                        | [nppes](nppes.cern.md)                                           |
| [release-permission](../provider-network-corrections/release-permission.cern.md) | [plan-claims](../provider-network-corrections/plan-claims.cern.md)         | —                                                        | [company/plan-adjustments](company/plan-adjustments.cern.md)     |
| [roster-feed](../provider-network-corrections/roster-feed.cern.md)               | [rosters](../provider-network-corrections/rosters.cern.md)                 | —                                                        | [company/plan-rosters](company/plan-rosters.cern.md)             |
| [trial](../provider-network-corrections/trial.cern.md)                           | [plan-claims](../provider-network-corrections/plan-claims.cern.md)         | —                                                        | [company/plan-adjustments](company/plan-adjustments.cern.md)     |

## Lease recovery

| Interface                                                        | Demo                                                         | Packaged                                           | Draft                                                      |
| ---------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------- | ---------------------------------------------------------- |
| [carrier-proof](../lease-recovery/carrier-proof.cern.md)         | [carrier](../lease-recovery/carrier.cern.md)                 | —                                                  | [lob](lob.cern.md)                                         |
| [evidence](../lease-recovery/evidence.cern.md)                   | [leases](../lease-recovery/leases.cern.md)                   | —                                                  | [company/tenant-leases](company/tenant-leases.cern.md)     |
| [interpretation](../lease-recovery/interpretation.cern.md)       | [scripted-reader](../lease-recovery/scripted-reader.cern.md) | [reader](../lease-recovery/reader.cern.md)         | —                                                          |
| [lease-events](../lease-recovery/lease-events.cern.md)           | [leases](../lease-recovery/leases.cern.md)                   | —                                                  | [company/tenant-leases](company/tenant-leases.cern.md)     |
| [letter-dispatch](../lease-recovery/letter-dispatch.cern.md)     | [leases](../lease-recovery/leases.cern.md)                   | —                                                  | [company/tenant-dispatch](company/tenant-dispatch.cern.md) |
| [objection-history](../lease-recovery/objection-history.cern.md) | [cases](../lease-recovery/cases.cern.md)                     | [postgres-objections](postgres-objections.cern.md) | —                                                          |

## What stays outside the table

The Business Central client, Microsoft Graph sign-in and Shopify client support the providers. The corporate action file translator only converts messages for review. None is a destination a desk selects. Real connections also need provider-specific configuration and, for some controlled operations, company extensions. See [pilot requirements](DEPLOY.md) and [durable case history](HISTORY.md).
