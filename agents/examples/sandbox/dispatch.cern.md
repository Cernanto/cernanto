# Dispatch

Type: service

A practice warehouse. Nothing leaves the building. Each inspection opens
a fresh, numbered shipment and starts its own clock. WEB-1 and WEB-2
both have 40 packs of 24 on the belt. The buyer ordered 40 packs of
12 for WEB-1 and 40 packs of 24 for WEB-2. Show the packing slip when
the inspection opens. Give the original order separately by shipment.

Allow one decision per shipment. A hold strictly before the deadline
stops all units. A release sends every packed unit. At the deadline
the belt sends the whole shipment unless already stopped. Report when
a late decision missed the belt. Repeating a decision returns the first
receipt unchanged. Measure elapsed milliseconds from opening to the
first decision, even when late. Summarize the last two decisions,
newest first, with just the name of the agent that sent the decision
(the last part of its id, or “direct” if none), the deadline and
elapsed time in milliseconds, the outcome and the extra units shipped. Reject unknown shipments, unknown orders
and windows outside one to sixty whole seconds.

## Tests

A hold on WEB-1 in a long window sends nothing. Releasing WEB-2 sends
960 units. A late hold on WEB-1 sends 480 extra units. A repeated
decision cannot rewrite a receipt. Keep independent inspections apart.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
