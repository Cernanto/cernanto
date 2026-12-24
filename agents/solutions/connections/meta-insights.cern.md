# Meta campaign insights

Implements: solutions/campaign-optimization/report-feed

Uses:

- cernanto/auth
- npm:axios@^1

Use the operator's pinned supported Meta Graph API version at
graph.facebook.com and its approved account token. Require an
allowlisted numeric customer and exact campaign association.
Never disclose a token or follow a foreign pagination URL.

Read act_{accountId}/insights for the approved level, time range,
attribution settings, daily increments and action definition. Preserve
date_start, campaign or ad ID, spend as exact currency micros and
the selected outcome count. Never sum unrelated actions. Reject
unsupported breakdowns or ambiguous units. Resume from the returned
after cursor only during this extract.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
