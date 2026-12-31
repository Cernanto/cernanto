# Check a shipment

Type: task

Uses: examples/sandbox/dispatch

Given a purchase order and a number of seconds, open a fresh shipment
with that window. Compare the packing slip with the buyer’s original
order for that shipment. Hold it immediately if the pack count or units
per pack differ. Otherwise release it. Return the warehouse receipt.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
