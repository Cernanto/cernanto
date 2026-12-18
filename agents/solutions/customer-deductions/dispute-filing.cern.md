# Authorized dispute filing

Type: interface

Submit a dispute packet for one deduction revision to the approved
filing address. Check the buyer, mandate, revision and disputed cents
at sending. The provider owns the approval and mandate. A caller
supplies the buyer, original reference, revision, amount, destination
and packet, never its own evidence of authority. Only the supplier's current approval can authorize that
packet and destination. Refuse stale or conflicting requests.

Return the existing dispatch on an identical repeat. Report refusal,
uncertainty, dispatch awaiting proof and confirmed filing separately.
Wait up to the supplied deadline for the receipt linked to the exact
dispatch. A send acknowledgment alone leaves the filing unconfirmed.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
