# Close a reporting window

Uses:

- solutions/campaign-optimization/report-feed
- solutions/campaign-optimization/report-store

Import a bounded report for one scope, dates, grain and pair of
source revisions. Stage every page with its stable identity. The
pages count from 1 without a gap.
Refuse partial, conflicting or repeated cursors and mixed scopes.
Publish only a reconciled full slice against the expected prior
manifest. An interrupted import leaves the earlier view visible.

## Tests

Mocks: solutions/campaign-optimization/report-feed,solutions/campaign-optimization/report-store

Check a complete two-page import then a repeated cursor.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
