# Business Central purchasing and settlement

Implements: solutions/shared/purchase-evidence, solutions/shared/settlement-evidence

Uses: solutions/connections/business-central, cernanto/config

Read vendors, order lines, posted receipts, bills, applications and
credit history with the reader account. Follow the original document
and line references across pages. Normalize two-decimal prices to cents.

Use the site's allocation and application records where standard
records lack the links. Count billed units until explicitly released.
Refuse incomplete evidence or a changing snapshot. Never use a paid
balance to infer which receipt or payment cleared.

## Tests

Uses: cernanto/config

Read the supplier, order and bill test references. Check a split
receipt and a partial application. Report missing detail explicitly.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
