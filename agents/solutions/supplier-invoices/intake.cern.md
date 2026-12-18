# Payables mail

Type: worker

Uses:

- solutions/shared/incoming-mail
- solutions/supplier-invoices/desk

Hand new billing mail to the desk by its original reference, leaving
thread replies to the waiting case. Start after existing mail.
Wait for arrivals, renewing a quiet wait after half an hour.
Advance after each handoff is accepted without waiting for its answer.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
