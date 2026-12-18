# Business Central landlord entries

Implements: solutions/shared/rent-ledger

Uses: solutions/connections/business-central, cernanto/config, cernanto/webhook

Trace posted estimates, applied credits and reversals to the exact
site, lease and year with the reader account. Only approved vendor
and lease dimensions establish the match. Flag an ambiguous dimension or
incomplete application history. A vendor balance alone proves no
recovery. Follow verified changes from the last recorded entry.

## Tests

Uses: cernanto/config

Check two sites of the same test landlord, including a reversal.
Use the landlord, lease, site and year test settings.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
