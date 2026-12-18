# Claim and plan history

Type: interface

Read a bounded page of claims or insurance plans and retrieve an
individual claim by its original id. Keep business identifiers,
facility references, status, dates, totals, currency and line amounts
where available. Preserve missing values. Never disclose member
names, reprice or release a claim. Separate missing from denied.
Support a named account. Reject invalid ids or limits outside 1 to 100.

## Tests

Read two claims on the test account. Retrieve one by its returned
id and compare the business identifier and amount. Read a nonempty
plan page and check the page bound. Include an invalid limit.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
