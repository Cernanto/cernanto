# Case answers

Uses:

- examples/workflows/case-facts
- cernanto/decision
- cernanto/llm
- interfaces/chat
- cernanto/config

A help desk that answers the questions it lists and hands every other
to a person. Given an order's id and a customer's question about it,
decide which one of these the question asks, or that it asks none of
them: where the order is, whether it was paid, or when its invoice is
due. A message that reports a problem (a missing or a wrong item,
damage, a double charge) or asks for an act (a refund, an exchange, a
change of the order) asks none of them. Answer the one it asks from the
order and its invoice, in a sentence a customer can read: its status,
with the day it was delivered or the day it is expected; paid or not,
with the amount; the invoice's due day, and the day it was paid when
it was. A question that asks none of them goes to a person on the support channel,
`#support` unless the configuration names another under `channel`,
with the question as the customer wrote it, and the answer says that a
person will follow up. Answer the words, and whether the desk answered
the question itself. Post on the plane's chat provider, with the
sandbox chat, `examples/sandbox/chat`, as the fallback when the plane
binds none. An order the shop does not have fails with `no order with
id <the id>` and the status 404.

## Tests

Prove the three questions it lists on seeded orders, each by the fact
its answer must carry: order A-1001 was delivered on 2026-07-06; order
A-1006 is not paid; the invoice of order A-1003 was due on 2026-08-25.
A question it does not list, why two notebooks arrived instead of
three, goes to a person.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
