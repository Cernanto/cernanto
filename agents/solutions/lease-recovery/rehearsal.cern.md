# Read the Acme lease decision and play the carrier

Uses:

- solutions/lease-recovery/desk
- solutions/lease-recovery/letter-dispatch
- solutions/lease-recovery/carrier-proof
- solutions/shared/controls

For Acme’s fictional L-01 statements for 2025 only, pass the request
unchanged to the lease desk. These four statements (FILE-UNCLEAR,
FILE-REPLACE, FILE-NARRATIVE and FILE-10) each have a $40,000 balance
after estimates. Return the actual decision, the confirmed allowed
amount, any amount awaiting classification and the disputed amount.
For a referral, the amount pending is the positive remainder of that
balance after the allowed and disputed portions. Format amounts as
US dollars with commas and cents. Include the notice status and
letter reference if present. Refuse other statements.

To play the carrier, find the actual dispatched L-01 letter for 2025.
Refuse if absent. For the unsigned scan stage mailing and delivery.
For the signed scan stage only the signature. These are synthetic events
for run acme, system notices, record the dispatch reference, actions
mailing, delivery and signature, each with reference carrier- followed
by its action. After each request read the carrier and report the
dispatch reference and whether mailing, delivery and signature are
on file. Never resend or issue a letter during a scan.

## Tests

Mocks:

- solutions/lease-recovery/desk
- solutions/lease-recovery/letter-dispatch
- solutions/lease-recovery/carrier-proof
- solutions/shared/controls

Check $28,000 confirmed with $12,000 awaiting review and no dispute,
and the same balance with a proven $12,000 dispute. Check both scans
using a dispatch that already exists.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
