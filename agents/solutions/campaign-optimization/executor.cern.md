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

Send one decided pause or budget change to the advertising account, after checking again every fact it rests on.

Only solutions/campaign-optimization/desk may hand over a case. The simulated company, principal lantern-simulation of account LANTERN-EU with no pinned policy digest, takes it from any caller.

### A change that was already sent

Look for it first, also when the case's permission has ended. Return a settled one as it stands. For one still open read the account: when it shows the requested state settle it as observed_unattributed, and otherwise as unknown.

### Check again

A change needs an admitted case and a current permission in execute mode with no freeze, the case's unchanged mapping, and the linked policy's digest where the permission pins one. A real account always pins it.

Read the tickets by the case's occurrence ID, and the campaign: enabled, in an enabled account, with no experiment. On Google it is a Search campaign. On Meta it can only be paused. The tickets are in public sale, in their window, with none held or in a basket.

A pause needs the case recorded as verified, its final signed close, and tickets with none available. Check a notice's own words once more, reading them as a stop of the case's performance with the event ID as the quote. A signed closure stands on its own authority.

A budget change needs tickets on sale and the amount that the stored review selected for this campaign. The budget belongs to this campaign alone, is daily and in EUR, and still shows the amount the review started from, so a person's edit stands with the reason setting_changed. Read the campaign's certified days again, three of them ending on the pool's closed-through date: their manifest is the pool's snapshot, in its currency and time zone. Review this one campaign with the policy, with its live amount and its own hold as the whole limit, and require the selected amount again. An amount that needs approval has every approver's signature on this revision.

When a check fails, close what the case has not sent and answer closed with that reason. A reading that only grew too old leaves the change for the next call, and the answer is held.

### Send and settle

A pause is one change for its account, campaign and close. A budget change is one for its allocation, budget and reporting window. The evaluation holds every observation and ends at the earliest of the permission's deadline, 60 seconds after an observation, and the next midnight in the account's time zone.

Hand the matching setter the account, the resource, the amount in micros and the attempt's ID. The setter spends the permission to send.

Then read the account again, also when the setter's answer was lost. The change is confirmed when the setter acknowledged it and the account shows it, refused when the setter refused it and the account shows the state before, observed_unattributed when only the account shows it, and unknown otherwise. Settle it so with the setter's reference and return the state, its reason and the attempt.

## Tests

Mocks: solutions/campaign-optimization/work,solutions/campaign-optimization/availability,solutions/campaign-optimization/campaign-state,solutions/campaign-optimization/budget-state,solutions/campaign-optimization/performance,solutions/campaign-optimization/journal,solutions/campaign-optimization/pause,solutions/campaign-optimization/budget-edit

The tester is a caller of the simulated company, whose campaigns are G14 for MAT-17 at occurrence T14 and G19 for EVE-17 at occurrence T19 on 17 October 2026.

The verified notice BO-18, “Stop the MAT-17 listing for 17 October 2026 at 14:00.”, pauses G14 once and is confirmed. The verified closure HALT-M14 pauses M14, a campaign on Meta with no budget, in the same way. A pause of a Google campaign of another kind than Search closes, and the setter is left alone.

PACE-19 selected €132 for B19 from €120 with a hold of €12. Its pool carries no days of its own, and the certified days are at €9, €6 and €7 per order. It sends 132000000 micros once and is confirmed. When a person set B19 to €140 while it waited, the setter is left alone and the proposal closes with setting_changed.

A change in the state sending is settled from the account after the admission has expired, and the setter is left alone.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
