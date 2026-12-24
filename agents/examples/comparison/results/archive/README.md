# Earlier runs, 21 December 2026

These files preserve the first reports as recorded. Use the [current comparison](../../README.md) for the corrected examples.

- `policy.json` scored 49 of 60 loop months right in array order. Every input had filing dates out of sequence. Eight of the eleven misses matched the individual decisions and amounts under filing-date order. The old rate cannot establish model reliability. Some compiled timing records were also missing. The new generator uses stable filing order and keeps the expense on or before filing. The new scorer checks IDs, decisions, cents, rules, order and both totals.
- `one.json` includes the abandoned “unused” case. The third message says the goods are unused and the agent sees each message separately. Exclude those rows when assessing mistakes. The runner used a one-cent refund to probe state, which cannot distinguish no refund from an actual one-cent refund. The old date cases recorded no late refund in 29 loop trials and 27 compiled trials. Use the separate scripted test for a controlled mistake.
