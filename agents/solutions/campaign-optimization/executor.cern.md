# Apply a campaign decision

Uses:

- solutions/campaign-optimization/work
- solutions/campaign-optimization/availability
- solutions/campaign-optimization/campaign-state
- solutions/campaign-optimization/budget-state
- solutions/campaign-optimization/performance
- solutions/campaign-optimization/policy
- solutions/campaign-optimization/journal
- solutions/campaign-optimization/pause
- solutions/campaign-optimization/budget-edit

Recheck an approved pause or budget change before sending it to the advertising account.

Reject an empty case ID. Only solutions/campaign-optimization/desk may hand over a case, with one exception. For other callers, reject any account except LANTERN-EU before reading permissions. There, require principal lantern-simulation and no policy digest on the permission. Read the history, then return blocked for bids and audits.

### A change that was already sent

Before checking expiry, find the latest attempt that spent its permission or left the prepared state. Include cancelled attempts. Never send any of these again.

Return confirmed, refused, observed_unattributed, operator_applied or operator_refused as recorded. For any other sent attempt, read the account. A match alone can't tell us who made the change. Settle it as observed_unattributed if the account shows the requested state, or unknown otherwise. Keep the attempt's reference.

### Check again

For a new change, refuse a case that isn't admitted under this ID. Open its record and check again for a send that happened in the meantime.

The admission and permission must both be current, authorized and in execute mode, with no freeze. Match the admission ID, plan and proposal revision, including the approval thread's revision if present. Match every pinned digest to the one linked under solutions/campaign-optimization/policy. A pin on either permission or admission suffices. Only account LANTERN-EU with principal lantern-simulation can omit both, even when the desk calls.

Read the tickets by occurrence ID, the campaign, and for a budget change the budget and review pool. Then read the case again. Check that it's still admitted and that the mapping revision, account, campaign, budget, occurrence and closure haven't changed. Use the current case details.

Close on any refusal in a ticket or campaign reading. Require tickets for this occurrence or event, known availability, public sale in progress and no holds or baskets. Match the campaign and account IDs. Both must be enabled, with no experiment on the campaign. Provider `google` allows only Search campaigns, regardless of the capitalization of Search. Provider `meta` allows pauses only.

Now check the time of each reading, including any budget reading. Return held if a timestamp is unreadable or at least 60 seconds old. Only the timestamps determine freshness.

For a pause, require a verified case or its already prepared pause, a final signed close with a close ID and no tickets available. Recheck a notice's original words against the policy with intent `stop_listing`. Use the event ID as both candidate and quote for this performance. A signed closure stands on its own authority.

For a budget change, close on a budget reading with a refusal. Require tickets on sale and a daily EUR budget that belongs to this campaign alone. Match the account, plan, budget ID and the campaign's budget ID if present. Require a stored selection for this exact budget. Only keep returns no_change. Close any selection other than keep, raise or lower with its own reason.

For a raise or cut, compare the live amount in micros as written with the exact decimal text of the starting amount in micros. Any difference, even extra leading zeros, closes the proposal with setting_changed. Leave the person's edit in place.

Find the campaign in the pool. Read the three certified days ending on the pool's closed-through date, rejecting an invalid date with an error. Match the snapshot, currency and time zone. Give the policy only days in that window and let it judge completeness. Review just this campaign, using the live amount plus its own hold as the entire limit and no other holds. Require a complete result and the same target for this budget ID. If either review needs approval, check this revision for every listed approver's signature. An empty list requires none.

### Send and settle

Identify a pause by `pause:<account>:<campaign>:<close>` and a budget change by `budget:<allocation>:<budget>:<minimumClosedDay>:<closedThrough>`. Keep the close ID and ticket observation ID separated by a colon as the pause manifest. For a budget use the pool snapshot.

Record each observation's ID and time, with values in the forms `available=<value>`, `enabled=<value>;status=<status>` and, for a budget, `amountMicros=<amount>`. The evaluation ends at the earliest of the two permission and admission deadlines, 60 seconds after the oldest observation, or the next midnight from now in the account's time zone. Hold stale readings or an expired attempt for another call with status held. For other failed checks close the unsent proposal and return closed with the reason.

Recheck expiry before beginning an attempt. Close an expired admission or permission. Hold if only the observations or midnight deadline have expired. If the returned attempt already spent its permission or left prepared, settle it as above.

Match the prepared key, action, account, resource, amount, policy digest, admission, mapping revision and plan to the new evaluation. On a mismatch, close the proposal with the reason `the prepared attempt no longer matches` and return the existing attempt's details. If the prepared attempt has expired or either set of readings is stale, hold it and return those details too.

Send the prepared account, resource and attempt ID to the matching setter. A budget also requires the target in micros. Only the setter spends the permission to send.

Read the account again even if the setter's answer was lost. Let a read error reach the caller. For both new and earlier attempts, read by account and resource ID. A reading with a refusal or mismatched IDs proves neither state. Only a setter reply for these IDs can confirm or refuse a change.

If the requested state is visible, report confirmed with an acknowledgment, even without a reference, or observed_unattributed without an acknowledgment. Report refused only when the setter refused and the previous state is still visible. Otherwise report unknown.

Keep the setter's reason and reference on settlement even if its IDs didn't match. If the setter's reply was lost, use the reason `the setter's answer was lost` with no reference. Log the action, case and result after a send.

Return the status, reason and linked policy digest. Include the attempt ID, resource ID and any target in micros only when reconciling a sent attempt or after beginning an attempt, even if that attempt mismatches or expires. Omit all three for blocked cases and checks that stop before that point. Take the delivery ID from the case history, using the updated history after settlement or closure.

## Tests

Mocks: solutions/campaign-optimization/work,solutions/campaign-optimization/availability,solutions/campaign-optimization/campaign-state,solutions/campaign-optimization/budget-state,solutions/campaign-optimization/performance,solutions/campaign-optimization/journal,solutions/campaign-optimization/pause,solutions/campaign-optimization/budget-edit

The tester is a caller of the simulated company, whose campaigns are G14 for MAT-17 at occurrence T14 and G19 for EVE-17 at occurrence T19 on 17 October 2026.

The verified notice BO-18, “Stop the MAT-17 listing for 17 October 2026 at 14:00.”, pauses G14 once and is confirmed. The verified closure HALT-M14 pauses M14, a campaign on Meta with no budget, in the same way. A pause of a Google campaign of another kind than Search closes, and the setter is left alone.

PACE-19 selected €132 for B19 from €120 with a hold of €12. Its pool carries no days of its own, and the certified days are at €9, €6 and €7 per order. It sends 132000000 micros once and is confirmed. When a person set B19 to €140 while it waited, the setter is left alone and the proposal closes with setting_changed.

A change in the state sending is settled from the account after the admission has expired, and the setter is left alone.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
