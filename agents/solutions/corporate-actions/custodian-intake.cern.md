# Custodian notices

Type: worker

Uses:

- cernanto/config
- solutions/corporate-actions/issuer-filings
- solutions/corporate-actions/custody-offers
- solutions/corporate-actions/review

Follow new custody amendments from the current position and wait
for up to half an hour for each arrival. When both current records
agree, start review by feed-id, event and revision. Leave an earlier
filing to issuer intake. Restrict the review to the single account
named by the account setting when present, otherwise include every
eligible holder.

Advance the position only after the plane accepts the handoff. Wait
for acceptance, never the result. A rejected handoff must stay pending.
The two workers share the same idempotency key, the feed, event and
revision separated by colons. A concurrent arrival at issuer intake
or a replay must reach the same review even after process failure.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
