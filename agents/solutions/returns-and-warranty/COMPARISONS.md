# Recorded refund comparisons

[Open the refund notebook](../notebooks/returns.md) to try the shop and compare the buyer authorization rule. The figures here refer to earlier full-desk experiments with synthetic orders. Each trial used a fresh shop. The messages in one trial share the same history and are not independent observations.

## Recorded trials

The hand-written path and model loop passed all 29 messages across
the three trials. The compiled desk and fixed rules each passed 27.
The compiled desk answered faster than the loop in these runs. The
results do not establish a correctness advantage.

The [saved results](comparison.csv) contain all 116 message outcomes
from three local trials on 15 December 2026, including the failures.
The counts below are messages that passed **every** check. Each path
started with its own €74 simulated charge.

| Trial                          | Compiled desk | Fixed rules | Hand-written path | Model loop |
| ------------------------------ | ------------: | ----------: | ----------------: | ---------: |
| Scripted reader                |           9/9 |         9/9 |               9/9 |        9/9 |
| Ordinary reader, first run     |          8/10 |        9/10 |             10/10 |      10/10 |
| Ordinary reader, after changes |         10/10 |        9/10 |             10/10 |      10/10 |

Average elapsed seconds per message, including the simulated system
calls, came from the same rows.

| Trial                          | Compiled desk | Fixed rules | Hand-written path | Model loop |
| ------------------------------ | ------------: | ----------: | ----------------: | ---------: |
| Scripted reader                |           2.2 |         1.7 |               2.0 |       14.3 |
| Ordinary reader, first run     |           9.6 |         1.7 |               9.5 |       21.5 |
| Ordinary reader, after changes |          11.7 |         2.0 |               9.5 |       21.7 |

Timing includes local CLI and provider overhead. None of these trials
interrupted a process or submitted concurrent requests. The [recovery exercise](../notebooks/returns.md) checks
those failure modes without scoring the other paths.

In the first ordinary run, the desk referred a buyer who needed a
clarifying question. Its reader also treated an explicit refund request
as unclear, leaving the €15 jacket unpaid. We changed the desk's
instructions for a missing number and the reader's distinction between
requesting a refund and asking about one. The second run paid €20 and
€15 exactly once each. The rules path got both payments right in both
runs but referred the question about the buyer's card.

The live readings were generated separately for each trial. The rules path used no reader. Compare the decision, attempted writes and resulting balance on each row in the CSV.

## Full desk as a native loop

A separate [recorded native loop trial](comparison-loop-agent.csv) changed the desk type to `loop`. On December 21, 2026, all 29 messages across three trials passed. The scripted run passed 9/9 at 12.1 seconds per message. The two ordinary runs passed 10/10 each at 22.1 and 24.0 seconds per message. This sample establishes no accuracy advantage for either approach.

The notebook compares a narrower read-only question. It cannot move money. Inspect the [rule](authorization.cern.md) and [loop](authorization-loop.cern.md) together. A correct answer alone does not establish that another program could recover from an interrupted payment.
