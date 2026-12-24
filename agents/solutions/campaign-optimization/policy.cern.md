# Campaign policy

Type: module

Review every campaign in the pool before allocating an increase.
Consider eligible increases in the priority order of the approved plan.
Break a tie by campaign ID in ascending literal order.
Accept an increase only when the entire amount fits.
If the whole increase does not fit, defer this campaign and consider the next one.
Explain every deferral. If an expected campaign is missing, grant no increases in that pool.

Work in whole EUR cents. Require complete unique membership and
distinct budgets. A duplicate, unknown budget, invalid setting,
unrecognized member or bad priority invalidates the pool. Report
missing IDs separately. The plan's decrease threshold lies above its
maximum CPA and its smallest amount at or below its largest. Count
every current setting including paused ones and subtract open holds once. Never spend a pending decrease.
Preserve a positive shortfall when over the limit.

Hold a frozen, cooling, ineligible, shared or restricted campaign, and
one whose current amount is zero. Preserve a supplied exclusion. Only an independently verified pause
of an otherwise eligible unavailable occurrence can propose a pause.
For amounts require on-sale inventory and a closed-through day no
earlier than the minimum closed day. Use consecutive calendar dates
ending on the closed-through day. Never skip a missing, duplicate,
incomplete or unqualified day. Require a source revision, integral
nonnegative costs and at least the positive plan minimum of qualified
orders on each required day. Compare exactly without rounding CPA.

Require both of the last two complete days to meet the target before raising the amount.
At or below the plan's maximum CPA qualifies. Raise by 10 percent.
When both latest days cost at least the plan's decrease threshold per
order lower by 10 percent. Otherwise keep the current amount. Round changes toward the original
setting to a whole cent. A signed exception can change magnitude
only in the supported direction and needs both approvals. When the plan
asks for a manual review, an ordinary change needs both approvals too. Never
substitute the ordinary target for a refused exception. Block a
change beyond 25 percent or a target outside the plan's smallest and
largest amount.
Compare the final representable amounts in integer arithmetic.
Reject unsafe units, bad inputs and overflow. Return decisions in
stable priority order including original amounts, ordinary and
selected settings, increment, room before and after and reasons.
Hold, keep and defer leave the amount unchanged.

For a box-office notice, pause a campaign only when the whole instruction asks to stop that performance and the reading, signed closure and campaign mapping agree.
The only executable wording is “Stop the MAT-17 listing for 17 October 2026 at 14:00.”
with the actual approved identifier, day and time in those places.
A single following “Keep the EVE-17 listing for 17 October 2026 at 19:30.”
is allowed when it names another performance the venue lists, with its
own day and time. Match the whole message.
Require stop_listing, a literal quote of the stop reference,
authorization, eligibility, final close and unavailable inventory.
A wrong candidate is target_mismatch. Refer all other prose.

## Tests

At €120.01 the 10 percent targets are €132.01 and €108.01.
An €80 and a €120 budget share €212. River needs €12 first
and North needs €8 second. Try the opposite row order, one cent
less room, an exact fit, a missing campaign and a late correction.
Under a plan whose decrease threshold is €15, two days at €12 per order
keep the amount. A campaign at €0 is held and the others are reviewed.
Under a plan that asks for a manual review the ordinary €132 needs approval.
Check both a true and a negated pause, including two closed shows, and
a Keep sentence that names a performance the venue does not list.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
