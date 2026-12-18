# Deduction history

Type: service

Implements: solutions/customer-deductions/deduction-history

Uses: file:claim-register/claims.json

Keep each deduction and its revisions by buyer and covered deliveries.
Link changed references to the original work. Record the supported,
disputed and unresolved shares, credit receipt, filing evidence and
verified recoveries. Update once per evidence reference on the expected
revision and show what is still outstanding. A dispute keeps the
amount open. The outstanding balance is the full deduction less
actual posted credit and net verified cash. It includes every
unresolved or disputed cent. A cash reversal adds its amount back.

## Tests

For a deduction of 1200000 cents, post 300000 credit with 900000
disputed. Verify 900000 outstanding, then 700000 after a repayment
of 200000. A duplicate leaves 700000 and a reversal restores 900000.
Include changed claim reference, stale revision and a partial decision.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
