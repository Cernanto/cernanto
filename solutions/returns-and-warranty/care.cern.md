# Customer care

Uses:

- solutions/returns-and-warranty/interfaces/customer-cases
- solutions/returns-and-warranty/interfaces/order-history
- solutions/returns-and-warranty/interfaces/question
- solutions/returns-and-warranty/returns
- solutions/returns-and-warranty/interfaces/notifications
- solutions/returns-and-warranty/authorization

Answer a signed-in buyer’s message by its recorded reference.
Verify the sender, ticket and order owner before reading or disclosing
order information. Use buyer refund authority for the meaning of a
confirmation. On an order with several returns, ask the buyer to
resolve a missing number or a disagreement between their own words
and the suggested number. Never substitute one for the other.
Check the new answer independently against the reading and ownership.
Preserve the exact original words for each decision.

Wait up to the caller's deadline, five seconds by default. On silence
or continued ambiguity record a pending handoff and alert staff once
by ticket reference. A late answer opens a fresh case. Keep private
notes separate. A clarification is a question in the conversation,
never a closing reply. Send it once and keep the request open until
the decision or handoff. Record exactly one terminal reply under
the original incoming message reference, unchanged. A repeat returns
that evidence without notifying again. Report verified payment facts.

## Tests

Uses:

- solutions/returns-and-warranty/simulation/crm
- solutions/returns-and-warranty/simulation/orders
- solutions/returns-and-warranty/simulation/messages
- solutions/returns-and-warranty/simulation/payments
- solutions/returns-and-warranty/simulation/scripted-reader

Use fresh message references in the same shop. For mira on T-7100
the shoes message “I sent the shoes back. Can you refund me?” is read
as jacket 42. Check a single clarification and the same pay_9100 balance
before “Please refund return 41.” The final account must have one €20
refund even if it already existed. Replay the request and compare
the outbox and receipt. Ask “Where is my refund for return 41?” with
a status reading. Separately check a foreign buyer receives no order facts.

On T-7018 let customer-1018’s question expire. Compare staff activity
with its starting count, the pending handoff under the original reference
and the unchanged payment after replay. Then send “Please refund
return 18.” as a new message with the matching new-return reading.
Compare its own completed reply to the single €27 refund on pay_9018.
Check final receipts, never assume an empty payment history.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
