# Customer credit

Uses:

- solutions/customer-deductions/interpretation
- solutions/customer-deductions/promotion-terms
- solutions/shared/order-history
- solutions/shared/delivery-evidence
- solutions/customer-deductions/balances
- solutions/customer-deductions/credit-posting
- solutions/customer-deductions/assessment
- solutions/customer-deductions/deduction-history
- file:/solutions/shared/catalog.csv

Resolve a retailer deduction from the original memo and remittance.
Verify the reason, quantity and invoice references against the
reader's quotations. Match each billed item to the order and signed
shipment. Wait for missing proof until the deadline. Hold the full
claim whenever delivery evidence cannot be read, regardless of the
error wording.

A feature allowance needs one campaign covering the buyer, product,
invoice weeks and quantity, even when no season was named. The
invoice's delivery week is the contractual campaign week. The
carrier's delivery date proves receipt only and cannot substitute
a calendar week for the retailer's campaign week. Hold an agreement
conflict, overlap or incomplete evidence. The agreed rate determines
what the retailer earned, even when it claimed a different rate.
For shortages use the signed shortfall. Credit only the evidenced amount within the unused cap
and dispute only the portion contradicted by records.

Recover an identical claim by its recorded allocation before assessing
the remaining allowance. A duplicate keeps its original credit and
dispute even when it consumed the last available balance. Hold changed
facts under the same reference. Reassess a stale balance and reconcile
unknown outcomes by the original allocation without posting twice.
Record the ledger allocation reference itself as the unique credit
evidence on the owning case. Use it unchanged on replay and keep
amounts and case status separate from that identity.
On first posting and replay, the principal is the full invoice value
of the credited units at their original billed unit prices. A promotional
credit may be much smaller. Use the recorded allocation quantities
and invoice evidence on replay. Never report the discount itself as
the principal or post again if price evidence is unavailable.
Report the recorded credit, dispute, uncertainty and next owner.

## Tests

Uses:

- solutions/customer-deductions/scripted-reader
- solutions/customer-deductions/promotions
- solutions/shared/sales
- solutions/shared/deliveries
- solutions/shared/receivables
- solutions/customer-deductions/claim-register
- solutions/shared/controls
- file:samples/debit-memo.txt
- file:samples/remittance.txt

For W-1 the memo claims $12,000 without naming a season. Use its
three P010 invoices from weeks 14 and 15. Compare a forced summer reading with the original.
Inspect both allowance balances and the entire credit on replay.
For SPRING-TEST the principal must stay 2000000 cents while the credit
stays 500000 cents, on both the first and every repeated response.
The prior $3,000 usage belongs to other shipments. For the memo
with no season require exactly 500000 cents credited and 700000
contested, with a single SPRING application. With a conflicting
summer reading both allowances must be untouched. For AR-100 compare
the 100 billed pads with the 92 signed for.

Stage the summer error before the valid spring submission. In run
acme use the reader stream for record promotion, action summer,
with a fresh event reference each time. Reserve a fixed
reference per case on this shared ledger, including across reruns.
SPRING-TEST is the successful claim and SUMMER-TEST is the
conflicting proposal. They cover the same deliveries. Exactly one
case must hold the returned allocation as a full evidence reference.
The shortage memo reads “Shortage of 12 units of blue desk pads on
the final delivery.” on AR-100 for 12000 cents.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
