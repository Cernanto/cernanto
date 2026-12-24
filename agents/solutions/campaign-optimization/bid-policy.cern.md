# Price one Search keyword

Type: module

Propose the next bid for one Search keyword from its own results and
the limits of the approved plan.

Only an eligible, enabled, positive, on-sale keyword with an
explicit Manual CPC amount may increase. Require two complete
keyword days, each with the plan's minimum of qualified orders at
its maximum CPA or less. Increase by the plan's step in percent,
rounding down to whole micros. Reject unknown, inherited, zero,
malformed or excessive bids and a limit that is missing or zero.
Stop at the plan's maximum bid and leave the parent as it is.

## Tests

At 1200000 micros a 5 percent step proposes 1260000 under a 1300000 cap. Hold the same displayed inherited value. With a plan that asks for 40 orders a day, two days of 30 hold.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
