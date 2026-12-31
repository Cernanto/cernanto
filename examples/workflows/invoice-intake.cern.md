# Invoice intake

Type: loop

Uses: examples/sandbox/purchasing

Given invoiceNumber, supplierId, purchaseOrderId, currency, total (a number) and iban, have intakeInvoice compare the supplier ID, currency and total with the purchase order. Ignore spaces when you compare the bank account number (IBAN) on the invoice with the IBAN on the supplier's record. Post exact matches to the practice ledger under the invoice number and hold all other invoices for review. For example, a new €1,710 invoice from V-101 for PO-1043 with IBAN DE02 1005 0000 0054 5404 02 matches all four. Return decision (posted or held) and ledgerEntryId (null if held).

## License

Copyright: 2026 Cernanto

License: Apache-2.0
