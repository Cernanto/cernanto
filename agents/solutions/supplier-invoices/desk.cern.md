# Invoice desk

Uses:

- solutions/shared/incoming-mail
- interfaces/email
- interfaces/chat
- cernanto/config
- solutions/shared/purchase-evidence
- solutions/supplier-invoices/document
- solutions/supplier-invoices/entry
- solutions/supplier-invoices/pdf
- solutions/supplier-invoices/status
- solutions/supplier-invoices/credit

Resolve one billing message against its original PDF and verified
supplier. Keep the subject, body and attachment as evidence. Refer
unreadable documents, conflicting identities and bank changes to
accounts payable. Answer an inquiry only to a verified contact on file.

For a credit require the independently verified supplier credit,
including its original invoice and any printed goods receipt. For
a bill retain the proposed figures even when they contradict the page.
Submit the complete document for receipt allocation. Return the
decision, differences, calculated and printed totals, remaining units
and verified posting reference. Redelivery must preserve that result.

Refer a missing receipt to receiving at its deadline. A bill marked
“approval required” needs the designated approver’s reply on the
original staff thread and matching approval in purchasing for the
current revision. Before asking, check the posting history without
changing it. Recover an exact duplicate without asking again, hold
conflicting or unavailable evidence, and seek approval only for
a confirmed new bill. Remind once and escalate once. The staff-chat,
approver-id and escalation-id settings identify that route. Hold an
incomplete route, rejection, silence or stale approval.

## Tests

Uses:

- solutions/shared/inbox
- solutions/shared/purchasing
- solutions/shared/chat
- solutions/shared/controls
- solutions/supplier-invoices/scripted-reader
- file:samples/A.pdf
- file:samples/H.pdf
- file:samples/Q.pdf
- file:samples/C-4411.pdf
- file:samples/messages.json

Use a fresh Acme company. Require exactly 60 units remaining on
PO-1043, GR-2202 after holding A at 85500 versus 171000 cents.
Require exactly 30 remaining after H and 30 on replay. C-4411
reverses 20 units of 4411 on GR-2216. For H and C-4411 the first
delivery must return posted. A first duplicate or conflict fails
the test. The second must return duplicate with the identical
nonempty posting reference. Also try an unverified sender, an
unreadable file and a bank change.

For Q only, add the literal words “approval required” to every
covering message. Use new message references and short windows.
Before lior approves on #billing, try rejection, silence through
escalation to dana, a wrong sender and a wrong thread. At pause
post-Q stage approval on acme purchasing for PO-1043. Its detail
is the posted reply id in reference and revision 1. The event id
is separate. Inspect Q’s 20 units. Redeliver the approved bill
and compare its receipt and the staff thread count.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
