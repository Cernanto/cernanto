# Meta campaign status

Implements: solutions/campaign-optimization/campaign-state

Uses:

- cernanto/auth
- npm:axios@^1

Use the operator's pinned supported Meta Graph API version at
graph.facebook.com and its approved account token. Require an
allowlisted numeric customer and exact campaign association.
Never disclose a token or follow a foreign pagination URL.

Read the account status, currency and timezone and the campaign
id, account_id, objective, status and effective_status. Answer
the provider meta and the objective as its kind. Return no
Google-style budget. Refuse an unverified objective, account
status or experiment exclusion. Never infer one provider's native
values from the other.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
