# Authorized Google Ads budget

Type: job

Implements: solutions/campaign-optimization/budget-edit

Uses:

- cernanto/auth
- npm:axios@^1
- solutions/campaign-optimization/journal

Use only a non-serving, explicitly qualified customer with
independent write authorization. Reject all other destinations.
Check the caller identity against the designated executor. Obtain
valid configured credentials and the complete immutable request
before claiming it. Atomically consume one matching journal
permission for that account, action, exact target and amount.
Check absolute expiry and remaining lifetime immediately before
sending, including the time asking and the earliest quota and
reporting boundary. Send once with a bounded timeout, no redirect
and no retries. A previously consumed permit, expired reply or
uncertain grant never permits a send. Report uncertainty after a
lost answer. Never compensate, enable or silently change scope.

Use Google Ads v25 with the configured OAuth bearer, developer
token and manager login customer when applicable. Only POST to
googleads.googleapis.com/v25/customers/{customerId}/campaignBudgets:mutate.
One budget update with the exact resourceName, amountMicros alone
and updateMask amountMicros. Keep micros as decimal strings.
Set exactly the approved positive whole-cent daily amount in micros.
Use partialFailure false. Validation alone is never a confirmed
mutation. Require exactly one matching result and preserve the
provider request reference. Never send local attempt IDs as
vendor idempotency headers.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
