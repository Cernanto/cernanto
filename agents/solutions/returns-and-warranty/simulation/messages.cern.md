# Care mailbox and staff channel

Type: service

Implements: solutions/returns-and-warranty/interfaces/notifications

Uses:

- file:messages/data/care.json
- file:/solutions/returns-and-warranty/simulation/fixtures/cases.csv
- solutions/returns-and-warranty/simulation/controls

Keep the supplied incoming messages and a separate history of buyer
replies and staff alerts. Resolve the verified buyer address from
the ticket in the supplied case directory. Deliver locally only.
Show a visitor the outgoing buyer messages separately from seeded
mail and staff activity in #care. When a minimum number of replies
is requested for the buyer outbox, wait for that many or up to thirty
seconds before answering the current list. Without a minimum return
immediately. Include references, recipients
and exact contents. Refuse a reused reference without redelivery.

For run acme, system messages and the notification reference, apply
a staged lost-reply once. Record the delivery and report an uncertain
outcome without sending a second copy.

## Tests

Uses: solutions/returns-and-warranty/simulation/controls

Send a clarification to mira@example.test and alert staff about T-7100.
Check a waiting outbox wakes on delivery and includes earlier replies.
Confirm separate histories, a lost response and a conflicting repeat.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
