# Check a charge

Uses: cernanto/llm, npm:csv-parse@7

Given an order ID, a receipt picture and a card activity CSV, read
the total in euros from the picture alone. Keep the card activity
local. Its columns are Order, Entry, AmountEUR and Status.

Count and sum only Collected entries for that order. Answer with the
receipt total in euros, the payment count and the extra euros collected
above that total, to the cent, at least zero. Report an unknown order
or an unreadable total as an error.

## Tests

Uses: file:charge-check/card-activity.csv, file:charge-check/coffee.png

For this receipt, A-1042 has one payment and no extra charge.
A-1043 has two payments and €14.90 extra.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
