# Corporate action files

Read supplied synthetic ISO 15022 messages as native file bytes.
Distinguish an MT564 event notice or amendment, linked MT568 narrative
and MT567 processing status. Preserve the original text, event, account,
instruction and linkage references. Hold unsupported options, ambiguous
links, malformed sequences and unknown statuses.

Prepare an MT565 instruction or a cancellation of the exact earlier
instruction as a file for operations review. Require the reviewed event
revision, account, option and quantity. Distinguish a cancelled event,
a received request, refusal and final linked cancellation. Never transmit
a message or declare an instruction accepted from a file alone.

## Tests

Use paired synthetic instructions for equal quantities. Check a
cancellation linked to the other instruction and an acknowledgment
without final confirmation. Keep a narrative separate from an election.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
