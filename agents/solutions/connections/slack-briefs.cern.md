# Slack creative publication

Type: job

Implements: solutions/campaign-optimization/brief-delivery

Uses:

- cernanto/auth
- npm:axios@^1
- solutions/campaign-optimization/creative-store

Only the approved Slack app and configured private workspace
and channel are eligible. Load credentials before spending the
authorized claim. Include its immutable reference in one direct
POST to slack.com/api/chat.postMessage. Disable retries and
redirects. Require ok, matching channel and exact ts. A lost
answer stays unknown. Never post again for the same revision.

Only the authorized publisher can spend the creative store's
publication claim for a reviewed revision. Record the returned
reference or uncertainty separately from the draft.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
