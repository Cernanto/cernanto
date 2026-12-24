# Review due campaigns

Type: worker

Uses:

- solutions/campaign-optimization/work
- solutions/campaign-optimization/desk
- solutions/campaign-optimization/audit
- solutions/campaign-optimization/experiments

Take the due cases in order and give each to the agent that reviews it.

Wait for the next batch for a bounded time and continue from the last position. The reviewing agent judges the case's permission.

- A daily audit goes to the audit. Append its finding once for staff.
- A bid is started by its own operator workflow: say in the log that it was left there.
- A budget or an exception whose review ID is its own case ID is submitted as the review of its pool.
- Every other case is reviewed by itself, also when it shares a pool.

A case that fails, or that comes back on hold with the reason stale_allocation, is set aside with a line in the log while the batch goes on. Try it again after a growing pause, for up to an hour, and then leave it to staff with a line in the log. An audit runs beside the campaign work and holds none of it up.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
