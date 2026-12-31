# Mira answers the shop

Uses:

- solutions/returns-and-warranty/care
- solutions/returns-and-warranty/simulation/messages
- solutions/returns-and-warranty/simulation/crm

Play only Mira's synthetic conversation on ticket T-7100, where
the first message, shoes, is already on file. Ask Care to handle
that message and allow one minute for the reply. While Care works,
wait for at least one message in the practice buyer outbox. Only
after finding the delivered shoes:clarify question for ticket
T-7100 addressed to mira@example.test, play Mira by submitting
“Please refund return 41.” to that ticket as customer mira,
reference number. Let Care finish the original conversation. Show
the actual question's subject, Mira's answer and the resulting shop
status. Never answer when that question is absent or undelivered.
Never initiate a payment yourself.

## Tests

Mocks:

- solutions/returns-and-warranty/care
- solutions/returns-and-warranty/simulation/messages
- solutions/returns-and-warranty/simulation/crm

Use a delivered clarification for the shoes message and confirm
the exact question, customer answer and status. No real accounts.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
