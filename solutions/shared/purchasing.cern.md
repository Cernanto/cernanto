# Acme purchasing

Type: service

Uses:

- solutions/shared/controls
- file:purchasing/data/

Implements:

- solutions/shared/purchase-evidence
- solutions/shared/settlement-evidence
- solutions/shared/rent-ledger
- solutions/shared/bill-posting

Keep the suppliers, orders, receipts and payable history in the supplied
records. Show the original supplier document, receipt allocations and
confirmed reversals. Count each billed unit until a credit or reversal
actually releases it. Prices and amounts are in minor currency units.

In addition to the read operations, offer separate operations to post
a bill against named receipt lines, credit an earlier bill, wait for a
late receipt, and look up the original posting and its allocations.
Post every line or none.
At posting require the current revision, same supplier, agreed prices,
currency and sufficient units on every named receipt line. Posting to
one delivery must leave other deliveries of the same order line untouched.
A required approval must
cover this revision and still be current. Return the original entry
on an identical repeat by entity, supplier, kind and number. Hold a
changed repeat. Credit a linked original once within its unreversed
amount and units. A service order needs staff review.

Every new posting immediately appears in the bill’s settlement evidence
under the same reference, exactly once. Include later credits, applied
payments and reversals in that history as well as the original seeded
entries. A payment reversal names the exact payment entry it reversed.

For run acme, system purchasing and the purchase order, apply staged
receipt arrivals, missing receipts, payments, payment reversals and
approval decisions once. Wait for a changed receipt until the requested
deadline. Honor a pause named post- followed by the invoice number just
before the final checks. A lost-reply event commits and reports an
unknown outcome. Hide-lookup and restore-lookup control subsequent
posting searches.

Apply a staged rent credit or reversal once for system rent-ledger,
record the lease reference and run acme. Require the correct site,
landlord and year. Include changes arriving while the ledger waits.
Leave a refusal without financial effect.

## Tests

Uses: solutions/shared/controls

The demo account can post to GR-2202 for 60 units of PO-1043
at 2850 cents. Check the same reference and balance on replay of a
40-unit bill. Race two 20-unit bills for the remainder. Verify a
repeat with different figures, a missing receipt and a credit of 20
on inherited bill 4411 for PO-1057. Exercise lost reply and recovery
on PO-1058, using its first available unit. Verify a credit and its
reversal on lease L-01, site
S-01, for V-103 and year 2025. Check separation from S-02.
After posting the new 40-unit invoice, read settlement evidence for
that document. Expect one 114000-cent posting. Stage a 114000-cent
payment and reverse it. Verify the three linked entries and confirm
the original 40 units remain billed.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
