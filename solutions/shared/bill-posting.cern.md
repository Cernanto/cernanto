# Receipt based posting

Type: interface

Post an invoice or credit in cents against the exact purchase order
revision and receipt lines. Require the legal entity, supplier, document
kind and number, currency, line numbers, quantities and prices. Each
invoice or credit line must identify the individual goods receipt as
well as its order line. Return that receipt id on every allocation in
the result, history and lookup. One order line may have several
receipts. A bill for one cannot use units of another. Include
any required approval and the original bill for a credit. Report the
allocated lines and reference, refusal or unknown outcome.

Look up a document by its full business identity with the original
allocations, and list the postings against a purchase order, including
released allocations. Distinguish a proven absence from an unavailable
lookup. Wait for a changed receipt on an order after a specified
revision until its deadline.

## Tests

With an authorized disposable receipt, submit the same partial bill
twice and race two different bills for the remaining quantity.
Compare the actual receipt allocations and the original posting
references. On a read-only account check refusal without a draft.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
