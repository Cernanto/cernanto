# Issuer amendments

Type: worker

Uses:

- cernanto/config
- solutions/corporate-actions/issuer-filings
- solutions/corporate-actions/custody-offers
- solutions/corporate-actions/review

Follow issuer filings on feed-id, including the latest amendment at
startup. The opening revision one is a baseline, never an amendment.
Check the current custody terms on arrival. When the issuer
is ahead, leave the match to custody intake and continue immediately.
Wait only for new filings, up to half an hour at a time.

For a matching current amendment start review once by feed, event and
revision. Use the same idempotency key as the custodian, the three
values separated by colons. Wait for acceptance only and retain an
unaccepted arrival. Restrict review to the account
setting when present, otherwise include every eligible holder.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
