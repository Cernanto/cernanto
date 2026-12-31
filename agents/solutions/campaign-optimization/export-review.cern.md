# Theatre budget preview

Uses: solutions/campaign-optimization/policy

Read a synthetic theatre plan in JSON and an unquoted daily CSV,
both supplied as text. Accept only the columns campaign_id,
budget_id,day,cost_minor,qualified_count,complete,source_revision
in that order. Each row belongs to a distinct plan campaign and day.
Refuse unknown campaigns, mismatched budgets, bad or repeated dates,
unsafe or negative integers, missing revisions and flags other than true
or false. Keep incomplete days incomplete.

Use the plan's declared membership, plan settings, campaigns and
certified cutoff. Require the theatre profile, EUR cents and confirmed
ticket orders. Require the certified day and closed day to match.
The minimum closed day is five calendar days before the plan's local
as-of day. Apply the campaign policy to the whole pool. Show the
current and proposed totals in euros and one short line per campaign
with its name, old amount, new amount and reason. Never connect to a
live account or apply any changes.

## Tests

Uses:

- file:samples/portfolio/theatre.csv
- file:samples/portfolio/theatre-plan.json
- file:samples/portfolio/theatre-plan-650.json

With the original plan expect €510 to become €508 and with the €6.50
target expect €504. Check a duplicate day and an unknown campaign.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
