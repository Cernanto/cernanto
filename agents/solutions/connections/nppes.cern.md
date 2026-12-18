# National provider registration

Implements: solutions/provider-network-corrections/registration

Read the public CMS NPPES registry by exact NPI through its version
2.1 JSON API. Validate the Luhn digit with prefix 80840 before lookup.
Keep individuals distinct from organizations. Never infer a group,
employment or staff identity from a shared address or a name.

## Tests

Uses: cernanto/config

Use the published organization NPI in the npi test setting.
Confirm its identifier and reject a changed check digit locally.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
