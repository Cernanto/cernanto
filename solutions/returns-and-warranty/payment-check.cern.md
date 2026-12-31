# Refund receipt check

Uses:

- solutions/returns-and-warranty/interfaces/refund-operations
- solutions/returns-and-warranty/interfaces/retail-returns

Given the payment and purchased unit, compare the payment provider's
record with the shop's reservation. Report the payment's refund count,
amount refunded and available balance in cents, the unit's reservation
status or absent, and the two receipt references for that unit or null.
Use the reservation's exact operation to identify its refund on this
payment. Match receipts only for the same order, payment, operation
and nonempty receipt. Never infer a match from an amount or two
missing values. Read only.

## Tests

Uses:

- solutions/returns-and-warranty/simulation/orders
- solutions/returns-and-warranty/simulation/payments

An initial lookup of pay_9100 and A-1100-1 has no reservation or
refund, 7400 cents available and no receipt match. Check a reservation
before and after recording a payment receipt. A different unit must
not borrow a receipt.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
