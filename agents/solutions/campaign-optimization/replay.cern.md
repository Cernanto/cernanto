# Replay campaign decisions

Uses:

- solutions/campaign-optimization/policy
- file:replay/data/venues.json

Evaluate one supplied frozen pool with the loaded policy. Report
the actual call ID, replay digest, linked policy digest and full plan.
Never use current time, a model, a credential or a live account.

For tryLimit accept just a nonnegative safe integer limit in EUR
cents representable exactly in micros. Use the supplied venues
fixture with only that limit changed and review it in both arrival
orders. Refuse disagreement on any decision field, including amount, reason and room.
Lead with a compact summary up to five lines: Calculated now,
submitted limit, available increase room after both current settings
and holds, each venue’s requested increase and who fits or waits, exact
remaining balance or shortfall and whether the two orders agree.
Then give the full evidence including the trace and both input
orders. Never change the fixture.

## Tests

Check the summary too. With €211.99 the opening room is €11.99,
River needs €12 and North receives €8. Do not count the existing
€200 as available.
At 21200 River gets €12. At 21199 North gets €8 and €3.99 remains.
At 20799 neither fits. At 22000 both fit. Check another amount,
a shortfall, a fraction, overflow and a negative limit.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
