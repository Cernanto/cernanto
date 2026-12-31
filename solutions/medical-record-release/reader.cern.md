# Interpret a records request

Uses: cernanto/decision, cernanto/llm

Implements: solutions/medical-record-release/scope

Interpret the letter in its own words. A note given when the patient
went home can mean a discharge summary. Distinguish what the requester
already has from what they ask for. Quote the original without supplying
missing facts.

Decide which document kinds are requested
and whether the scope is ambiguous.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
