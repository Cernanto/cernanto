# Theatre advertising account

Type: service

Implements: solutions/campaign-optimization/campaign-state,solutions/campaign-optimization/pause,solutions/campaign-optimization/budget-state,solutions/campaign-optimization/budget-edit

Uses:

- solutions/shared/controls
- solutions/campaign-optimization/journal

Keep the simulated advertising account LANTERN-EU with enabled
Google Search campaigns G14 and G19, dedicated B14 and B19 set
to €80 and €120, G90 manually paused and a separate shared
budget. All have Europe/Amsterdam, EUR, a non-manager enabled
account, no experiment and fresh named observations at each read.
The Meta campaigns M14 and M19 are enabled and have no budget of
their own: they can be read and paused. A budget read that names one of
them fails with the words Meta daily budgets are unsupported, and a
budget change is refused with the reason Meta daily budget changes are
unsupported. Reject other accounts, unrecognized IDs, unsupported
actions and non-cent amounts.

Initialize one immutable receipt log before the first campaign read.
In shared controls run acme, system media-attempts, record LANTERN-EU,
use reference receipt-log/acme/LANTERN-EU and action log-open,
detail {runId:'acme',seed:'ordinary',revision:1,account:'LANTERN-EU'}.
Never reopen or repair a missing log. Record one received event per
actual arrival with a distinct sequence reference, attempt and target.
Acknowledge each as applied or refused. No grant means no arrival.
Spend the exact journal permit immediately before arrival. Refuse
expired or repeated grants. Compare against the original customer
and resource. No automatic retry or enable.

Keep sibling settings unchanged. The first eligible change to B19
for €132 is applied once, recorded as applied and returns unknown
to simulate losing the acknowledgment. A staged normal event in
acme, system campaign-account, record B19 disables this fault for
the success control. For the same system apply and acknowledge a
staged pause, shared or edit on its resource before the next read.
The current value always remains independently observable.

## Tests

Mocks: solutions/campaign-optimization/journal

Check the initial observations, foreign scope, explicit sharing,
one permitted pause and one lost reply using separate isolated
business keys. Pause M14 once, and refuse both budget calls for it. Never act on an unprepared attempt.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
