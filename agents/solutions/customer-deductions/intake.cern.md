# Retailer mail

Type: worker

Uses:

- solutions/shared/incoming-mail
- solutions/customer-deductions/deduction-history
- solutions/customer-deductions/credit
- solutions/customer-deductions/recovery

Hand new deductions to credit review with their reference, amount,
original memo and attached remittance, and dispute replies to recovery.
Only the register can identify the buyer. Refer unverifiable submissions
or unreadable files. Wait for new mail after the current position for
up to half an hour at a time and advance only on acceptance.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
