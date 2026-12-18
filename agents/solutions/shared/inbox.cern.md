# Company mailboxes

Type: service

Uses:

- solutions/shared/controls
- file:inbox/mail/

Implements: interfaces/email, solutions/shared/incoming-mail, solutions/shared/sent-mail

Keep an inbox and sent copies per account. Load the granted messages
and their attachments into their named mailboxes. Addresses are
the account name at acme.example.test, with default as the default
mailbox. Deliver locally to simulated recipients and retain outgoing
mail for inspection. Expose the mailboxes and their history including
thread references and sent copies.

Use the same native file fields for delivery, replies, sent copies,
inbox history and incoming batches. Preserve multiple attachments
in order. Missing bytes must never turn into an empty file.

For run acme, system inbox and the mailbox as record, take staged
arrivals with sender, subject, text, optional attachments and
a reply reference. Apply each event once and acknowledge with the
message reference. A matching wait takes earlier arrivals from its
position and new ones while waiting, keeping the original deadline.

On a quiet mailbox keep one event wait open until that deadline.
Never poll, shorten the wait or leave a second wait behind. Direct
uploads and local deliveries wake that same mailbox immediately.
When needed, signal the delivery on its event stream by reference
alone. A wake carries no content and creates no additional mail.
Recheck after a real arrival without extending the deadline.

A staged file carries name, contentType and bytes in the CLI attachment
format. A file unavailable at source may instead carry size and
unavailableReason.
A lost-reply event accepts the next send but reports its outcome as
unknown. Keep proof searchable by the reference in the subject.
For confirmation evidence count only an actual order confirmation
to that recipient for that exact order and version. A proposal or
question on the same version is never a sent confirmation.

Also accept a newly received document directly from the demo visitor.
Take the file itself as a native byte argument, its filename, sender,
mailbox, subject, covering text and message reference. For a PDF
preserve its exact bytes as an application/pdf attachment. Refuse
an empty file or a file without a PDF header. Make it an ordinary
inbound message available immediately to readers and waiting workers.
A repeated reference with identical contents returns the same message
reference. Refuse a changed repeat. Never deliver to external recipients.

## Tests

Uses: solutions/shared/controls

The default address is default@acme.example.test. Exercise the staged
arrival of an attachment while another mailbox waits, a duplicate and
a reply on a thread with an earlier position. Check one sent copy after
an unknown result.

Receive a PDF with non-text bytes. Compare its bytes in the received
message to the input and check exactly one arrival after replay.
Try two different files under one reference and reject an empty file.

Begin a long batch wait on a quiet mailbox before the upload.
The direct PDF must arrive promptly and once. Repeat with a local
send during a filtered mail wait. A second mailbox stays quiet until
its own staged arrival. Check the saved position after a quiet expiry. Send both “Order
SO-170 proposal, version 1” and “Order SO-170 confirmation, version 1”
to the same address. Only the second provides confirmation evidence.

Stage a message with a binary file, an empty file and a metadata-only
file. Require the same names, sizes, contents or reasons on a direct
read and in the batch. Check a refused oversized send has no effect.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
