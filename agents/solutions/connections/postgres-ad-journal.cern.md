# Campaign change register

Implements: solutions/campaign-optimization/journal

Uses:

- cernanto/auth
- npm:pg@^8

Require the runtime caller for the current transition. Reject
root, test, foreign and unexpected callers.

- solutions/campaign-optimization/desk opens and closes a case,
  reads its history and the open exposure, commits complete reviews
  and records decisions and shadow proposals.
- solutions/campaign-optimization/approvals opens and closes a case,
  claims, saves and reads its thread, records the replies and asks
  for eligibility.
- solutions/campaign-optimization/executor opens and closes a case,
  reads its history, and prepares and settles a pause or a budget.
- solutions/campaign-optimization/bid-executor opens and closes a
  case, reads its history, records its decision, proposes, prepares
  and settles its bid, and asks for eligibility again before it
  sends.
- The staff job consumes one posting claim, saves the thread that
  it started and reads its authorized parent.
- Only a named matching sender may consume a fresh dispatch, with
  the exact original evidence.

Do not grant a change after a lost database reply. Never return
a duplicate affirmative answer to an earlier claim.

Use the named postgres-ad-journal database account with its fixed role
in a private PostgreSQL client. Require a trusted CA and verified
hostname for remote TLS. Never accept SQL, credentials, a role
or a connection string as input. The campaign schema is installed
by the operator from campaign-sql. Only the fixed parameterized
routine campaign.journal(operation, arguments) is available.
Arguments are a JSON object keyed by the declared parameter names.
Read the JSON result in its declared type. No generic database
agent or fallback. Reject unvalidated data before returning it.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
