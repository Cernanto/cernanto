# Customer conversations

Type: service

Uses:

- solutions/returns-and-warranty/simulation/controls
- file:fixtures/cases.csv

Implements: solutions/returns-and-warranty/interfaces/case-arrivals, solutions/returns-and-warranty/interfaces/customer-cases

Receive a visitor's original message by ticket, unique reference,
signed-in customer and text. Use the supplied cases for verified buyers,
orders and reply addresses. Keep unverified contacts for review.
An identical repeat preserves the reference and original position.
Refuse a changed repeat.

For each ticket the first verified message opens a request. Until
a final reply or pending handoff is recorded, later messages from
that buyer clarify the same request, including messages received
before a wait begins. A clarification question is not a final reply.
The next verified message after a final answer reopens the ticket.

Keep new requests in intake order. Never publish a clarification as
a new request, even after the ticket closes. The conversation's own
positions include clarifications. A clarification wakes only its ticket
and buyer. Preserve each wait's deadline independently.

Accept staged messages as well as direct arrivals. For run acme,
system crm and record arrivals, take each staged ticket, customer
and text once in order, acknowledge it and wake matching waits.

Keep an idle event wait open to its original deadline without polling
or leaving a second wait behind. A direct message must wake the same
feed immediately. A reference-only wake carries no message and must
never become another request.

## Tests

Uses: solutions/returns-and-warranty/simulation/controls

Start with a fresh request on T-7100 from mira. Keep its intake
resume position and its own message position. Receive a clarification
before the conversation waits and another during its next wait.
Both reach that conversation. The next intake after the original
position must return a fresh request from a different ticket,
skipping both clarifications. Check the exact returned references.

Use only the supplied tickets. T-7002 through T-7006 belong to
customer-1002 through customer-1006 respectively. T-7001 belongs
to grace. Use a different ticket for each independent scenario and
fresh event references in every test run.

Check a wrong customer, a replayed reply, a fresh request after
completion, a staged message during a wait and two waits with
different deadlines. Start intake after the latest known request.
On a quiet feed a direct message must wake it before its deadline.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
