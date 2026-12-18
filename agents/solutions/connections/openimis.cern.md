# openIMIS claim evidence

Implements: solutions/provider-network-corrections/claim-history

Uses: cernanto/auth, npm:axios@^1

Read claims and insurance plans from the authorized openIMIS FHIR
R4 service. The openimis account identifies the baseUrl, username
and secret password. Respect page limits and reject redirects.
Require HTTPS outside loopback and keep credentials and private
records out of diagnostics.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
