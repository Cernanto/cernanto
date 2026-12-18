# Customer balances

Type: service

Uses:

- solutions/shared/controls
- file:receivables/data/

Implements: solutions/customer-deductions/balances, solutions/customer-deductions/credit-posting

Manage the supplied invoice balances, campaign usage and recoveries.
Honor prior usage. Apply each credit to the named invoices and
shipments once and return its receipt.
Keep principal, credit and cash recovery separate in cents.

Require the current allowance version, eligible buyer, supported
delivery weeks, unused quantities and the current cap. Reserve the
allowance and post the credit together or change neither. A shortage
credit consumes no promotion. Hold overlapping deliveries even under
another claim number. Find the original result by allocation.

For run acme, system receivables and the claim reference, accept a
staged repayment or reversal once. Reversing an applied repayment
restores that amount to the open balance. Publish each posted
repayment and reversal once on the application feed with its
allocation and one covered invoice. Wake the waiting consumer.
Never consume the promotion
allowance on cash recovery. A fail-credit event during credit posting
rolls back the allowance and invoice credit together. A lost-reply
event during credit posting commits both but reports an unknown outcome.
Pause before posting at credit- followed by the claim reference, then
recheck current usage. A different claim can proceed in the meantime.

## Tests

Uses: solutions/shared/controls

On SPRING, verify the opening 500000 cents available. Race the
separate week 13 credit of 200000 against 500000 on AR-101 to AR-103.
Check stale refusal, rollback, repeat, payment replay and reversal.
Stage the failure before applying the credit. Verify both the campaign
amount and invoice balance are unchanged. Recover a committed credit
by its allocation after a lost reply. Start an application wait
after the credit, post a repayment, repeat it and reverse it in
full. Inspect both new feed positions and the balance.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
