# Slack campaign approvals

Type: job

Implements: solutions/campaign-optimization/staff-notices

Uses:

- cernanto/auth
- npm:axios@^1
- solutions/campaign-optimization/journal

Only the approved Slack app and configured private workspace
and channel are eligible. Load credentials before spending the
authorized claim. Include its immutable reference in one direct
POST to slack.com/api/chat.postMessage. Disable retries and
redirects. Require ok, matching channel and exact ts. A lost
answer stays unknown. Never post again for the same revision.

Require approvals as caller. On every read obtain the saved
canonical thread from the journal for this authorized delivery
before querying conversations.replies. Require the current
workspace, proposal, deadline, channel and parent ts. Preserve
timestamps as strings. Use overlapping oldest and latest bounds
and inclusive true. Restart the same interval on cursor expiry.
Return original message identities and sender IDs. A reply alone
does not authorize any operation.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
