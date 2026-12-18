# Buyer correspondence

Uses:

- solutions/sales-orders/confirmation-evidence
- interfaces/email
- solutions/shared/sent-mail

Send a verified order confirmation once to the registered buyer.
Include the order reference and current version in the subject and
the accepted part, packs, units, amount and outstanding quantity
in the message. Require a verified contact and version.

For an unclear change wait for an authenticated reply on the exact
proposal's thread until the deadline. Recover an uncertain send from
one matching sent copy or refer it to inside sales without resending.
When no mailbox is specified the default mailbox is the sender
and the source of sent evidence. Recover a prior confirmation by
order, recipient and version before sending, including on a repeat
without a named mailbox. A proposal is distinct from a confirmation.

## Tests

Uses:

- solutions/shared/sales
- solutions/shared/inbox
- solutions/shared/controls

Use the supplied orders. SO-170 belongs to W-1, contact
buyer1@example.test. Compare the confirmation, version and amount
in the default outbox before and after replay, including another
buyer and a missing order. Use SO-171 with W-11 for a lost
reply in the default mailbox. Check the original sent copy by
recipient, order and version before any retry.

For SO-172 use W-12 and buyer12@example.test. Compare no response
and a reply in another thread with short deadlines. Check the
unchanged order. A previous test may already have sent each
confirmation. One copy per order version must remain.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
