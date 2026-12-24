# Pause a Meta campaign

Type: job

Implements: solutions/campaign-optimization/pause

Uses:

- cernanto/auth
- npm:axios@^1
- solutions/campaign-optimization/journal

Use the operator's pinned supported Meta Graph API version at
graph.facebook.com and its approved account token. Require an
allowlisted numeric customer and exact campaign association.
Never disclose a token or follow a foreign pagination URL.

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

Send one POST to the exact campaign object setting status
to PAUSED. Never mutate a parent or an ad set. Require a
successful API acknowledgment and preserve any diagnostic ID.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
