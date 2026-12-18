# Supervisor sign-offs

Type: service

Implements: solutions/contractor-acceptance/signed-shifts

Uses:

- file:samples/shifts.csv
- solutions/shared/controls

Show the recorded crew, people, hours and supervisor sign-off for a
named shift. For run acme and system work-records, apply a staged
signed revision once by shift reference, even during a wait for a
missing signature. Return the signed record or expire at the supplied
deadline.

## Tests

Uses: solutions/shared/controls

## License

Copyright: 2026 Cernanto

License: Apache-2.0
