# Work acceptance

Type: service

Implements: solutions/contractor-acceptance/work-acceptance

Uses:

- file:work-orders/data/
- solutions/shared/controls

Show service orders, rates, premium approvals, remaining limits and
accepted tickets with their current revisions and replacement history.
Replace one or more current tickets together, retiring each predecessor
and charging only the difference against the cap. Enforce the current
order and ticket versions, unconsumed exception, crew and remaining
capacity at the same instant.

One replacement ticket can include both ordinary and premium hours.
Accept separate quantities for them, apply the two rates separately
and bind the premium quantity alone to its unused approval. Report the
two components and their combined amount on the replacement.

Recognize the same work by contractor, site, crew, period and predecessors
even if its new ticket number changes. Keep one acceptance reference
and show the verified replacement. Refuse partial or stale changes.
For run acme, system work-orders and the PO, apply a staged spend of a
positive number of cents once, preserving the independent reviewer’s
reference. Show that use in the remaining cap. Pause before committing
at replace- followed by the PO. Check for spend staged during the pause
and apply it before the final check. Keep the two originals active
when the full difference no longer fits.
On a lost-reply event commit the correction and then fail the call
with an ordinary transport timeout, without a hint about the outcome.

## Tests

Uses: solutions/shared/controls

On PO-1045 verify an opening 800000 cents accepted, 300000 available.
Replace WT-1 and WT-2 at 1100000 cents once, then rename the same
correction. Simulate stale work and insufficient headroom separately.
WT-1 earns 40 regular hours plus 20 premium hours on S-1 under N17.
WT-2 earns 40 regular hours on S-2. Require the two resulting amounts
of 700000 and 400000 cents.
Use another order for concurrent spend so it cannot change the
opening state of PO-1045. On PO-1046 measure the remaining amount,
stage a separate 200000-cent spend with a new event reference for
this test run and verify the exact decrease. Replay that reference
and prove there is no further charge. Use PO-1048 and WT-3 for a separate race. Confirm that changing
six regular hours to seven fits at first. Pause the replacement at
commit. While it waits, stage independent spending that leaves only
4000 cents. Release the pause even if the test fails. Check for
rejection, the still active original ticket, no replacement and
the exact 4000 remaining. Use unique event references and leave
no armed pause between tests.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
