# Returns and refunds

Uses:

- solutions/returns-and-warranty/interfaces/order-history
- solutions/returns-and-warranty/interfaces/retail-returns
- solutions/returns-and-warranty/interfaces/delivery-evidence
- solutions/returns-and-warranty/interfaces/refund-operations
- solutions/returns-and-warranty/remedy-policy
- solutions/returns-and-warranty/authorization

Resolve a verified buyer’s return from the original message and
reading. Withhold order details from anyone else. Apply buyer refund
authority before opening, reserving or paying. Ask for clarification
on an ambiguous choice. When a buyer asks for a refund without naming
a return, ask which return they mean even if the reader suggests none.
A question about the whereabouts of an existing refund
is a status inquiry even if misread as a new return. It may recover
a receipt but cannot initiate a payment.

Match the buyer's return to its exact tracked unit, priced line and
delivery. Await inspection up to the supplied deadline, five seconds
by default, then recheck eligibility. Only a new reservation for that
unit permits one refund against its original charge, route and currency.

Reconcile an earlier reservation or uncertain result only through
the provider's lookup by payment and operation, even after temporary
protection expires. A charge summary or refund list cannot substitute
for that lookup. Unless it yields a single receipt for the exact
operation, original route, currency and unit price, leave the reservation
pending for staff without paying again. Refer warranty cases.
Report the decision, reason, reference,
verified amount, status and receipt when known.

## Tests

Uses:

- solutions/returns-and-warranty/simulation/orders
- solutions/returns-and-warranty/simulation/deliveries
- solutions/returns-and-warranty/simulation/payments
- solutions/returns-and-warranty/simulation/controls

In a fresh shop try a foreign buyer, warranty, missing number, 42
for 41, negation, quotation, condition and two instructions on A-1100.
Compare a status question and Grace's uninspected return 7 at expiry.

On customer-1101's A-1101, returns 43 and 44 are identical items
at €30 and €24. Give every control event a unique per-run
reference, including inspection and lookup restoration. On acme
payments for pay_9101 stage lost-reply and hide-lookup. “Please refund return 44.”
leaves a pending reservation despite one €24 transfer. After
restore-lookup check status and replay against the same receipt,
one transfer and the untouched first unit.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
