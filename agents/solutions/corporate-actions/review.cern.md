# Offer review

Uses:

- cernanto/config
- solutions/corporate-actions/issuer-filings
- solutions/corporate-actions/interpretation
- solutions/corporate-actions/custody-offers
- solutions/corporate-actions/holdings
- solutions/corporate-actions/election

Review an issuer amendment against the current custody terms for
the same event and revision on feed-id. Check the original assignment
of options and price independently. The supplied form quotes cash
before stock. Hold an unknown format, inactive offer, stale revision
or conflict. A held review starts no election. Skip accounts without
an eligible holding.

Return a preview for an explicitly empty selection. Otherwise hand
each eligible selected account, or every eligible holding when none
was specified, to election once per revision within the custody cutoff.
Report reviewed terms, discrepancies and accepted handoffs.

## Tests

Uses:

- solutions/corporate-actions/positions
- solutions/corporate-actions/filings
- solutions/corporate-actions/announcements
- solutions/corporate-actions/scripted-reader
- solutions/corporate-actions/custodian
- solutions/shared/controls
- file:samples/offer-2.txt

Use feed-id alder. Revise EV-1 to offer-2.txt on notices. Compare
a reader swap on record offer, a stale revision and a preview.
Try empty, omitted, duplicated and ineligible selections. On AC-1
owner-1 signs “Offer 2 C1 600” at the position's current revision.
Inspect the original 1,000 shares and handoffs. Cancel another
event separately.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
