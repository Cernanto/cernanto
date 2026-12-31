# Goods left to bill

Uses: solutions/shared/purchase-evidence

Given a purchase order number and line number, show what remains to bill.
Read the current purchase record without posting anything. Answer the
item, units received, units already allocated, units still available
and the number of allocations on that line. Report a missing order or
line explicitly.

## Tests

Uses: solutions/shared/purchasing

On PO-1043 line 1, check the sixty bags before any bill. A missing line
must not look like a fully billed line.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
