# Shopify returns and remedy reservations

Implements: solutions/returns-and-warranty/interfaces/retail-returns

Uses: solutions/returns-and-warranty/connections/shopify-client, cernanto/config, cernanto/webhook

Match the tracked unit to the buyer and the exact fulfilled line.
Open a return only for an eligible quantity. Recover an uncertain
creation from matching return evidence or hold it. Use the merchant's
inspection record and verified change events.

Use the configured merchant reservation on the order with conditional
updates and read-back by operation. Require one authority shared by all
channels that checks ownership, delivery, inspection and outstanding
remedies together. Without it refuse automated reservations. Do not
claim that an order edit alone excludes a competing remedy.

## Tests

Uses: cernanto/config

Read the development order and unit test settings. Prove rejection
of a wrong buyer and a missing authority. Use a disposable return
for a write only with the test setting allow-writes enabled.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
