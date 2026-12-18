# Contractor acceptance

Uses:

- solutions/contractor-acceptance/interpretation
- solutions/contractor-acceptance/assessment
- solutions/contractor-acceptance/work-acceptance
- solutions/contractor-acceptance/site-access
- solutions/contractor-acceptance/signed-shifts
- solutions/shared/purchase-evidence

Assess a crew correction against the approved order, both predecessor
tickets, signed shifts, gate attendance and limits. Match the printed
vendor id to the order and compare the supplier's name separately
to the vendor register. A correction is one document even when
it is both the submission and the original.
Cap hours by headcount and presence. A premium needs one approval
printed in the correction that agrees with the reading and covers
the exact crew, shift, category and hours. Refer unresolved sign-off
to the supervisor at the deadline.

Replace the tickets together for the difference at the approved
rates. Confirm the exact linked replacements, amounts and acceptance
references from the order, including after a lost reply. Report the
old and revised totals, difference and remaining capacity. Refer a
cap change or unconfirmed outcome to the administrator without retrying.

## Tests

Uses:

- solutions/contractor-acceptance/scripted-reader
- solutions/contractor-acceptance/work-orders
- solutions/contractor-acceptance/work-records
- solutions/contractor-acceptance/gate-log
- solutions/shared/purchasing
- solutions/shared/controls
- file:samples/north.txt

Compare WT-1 and WT-2 on V-109’s PO-1045 for the supplied North
sheet, a missing approval, S17, a different vendor and a conflicting
shift. On acme stage swap for ticket-reader record North before
the valid reading. Lose the work-orders reply on PO-1045. Compare
both acceptance receipts and $11,000 including $3,000 premium on
redelivery.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
