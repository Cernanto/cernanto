# Refunds on captured payments

Type: service

Implements: solutions/returns-and-warranty/interfaces/refund-operations

Uses:

- solutions/returns-and-warranty/simulation/controls
- file:payments/data/

Keep the supplied card charges and their refunds independently of the shop.
Show charge, route, refunded and available cents, and each refund’s operation
reference, provider receipt and status. Refund a positive whole number of
cents in the original currency through the recorded route only, within
the balance remaining after successful and pending refunds.

Distinguish allocations by operation reference. Repeating an identical
request within the retry window returns the same receipt. Refuse conflicting
facts within that window. Once it expires the same request can move
money again if the balance permits. Keep every receipt in the history.
Look up all outcomes by the original payment and operation reference,
even if the caller never got a receipt. A hidden lookup makes both
receipt and operation searches unavailable. The statement remains
visible to the visitor.

For run acme, system payments and the payment reference, apply staged
changes once and acknowledge each outcome. A lost-reply event makes the
next refund succeed but report an unknown result with no receipt.
The hide-lookup and
restore-lookup events disable and restore receipt searches. The expire-key event ages the
temporary duplicate protection by two days. A pending event delays a new refund
until a success or failure notification names its receipt. Wait for the
notification until the requested deadline without polling. Ignore duplicates.

## Tests

Uses: solutions/returns-and-warranty/simulation/controls

The disposable test charge pay_9100 permits both partial refunds.
Check 2000 and 1500 cents, a lost
reply, independent receipt lookup and 3900 cents left. Use separate
charges for a pending outcome, wrong currency, wrong route, excessive
and negative amounts. Compare a replay with a changed amount
on the same operation. Check that the balance and receipt stay intact.
In a separate case prove that an expired key allows a second identical
transfer and both receipts can be found by operation. Prove that hiding
lookup prevents either kind of search until restored.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
