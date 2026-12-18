# Company file drop

Implements: solutions/shared/file-intake

Uses:

- file:/solutions/supplier-invoices/samples/A.pdf
- file:/solutions/supplier-invoices/samples/H.pdf
- file:/solutions/shared/examples/
- file:/solutions/contractor-acceptance/samples/north.txt
- file:/solutions/contractor-acceptance/samples/shifts.csv
- file:/solutions/customer-deductions/samples/debit-memo.txt
- file:/solutions/customer-deductions/samples/remittance.txt
- file:/solutions/loan-notices/samples/correction.txt
- file:/solutions/provider-network-corrections/samples/east-clinic.txt
- file:/solutions/lease-recovery/samples/repair.txt
- file:/solutions/lease-recovery/samples/replacement.txt
- file:/solutions/lease-recovery/samples/unclear.txt

List and read the shared demo files relative to the solutions folder.
Preserve their original bytes and folder names. Files have a
fixed modification time. Only the default account exists.

## Tests

At the root expect supplier-invoices and shared as directories.
Open supplier-invoices/samples/A.pdf and check the original bytes.
Refuse solutions/supplier-invoices/samples/A.pdf.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
