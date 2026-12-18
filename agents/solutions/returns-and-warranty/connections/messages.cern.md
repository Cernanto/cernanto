# Company email and staff chat

Implements: solutions/returns-and-warranty/interfaces/notifications

Uses:

- solutions/returns-and-warranty/interfaces/customer-cases
- interfaces/email
- interfaces/chat
- cernanto/config

Send a buyer reply to the sole verified address on the ticket.
Send staff only the case reference in staff-chat. Hold a missing
or ambiguous route. Include the reference
for reconciliation, keep the actual provider's receipt and leave an
uncertain result for staff without resending.

## Tests

Uses: solutions/returns-and-warranty/simulation/crm

Mocks: interfaces/email, interfaces/chat

Use the simulated case T-7100. Compare the buyer’s mailbox and
the private staff conversation after a lost reply and a replay.
The mail and chat accounts may be live, so exercise simulated sends.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
