# Company records in PostgreSQL

Implements: solutions/shared/purchase-evidence

Uses: examples/connections/postgres

Read the company's purchase, work and lending records from the
read-only demo schema. Report money in cents and explain the export
revision and date. Keep supplier, purchase order and line together.
Count each receipt and allocation once, including paid bills.
Only released credits restore available units.

Also report a work order's cap, active tickets and remaining capacity,
or a loan's lender share, booking versions and linked corrections.
Never expose arbitrary queries or change a record.

## Tests

Check the registered email of V-101, GR-2202 for 60 units of
PO-1043 at 2850 cents, no remaining units for PO-1057, and a
missing order. Check 300000 cents remaining on work order PO-1045,
1000 lender basis points on L-1 and booking HIST-1 on L-2.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
