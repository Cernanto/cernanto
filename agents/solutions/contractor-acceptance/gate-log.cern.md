# Site access

Type: service

Implements: solutions/contractor-acceptance/site-access

Uses:

- file:gate-log/data/
- solutions/shared/controls

Show the independently recorded head count and gate interval for a
crew on a shift. Honor staged corrections of entry and exit times
once in run acme, system gate-log and the shift reference.

## Tests

Uses: solutions/shared/controls

Use S-5 and crew East for entry and exit corrections. Repeat the
lookup and compare the interval and event acknowledgments. S-1 and
S-2 must retain their original hours for the North correction.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
