# Customer credit applications

Type: interface

Credit only the named invoice and shipment allocations. Check unused
quantities and current terms when applying the credit. For a promotion,
reserve the allowance at its current version and apply the credit
together. A shortage consumes no allowance. Refuse overlapping claims.

Recover the receipt by allocation even after an uncertain response.
An identical repeat has one result. Keep a stale refusal, an absent
receipt and an unavailable lookup distinct.

## Tests

For an authorized disposable invoice compare a repeated allocation
and two claims competing for the same allowance. Inspect both the
applied credit and remaining allowance. A refused credit cannot leave
a reservation. In read-only mode check refusal without a draft.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
