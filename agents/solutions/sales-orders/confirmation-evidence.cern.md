# Accepted wholesale order

Type: interface

Look up one accepted order by exact order reference and verified buyer.
Return the actual accepted version, registered confirmation address,
currency, and each buyer line with part, packs, physical units, amount
in cents and remaining units. Use the company's current registration,
never a contact supplied in the message. Distinguish a missing order
or contact from unavailable records and refuse a mismatched buyer.
Call each line a confirmation line. No authority to change the order.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
