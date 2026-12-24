# Case facts

Uses:

- examples/sandbox/orders
- examples/sandbox/inbox

Everything the shop holds about a customer's case, to read and never
to change. Answer an order by its id, as the shop holds it, with its
invoice. Answer a customer's orders by their email address or by
their chat handle, latest first. Answer the mails about an order: of the mails the company's
mailboxes hold, received and sent, the ones whose subject or text
names the order's id, oldest first, each with who sent it, when, its
subject and its text. An order the shop does not have fails with `no
order with id <the id>` and the status 404.

## Tests

The seeded shop holds order A-1012 with its invoice, and one mail
about it, from Jonas Berg. Lena Fischer's orders are two, the later
one first, by her email address and by her chat handle, `lena`, alike.
No mail names order A-1002. Order A-9999 is not there.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
