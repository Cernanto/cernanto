# Campaign export measurements

[Run the campaign notebook](../../notebooks/campaign-optimization.md). These frozen inputs are synthetic. No advertising account was connected.

## Compare and measure

Two cost targets on the same daily export gave these daily settings. A planned reduction does not free money for another increase.

| Ticket account     |  Now |   €7 | €6.50 | Explanation                                                                                               |
| ------------------ | ---: | ---: | ----: | --------------------------------------------------------------------------------------------------------- |
| Brand Search       | €120 | €132 |  €120 | €6 and €7 qualify at the original target                                                                  |
| Summer acquisition | €140 | €126 |  €126 | Both costs reach €12 per order or more                                                                    |
| Retargeting        |  €90 |  €90 |   €90 | Missing complete 9 October. Supply a certified replacement row and a new snapshot before reconsidering it |
| New customers      |  €80 |  €80 |   €88 | Brand uses all €12 at the first target. The pending reduction gives no credit                             |
| Matinee            |  €80 |  €80 |   €80 | Verified closure proposes a pause. The configured amount still counts                                     |

[Original rows](../samples/portfolio/theatre.csv) · [€7 plan](../samples/portfolio/theatre-plan.json) · [€6.50 plan](../samples/portfolio/theatre-plan-650.json) · [Observed costs and elapsed times](measurements.json)

## What if a provider changes or the model is missing?

Two recorded checks on synthetic data. No advertising account was connected.

### The reports come from PostgreSQL

The same compiled desk and policy reviewed the evening performance three times. Only the provider of the reports changed.

| Reports from                          | Daily amount             | Changes sent |
| ------------------------------------- | ------------------------ | -----------: |
| The simulated warehouse               | €120 → €132              |            0 |
| A local PostgreSQL database           | €120 → €132              |            0 |
| PostgreSQL, its permission taken away | None. The read is denied |            0 |

Both answers rest on the same days, closed through 9 October. Without its permission the desk had no reports to decide on, and nothing answered in their place.

### The analyst has no model

The analyst was given a provider that isn’t installed, so its report stayed unfinished. The replays of 10 and 1,000 campaigns and a review by the desk decided exactly as before. They made no model request.

The full records are [provider comparison](provider-swap.json) and [measurements](measurements.json) under `solutions/campaign-optimization/`.
