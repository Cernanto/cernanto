# Approval

Type: service

Accept an approval request with a name and a time limit in
minutes, wait for a person to approve or reject it by name, then
answer their decision. If the time limit passes first, answer that no one decided
in time. A decision for a name no request is waiting under is ignored,
and a decision settles the earliest waiting request of its name; another request
under the same name waits for a decision of its own. The request's own deadline
signals when the time limit passes or when the call is cancelled.
On either signal that exact request leaves immediately. Only reaching
the time limit counts as expiry. A cancelled request can never consume
a later decision or remove another request with the same name.
Time limits may be fractional minutes. Round the deadline down to
whole milliseconds, counting zero or less as immediate expiry.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
