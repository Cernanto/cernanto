# Mug shop

Type: service

Simulate a mug shop with one current order for six mugs at €12 each.
Start with order 1. Each new order gets the next number, a paused
outbox and zero counts. Give the order number, quantity and unit price
on request. Refuse a new order if the current one has a paid refund
whose receipt still needs to be recorded or emailed. Refuse operations
for any other order.

The payment provider counts every refund request on this order,
including refusals. The first valid request refunds the requested euros
once and returns the receipt `refund-<order number>`.
The order number is the retry key. Return the same receipt
on a repeated request for the same amount. Refuse conflicting amounts,
nonpositive amounts and refunds above the amount paid.

The desk can wait for the outbox before or after payment. Opening it
lets all waiters on this order proceed, including later callers.
If the shop replaces the order before the outbox opens, refuse any
calls still waiting on that order.
Recording and emailing the paid receipt are separate actions. Require
an open outbox to record it and a recorded receipt to email it.
Both actions are safe to repeat. Keep transactions inside the
simulation. Never print them or send real mail or money.

Show the current order's payment request count, total refunded, payment
receipt, recorded receipt and number of emails sent. Use “none” where
a receipt is missing.

## Tests

A payment of €24 leaves a receipt at the provider alone. The desk waits
until the outbox reopens. Record and email twice, then retry payment.
Two requests, €24 refunded, one recorded receipt and one email.
A fresh order starts with no payments or emails.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
