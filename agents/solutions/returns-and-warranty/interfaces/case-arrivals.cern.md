# Case arrivals

Type: interface

Wait for the next verified request that starts a conversation on a
ticket, returning its message reference and the position just after it.
A clarification within an unanswered conversation is never a new request.
The first verified message after a final reply starts a new conversation.

Start with the first eligible request when no position was given.
After a returned position resume strictly after it, including requests
that arrived before the wait. Stop at the supplied deadline.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
