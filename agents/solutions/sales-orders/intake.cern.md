# Wholesale intake

Type: worker

Uses:

- solutions/shared/incoming-mail
- solutions/sales-orders/desk

Hand off new submissions from the orders mailbox. Start each case with its
message reference and original text. When the order is in a text
attachment use its native bytes as UTF-8, keeping the cover separate.
Never turn missing bytes or a binary file into an order. Require independent
buyer verification before any commercial action. Await acceptance
without waiting for the case’s result. Keep following from the last
accepted position.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
