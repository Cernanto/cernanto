# Provider registration

Implements: solutions/provider-network-corrections/registration

Uses:

- file:registry/data/
- file:/solutions/shared/meadow.csv

Check the supplied synthetic provider number by its ten digits and
Luhn check digit with prefix 80840. Look up the registered group and
practitioner. Flag invalid or absent identifiers.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
