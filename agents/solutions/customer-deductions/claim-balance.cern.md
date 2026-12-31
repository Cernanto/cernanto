# Check a disputed short payment

Uses:

- solutions/customer-deductions/deduction-history
- solutions/customer-deductions/balances

Read the deduction register for a reference and the current Spring
and Summer allowances (SPRING and SUMMER). Show the credit received,
disputed, unresolved and still outstanding amounts and both remaining
allowances as US currency with commas and cents. Refuse missing
records and non-USD allowances. Change nothing.

## Tests

Mocks:

- solutions/customer-deductions/deduction-history
- solutions/customer-deductions/balances

Check a $12,000 claim with no decision, then one with $5,000 credited
and $7,000 disputed. Test a missing deduction reference. Use the same two valid allowance records throughout.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
