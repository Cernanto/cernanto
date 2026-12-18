# Gmail inbox for the desks

Implements: solutions/shared/incoming-mail, solutions/shared/sent-mail

Uses: examples/connections/google/gmail

Follow arrivals and verify sent copies in the selected Gmail mailbox.
The default mailbox is the primary login. Use internet Message-ID for the message
reference and the mailbox's continuation for the next batch. Preserve
the original thread, reply evidence and attachment failures. Exclude
sent-only copies from intake. Use Gmail thread and parent evidence
to match replies. Refuse a missing or ambiguous original. For sending
evidence check the actual Sent label and exact subject reference.
Treat a truncated search as incomplete.

## Tests

Uses: examples/connections/google/gmail

In the default test mailbox, send a unique message with a small
binary attachment to the account itself and reply to it. Verify
both originals by reference, their order on resume, their kinds and
the matching sent confirmation.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
