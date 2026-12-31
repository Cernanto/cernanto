# Broken mugs

Uses: cernanto/decision, cernanto/llm, examples/sandbox/mug-shop

Given a customer message, decide if they want a refund and read how
many mugs broke. Decline if they want something else, the count is
unclear, or it is not a positive whole number within the order.

Refund only the broken mugs at the price paid on the current order.
After payment, wait for the outbox to open. Record the refund on the
order, then email the receipt. Answer with the outcome, amount in
euros and receipt, using zero and “none” for a refusal.

## Tests

Mocks: examples/sandbox/mug-shop

The order is six mugs at €12. “Two mugs arrived broken. Just credit
my card.” means €24, one payment, then the wait, record and email.
For seven broken mugs or a request for replacements, no payment,
recording or email.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
