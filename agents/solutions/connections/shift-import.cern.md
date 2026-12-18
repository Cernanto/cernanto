# Signed work record import

Implements: solutions/contractor-acceptance/signed-shifts

Uses: solutions/shared/file-intake, cernanto/config, cernanto/auth, cernanto/webhook, npm:csv-parse@^7

Verify signed hours in the operator's shift export by crew, shift
and revision. Use the configured file account and trusted operator.
Honor only the current revision of the exact shift in this snapshot.
Refuse conflicting rows, negative hours and an untrusted source.
A static snapshot with no approval stays unresolved. For a changing
feed accept a verified operator notification through the deadline,
reread the trusted file and require a newer signed revision.
The sign-off flag describes the operator's record, never a verified
digital signature on an arbitrary upload.

## Tests

Uses: solutions/shared/sample-files

On the demo file drop use contractor-acceptance/samples/shifts.csv.
Compare S-1 at Mill-1 for North with a missing approval and an
unknown shift. Five people recorded 40 regular and 20 premium hours.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
