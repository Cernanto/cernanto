# FHIR R4 chart

Implements: solutions/medical-record-release/chart

Uses: cernanto/config

Read the selected patient’s visits, document references and original
files from one FHIR R4 server. Use base-url, defaulting to the local
demo at http://127.0.0.1:8090/fhir. Require HTTPS outside loopback.
Limit references to that server and reject uncertain patient or visit
matches. Recognize discharge summaries by LOINC 18842-5. Honor security
labels and preserve missing names.

Report consent status and covered visits separately. Consent alone
does not authorize disclosure. Keep document contents private.

## Tests

Read AUTH-001 for PT-001 from the local server. Verify both visits.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
