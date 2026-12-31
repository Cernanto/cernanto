# Review a local export

For the interactive demo, use the [campaign notebook](https://github.com/Cernanto/cernanto/blob/main/agents/solutions/notebooks/campaign-optimization.md). These shell commands are for the separate two-agent export download with the CLI and local runtime available. The offset from the latest day is five calendar days in the theatre sample and eight in mobile acquisition. Keep private inputs and reports outside Git.

```text
cernanto --context local namespace create campaigns
cernanto --context local deploy -n campaigns solutions/campaign-optimization/policy solutions/campaign-optimization/replay
runner=solutions/campaign-optimization/evaluate.mjs
samples=solutions/campaign-optimization/samples/portfolio
node "$runner" --namespace campaigns --shadow --input "$samples/mobile-d7.csv" --plan-file "$samples/mobile-d7-plan.json" --out "$HOME/campaign-review-mobile"
```

The runner also accepts JSON. Use aliases. Never include customer names or individual purchases. The local plane keeps calls in its traces. Review the retention settings before supplying any data.

1. Replace the aggregated rows with a redacted copy. Check the column map, dedicated budgets, eligibility, reporting basis, account zone and certified cutoff.
2. Compare recorded decisions against your existing automation.
3. Move one changing procedure to English, then compare a frozen period again.
4. Use a read-only reporting view for continuous shadow review.
5. Qualify any proposed change on an authorized test resource first. A replay alone never grants spending authority.

For the theatre sample use the same CLI and local plane. Choose new report directories on each run.

```text
node "$runner" --namespace campaigns --shadow --input "$samples/theatre.csv" --plan-file "$samples/theatre-plan.json" --out "$HOME/campaign-review-base"
node "$runner" --namespace campaigns --shadow --input "$samples/theatre.csv" --plan-file "$samples/theatre-plan-650.json" --compare-to "$HOME/campaign-review-base" --out "$HOME/campaign-review-650"
```

Open `summary.txt` to see €510 in current daily settings become €508, then €504 with a €6.50 cost target. The second summary also lists what changed since the first report: two settings, no data and no program. A corrected row would make it a separate historical scenario. Each run saves `decisions.csv`, `report.json`, `manifest.json` and `input.json`, the exact rows and plan it replayed. The mobile sample raises one €100 setting to €110. The recent cohort remains on hold.

The input is an array of objects or a CSV file with one row per campaign per day. The headers are `campaign_id`, `budget_id`, `day`, `cost_minor`, `qualified_count`, `complete` and `source_revision`. Use whole cents, account-local dates in YYYY-MM-DD form, nonnegative integer counts, true or false, and a revision alias. In the plan, map any different headers through `columns`. Keep every campaign including paused campaigns. Omit credentials, click records and person-level data. A campaign without rows holds by itself and its current amount still counts. The others are decided as usual.

The two schemas are `samples/portfolio/days-schema.json` and `samples/portfolio/plan-schema.json` under `solutions/campaign-optimization/`. Compare `one-day.csv` with `theatre.csv`. The first file has a single day, so the summary names the missing one: “Brand Search needs 8 October as well. Its 9 October cost was €7 per order.” `invalid-duplicate.csv` deliberately conflicts on the same identity and date. Resolve the conflict before replay. Choose `confirmed-ticket-orders` for the theatre profile and `first-paid-by-d7` for mobile. Use the supplied plan as your template and set your own limits in it. `lowerCpaCents` is the cost per order that lowers a budget. `minimumTargetCents` and `maximumTargetCents` are the smallest and largest daily amount a change may set. Add `"manualReview": true` when an ordinary change needs both approvals too.
