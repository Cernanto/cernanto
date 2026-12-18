# Business Central credit memos

Implements: solutions/customer-deductions/credit-posting

Uses: solutions/connections/business-central, cernanto/config

Apply a customer credit to the original posted invoices in the
sandbox posting account. Require a company operation enforcing
allocation uniqueness, posting and application together. Promotion
claims also require a conditional reservation in that same operation.
Refuse unsupported credits before creating a document. Retrieve the
posted credit and its application separately to verify the result.

## Tests

Uses: cernanto/config

Check an unknown allocation and reject a promotion without reservation
support. Only with allow-writes use a disposable test allocation and
prove two concurrent claims cannot consume the same allowance.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
