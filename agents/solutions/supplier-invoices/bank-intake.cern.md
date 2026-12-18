# Payables bank movements

Type: worker

Uses:

- cernanto/config
- solutions/shared/bank-feed
- solutions/shared/settlement-evidence
- solutions/supplier-invoices/settlement

Follow new bookings on bank-account for the configured entity.
Start after existing movements and wait up to half an hour at a time.
Resolve the supplier from each movement and verify every allocation
against that supplier's payables in the same currency and entity.
A return must agree with the original payment. Leave missing or
conflicting evidence for review and continue with later bookings.

Hand a supported movement to settlement once by bank reference,
resuming on acceptance. Use accounting-period for fees. Without one
leave the fee for review. Never infer a period from today's date.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
