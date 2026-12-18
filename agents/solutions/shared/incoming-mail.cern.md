# Incoming mail

Type: interface

Read a received message by mailbox and message reference with the
original text, sender, time, thread and inbound attachment bytes.
Each InboundAttachment has name, contentType and original size in
bytes. Return the original bytes as native bytes (Uint8Array), including
empty files. If unavailable or larger than 10 MiB, keep the metadata
with unavailableReason instead of bytes. Preserve file order. Never
return base64 text. Use the same fields in a batch as on a direct read.
Wait for an inbox batch (waitForInboxBatch) until the deadline for the
next arrival after a given position in that mailbox.
Include earlier arrivals after that position and return the position to
resume from. Distinguish a reply to an active thread from a new request.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
