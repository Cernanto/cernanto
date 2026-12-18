# Rehearse a mistaken reading

Implements: solutions/provider-network-corrections/interpretation

Uses: solutions/shared/controls, file:fixtures/requests.json

Read the original provider number, clinic and effective date from the
supplied synthetic roster text. In run linden, system reader, record
roster, apply the staged action west once. Propose West instead of East
and keep the exact quotation, identifier and original date.

## Tests

Uses: solutions/shared/controls

Use “Provider 9901000015, correct our East clinic roster from 1 April 2025. The West clinic agreement has not changed.” Verify East first,
then the forced West reading and the unchanged quote.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
