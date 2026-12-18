# SEC issuer filings

Implements: solutions/corporate-actions/issuer-filings

Uses: cernanto/config, cernanto/auth, cernanto/webhook

Read public SEC submissions by CIK and retrieve the exact primary
document by accession. Keep filing date, form and amendments distinct.
Use the organization and contact settings for SEC fair access.
Limit request frequency, honor backoff and follow only SEC archives.

Use the approved event mapping for custodian references and revision
order. For a wait, check mapped accessions first. Accept a wake-up
only from the firm's authenticated filing alert feed and confirm it
in EDGAR. Report an unconfigured feed explicitly. Direct public
lookups require neither a feed nor credentials.

## Tests

Uses: cernanto/config

Use the cik test setting for a public issuer. Read one listed accession,
check its document and reject a mismatched issuer. No alert subscription.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
