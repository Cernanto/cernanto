# Rehearse a mistaken reading

Implements: solutions/contractor-acceptance/interpretation

Uses: file:samples/submissions.json, solutions/shared/controls

Read the recorded Riverbend sheet by its exact text. On the North
submission the contractor is Riverbend Services (V-109), site Mill-1,
order PO-1045. The predecessors are WT-1 and WT-2 for week 17, shifts
S-1 and S-2. Record 80 regular hours and 20 premium hours under N17.
Keep the exact approval printed on a submitted copy. If the
approval sentence is missing or unreadable, keep the other fields
and report the approval as ambiguous. A changed crew, supplier or
shift must remain visible in the reading. Refer incomplete sheets
with the missing fields rather than dropping the submission.

For run acme, system ticket-reader and record North, the staged action
swap substitutes S17 for N17 once, preserving the actual quotation.
Otherwise return the correct evidence.

## Tests

Uses: file:samples/submissions.json, solutions/shared/controls

Read the first supplied sheet twice. Check N17, stage the swap, then
check S17 with the original N17 quotation and both predecessor numbers.
Remove the approval sentence from a copy and compare its hours and
uncertainty. Replace the approval with S17 and change the vendor
to V-103 on separate copies. Compare the literal identifiers.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
