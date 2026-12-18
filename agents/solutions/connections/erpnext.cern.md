# ERPNext order evidence

Implements: solutions/shared/purchase-evidence

Uses: cernanto/auth, npm:frappe-js-sdk@^1

Read supplier details and unbilled purchase receipts from ERPNext
with the erpnext account. Keep its baseUrl, apiKey and secret
apiSecret private and require HTTPS outside loopback.

Match submitted receipts to the exact order line. Acme prefixes
site numbers with CERN-. Report the original business numbers,
modification revision and prices in cents. Refuse billed or returned
items and incomplete history. This export carries no work references.

Also show status, parties, amounts and item progress in original
units for one purchase order, purchase receipt, sales order or sales
invoice by full site id.

## Tests

On Acme look up V-101 and PO-1043. Expect GR-2202 for 60 units at
2850 cents. Check the 100 units of CERN-SO-170 in the original
document. Check a missing order. Use only reads.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
