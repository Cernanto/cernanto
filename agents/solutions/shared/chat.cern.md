# Staff conversations

Type: service

Uses:

- solutions/shared/controls
- file:chat/data/people.csv

Implements: interfaces/chat

Keep staff conversations and threaded replies, starting with the supplied
roster. A channel begins with # and a direct conversation with @ and a
roster identity. The default account is care. Keep the sender, time,
mentions and original thread on each post. Show the roster and the
conversation history.

For run acme, system chat and the conversation as record, accept a staged
reply from a roster member with text and an optional thread. Apply each
once, acknowledge its actual outcome and wake only matching waits, including
a reply staged just before the wait. Preserve the original deadline.
Accept optional files on staff replies and show them in history.
A staged attachment uses the CLI's name, contentType and bytes. When
a file is unavailable, preserve size and unavailableReason instead.
Keep such messages visible to the attachment filter.

## Tests

Uses: solutions/shared/controls

Use #demo and care for the default account. A conversation that begins
with neither # nor @ is unreachable. Check a staged reply from lior, a wrong thread
and a duplicate while another conversation waits.

Check an incoming staff reply with two files including an empty one.
Check a file whose bytes are unavailable and a refused oversized post.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
