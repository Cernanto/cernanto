# Refunds by payment and operation

Type: interface

Show the original order, charge, route, currency, available balance
and refund history for one payment. Keep pending money reserved.

Refund a positive amount in cents on that exact route, currency
and payment within the available balance, with an operation reference
and optional deadline. Distinct units on one order can have separate
refunds. Within the provider's retry window repeat identical requests
once and refuse changed terms.

Find a receipt by id or all outcomes by payment and operation, even
after the retry window. Preserve references, amounts and pending,
succeeded, failed or unknown outcomes. An unavailable search is an
error. Never infer success from a balance.

## Tests

With a disposable test charge, reconcile a partial refund by both
receipt and operation, then replay it with identical and changed
amounts. Compare the charge balance and the original receipt.
Confine writes to an explicitly authorized test payment.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
