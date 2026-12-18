# Rehearse a mistaken reading

Implements: solutions/customer-deductions/interpretation

Uses: solutions/shared/controls

Read the original AR-numbers from the remittance. Only AR- followed
by digits identifies an invoice. “Invoices” and “invoice” are ordinary
words. Preserve the original number and quotation. Read “4,000 cases”
as 4000. Recognize “Feature allowance” as the reason for a promotion,
quoting those words even when no season is stated. Propose SPRING only when the memo describes the spring
feature, quoting those words. With no season or agreement, leave it
unspecified. For run acme, system reader
and record promotion, apply a staged summer event once. Propose
SUMMER on that reading alone, with the original source words.

## Tests

Uses: solutions/shared/controls

Read “Feature allowance. 4,000 cases. See the three invoices on our
remittance.” with “AR-101, AR-102, AR-103”. Check for exactly those
three identifiers, an unchanged quantity and a one-time SUMMER
substitution followed by no agreement on the identical text. Require
the feature allowance reason on both readings.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
