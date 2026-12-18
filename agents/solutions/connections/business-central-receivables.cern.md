# Business Central invoice applications

Implements: solutions/customer-deductions/balances

Uses: solutions/connections/business-central, cernanto/config, cernanto/webhook

Read posted sales invoices, shipments, payments, credit memos and applied
customer entries with the reader account. Also show the actual open
balance. Match by document and line, preserving reversals and partial
payments. Follow verified changes from the last application position.

Read the site's campaign and claim references only where explicitly
mapped. Report missing links or unsupported evidence. Never infer an
allowance or delivery week from an invoice total.

## Tests

Uses: cernanto/config

Check the invoice test setting against its paid and outstanding amounts.
Include an absent invoice and an unmapped campaign.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
