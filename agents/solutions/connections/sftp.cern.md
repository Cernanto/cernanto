# SFTP file intake

Implements: solutions/shared/file-intake

Uses: cernanto/auth, npm:ssh2-sftp-client@^13

Read the files visible to the sftp account within its login directory.
Require the intended host, port, username, private key and matching
SHA256 host fingerprint. Keep credentials and file contents private.

## Tests

On the local demo account read contractor-acceptance/samples/shifts.csv.
Check that S-1 is signed for North at Mill-1 with 20 premium hours.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
