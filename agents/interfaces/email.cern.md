# Email

Type: interface

An email account. Every operation takes an optional account name:
without one, act as the domain's default account; with one, act as the
account connected under that name. A name nobody has connected parks
the call until that account is connected.

Send a mail to a list of addresses, with optional cc and bcc lists, a
subject, a text body, an optional html body and optional attachments,
each with its name, contentType and bytes as native bytes (Uint8Array).
Allow multiple files up to 10 MiB in total, measured in original bytes.
Refuse more with a reason before sending anything. Preserve empty files
and binary data exactly. Answer whether it was delivered
(the provider accepted it), the Message-ID it went out with, and the
reason when it was not. A malformed or refused address is a normal answer,
not delivered, with the reason; only a transport failure is an error.

Reply to a received mail, named by its Message-ID, with a text, an
optional html and optional attachments. The reply goes to that mail's
sender, keeps its subject with the reply prefix, and is threaded so
every mail client shows it under the original. Answer as for a send. A
reply to a Message-ID the account never received is a normal answer,
not delivered, with the reason.

Wait for a mail: the first one, in order of arrival, after the
position given, that matches every filter given: the sender's address
(exact, case does not matter), a substring of the subject (case does
not matter), the Message-ID it replies to (named in its In-Reply-To or
References), and whether it carries an attachment. A position is a
mail, named by the Message-ID a previous wait answered, or a moment,
and either may lie before the call, so the wait answers from there,
history and live in one call, as far back as the account's record
keeps; the moment the call began when none is given; and a wait from
the position of a mail the account sent, the Message-ID its send
answered, begins after it, so a desk that mailed someone waits for
what comes after its own mail. Answer the mail, or null when the
timeout passes with no match; the timeout is five minutes when none
is given. A mail the account itself sent is not one that arrived, whatever the mailbox files it under, unless it was sent to the account's own address: arrival is the mailbox receiving mail from another.

Wait for mails: the same position, filters and timeout, and the most
to answer, a hundred when none is given. Answer the matching mails in
the order they arrived, at most that many, and the position to
continue from, which the next call hands back as its position: after
the last mail answered, or where this wait's window opened when none
was, so a follower misses nothing that arrives between two waits. An
empty list when the timeout passes with none.

A mail carries its Message-ID and the provider's own id, the sender's
address and name, the to and cc lists, the subject (empty when it has
none), the plain text (converted from the html when the mail has no
text), the html when it has one, when it was received, its
attachments in order and, when the account can tell, the agent the
mail is for: the agent that sent the mail this
one replies to, or else the agent that last wrote to this sender from
this account, both known from who asked the account to send; absent
when neither is known.

Each received attachment has name, contentType and original size in
bytes. Return bytes as native bytes (Uint8Array) when available up to
10 MiB per file. Otherwise keep the metadata, omit bytes and explain
why in unavailableReason. An empty file has zero bytes present.
Count metadata-only files when filtering. No public attachment field
takes or returns base64 text.

## Tests

One account of the implementor's own provider takes part, the default
one, writing to itself: its own address is learned the way the
implementor's own Tests section says, and every operation names no
account (the named reading is the same road under a name).

One scenario. The account sends a mail with two attachments to its own
address; a wait, started before the send and asking for an attachment,
answers it with both attachments' names, types, sizes and exact bytes
(including a zero and a non-UTF-8 byte), the account's own address
as sender and the agent that sent it. The account replies with a
different file and verifies its exact bytes and thread. A
wait, started before the reply and naming the original as the mail
replied to, answers the reply, whose In-Reply-To names the original
and which names the agent that sent the original. The account sends
an unrelated mail without attachments. A wait after the reply sees
the unrelated mail even though it arrived before the wait began.
A new wait with no position times out. A wait for attachments after
the reply also times out. From a moment before the first send, a
batch wait for attachments with limit one returns the original, then
the reply on resuming, with their exact files. Verify a filter for
mail without attachments as well. An invalid address and a reply to
a Message-ID the account never received both answer not delivered.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
