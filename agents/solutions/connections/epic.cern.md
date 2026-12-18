# Epic sandbox chart

Implements: solutions/medical-record-release/chart

Uses: cernanto/auth, npm:oauth4webapi@^3

Read the Epic nonproduction FHIR R4 chart with a registered SMART
standalone app. Use browser authorization with PKCE for the exact
issuer, audience and patient. Request only the supported read scopes
for encounters, document references, their content and consent when
available. Keep tokens and all patient data out of diagnostics.

Follow only authorized references on that server. Verify the patient,
encounter, original date, document status and restrictions before a
download. Preserve original bytes. Refuse an incomplete chart or
unverifiable association. A consent read grants no release authority.

## Tests

Uses: cernanto/config

Use the authorized sandbox patient, visit and document test settings
in place of the local hospital fixtures. Compare the matching note,
a wrong encounter and an out-of-scope patient. No disclosure or send.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
