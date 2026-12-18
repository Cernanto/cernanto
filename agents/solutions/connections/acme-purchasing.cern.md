# Acme purchasing API

Implements: solutions/shared/purchase-evidence

Uses: openapi:http://127.0.0.1:18085/openapi.json

Read the supplier and purchase records from Acme’s internal API.
Match deliveries and charges to the order line. Only a released credit
restores units to bill. Keep prices in cents and preserve the revision.
An unknown record gives no evidence.

## Tests

For V-101 check the registered email. On PO-1043 find receipt
GR-2202 for 60 bags at 2850 cents each, all available. PO-1057
is fully billed. On PO-2000 ten of 30 charged units were released
against a delivery of 60. Check the 40 left and the credit’s link
to its charge. Also try a missing order and a missing supplier.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
