# Returns interfaces

The [desk](../../notebooks/returns.md) grants these interfaces. Its sources stay the
same when an operator selects another provider in a new namespace.
Agent ids in this folder begin with `solutions/returns-and-warranty/interfaces/`.

| Agent                                          | Kind      | What the caller can ask                                        | Simulation                                                | Company provider                                                                                     |
| ---------------------------------------------- | --------- | -------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [case-arrivals](case-arrivals.cern.md)         | interface | Wait for the next new request after a position                 | [Cases](../simulation/crm.cern.md)                        | [Salesforce](../connections/salesforce.cern.md)                                                      |
| [customer-cases](customer-cases.cern.md)       | interface | Verify the ticket, wait for a clarification and record a reply | [Cases](../simulation/crm.cern.md)                        | [Salesforce](../connections/salesforce.cern.md)                                                      |
| [question](question.cern.md)                   | interface | Interpret the buyer's words without access to a payment        | [Scripted reading](../simulation/scripted-reader.cern.md) | [Ordinary reading](../reader.cern.md)                                                                |
| [order-history](order-history.cern.md)         | interface | Read tracked units and prior remedies                          | [Shop](../simulation/orders.cern.md)                      | [Shopify](../connections/shopify.cern.md)                                                            |
| [delivery-evidence](delivery-evidence.cern.md) | interface | Distinguish shipment from signed delivery                      | [Deliveries](../simulation/deliveries.cern.md)            | [Shopify](../connections/shopify.cern.md)                                                            |
| [retail-returns](retail-returns.cern.md)       | interface | Inspect, reserve a remedy and record a receipt                 | [Shop](../simulation/orders.cern.md)                      | [Shopify returns](../connections/shopify-returns.cern.md)                                            |
| [refund-operations](refund-operations.cern.md) | interface | Check a payment and reconcile an individual refund             | [Payments](../simulation/payments.cern.md)                | [Store](../connections/shopify-refunds.cern.md) or [merchant](../connections/stripe-refunds.cern.md) |
| [notifications](notifications.cern.md)         | interface | Notify the verified buyer or alert staff by case reference     | [Messages](../simulation/messages.cern.md)                | [Company messaging](../connections/messages.cern.md)                                                 |

For example, Care can read the order and request an answer from the
returns desk. Only the returns desk can ask the payment provider for
a refund. A receipt stays linked to the payment and the reserved unit.
