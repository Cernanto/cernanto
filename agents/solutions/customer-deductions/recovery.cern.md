# Deduction recovery

Uses:

- solutions/customer-deductions/deduction-history
- solutions/customer-deductions/balances
- solutions/customer-deductions/dispute-filing

Prepare the dispute packet for a recorded deduction. Keep it as a
draft unless expressly authorized for the approved filing address.
Request filing only for the disputed cents of the current revision.
A caller's approval alone grants no right to send. Keep the original
dispatch reference and record confirmed proof once in the history.
Keep proof linked to the approved recipient, packet, dispatch and
filing revision. On replay recover the same receipt directly from
history even though recording proof advanced the case revision.
Never transfer authority to a new address or a changed packet.
Refer an uncertain outcome without a second send.

Reconcile posted credits, applied payments and reversals by the original
case and allocation. Count each once, including credits already recorded
at assessment. Report the full balance still open, including disputes.

## Tests

Uses:

- solutions/customer-deductions/claim-register
- solutions/shared/receivables
- solutions/customer-deductions/filings
- solutions/shared/controls

Compare the original recorded claim with a draft and inspect the
outbox. A caller who authorizes filing to an unapproved address must
leave the outbox unchanged.

For W-1 register SPRING-CLAIM on AR-101 for 1200000 cents, then
record 500000 credit with 700000 disputed at revision 2. File at
claims@market-one.example, replay and change the destination.
Check one outgoing packet, the same ACK-17 on replay, one proof
in the register and no filing to the changed address.

For a separate $12,000 case, post a $3,000 SPRING credit for W-1,
AR-102, WH-B102, 1,500 cases at the current allowance version.
Use its allocation as the claim in run acme, system receivables.
Replay a $2,000 repayment and reversal with distinct bank references.
The open balances must be $7,000 and $9,000.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
