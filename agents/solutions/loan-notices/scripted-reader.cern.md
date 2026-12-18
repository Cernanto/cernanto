# Rehearse a mistaken reading

Implements: solutions/loan-notices/interpretation

Uses: file:fixtures/notices.json, solutions/shared/controls

Read an exact supplied notice. Return its effective date, the original
principal in dollars, currency and quotation. Interpret “amend” as a
revision. A reference in the notice heading identifies this notice,
and the repayment named in the body is the original movement.

For run alder, system reader and record C1, apply an event named swap
once. On that reading substitute R1 in place of R2 as the proposed
original, preserving the complete quotation. Otherwise return R2 for
C1. Flag multiple repayment references as ambiguous.

## Tests

Uses: file:fixtures/notices.json, solutions/shared/controls

Compare EN-1 and EN-2 for the same dated $100,000. Verify EN-3 for
$80,000 first with the substitution and then with R2. EN-5 is ambiguous.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
