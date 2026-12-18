# Plan-Net provider directory

Implements: solutions/provider-network-corrections/public-directory

Uses: cernanto/config

Read the public FHIR R4 directory selected by the directory setting,
peak for Peak Health or hap for HAP. Refuse other destinations.
Read its capability statement and report which searches it supports.
Identify the client for the directory. Resolve the exact organization
and follow the advertised practitioner roles, organization affiliations
and locations. Preserve network, site and source dates. Follow only
continuations and references at that directory.

Refuse unsupported searches or ambiguous group identity. Keep
unpublished dates unknown. Public reads only.

## Tests

Uses: cernanto/config

Use the group test setting at the selected directory. Check a
supported lookup and an unsupported search. Never substitute demo
sites for absent results.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
