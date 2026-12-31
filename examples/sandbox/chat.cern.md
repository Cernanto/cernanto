# Chat

Type: service

Implements: interfaces/chat

One workspace with its channels and its people. A conversation is a
channel or a person, named by its id: `#` and the channel's name, or
`@` and the person's name, and either exists from the moment it is
first used. Every account name is a person in the workspace, the
default account being the person `acme`; a message addresses a person
when it names them with `@` as a whole name in any letter case,
replies under a message of theirs, or is in the direct conversation
with them; a person's own post is marked as their own and addresses
them too when it replies under their message or names them. Everything posted is kept and can be
read back, a conversation at a time. Every message an agent sends is
kept with that agent's id, and by it a message tells the agent it is
for: a message under a thread is for the agent that sent the thread's
first message, and a message in a direct conversation for the agent
that last sent there from the account. A person's answer arrives as a
post by that person: take it in as a message from a named person, in a
conversation, optionally under a thread, and answer its id.

Support the same optional files on a person's post as on an agent's
message or thread reply. Preserve native bytes and attachment metadata
in conversation history. Check the total size before recording a post.

Also offer a transcript of a conversation as just the message texts,
oldest first, one string per post including replies. If a minimum number
of messages is requested, wait for that many or for one minute, whichever
comes first, then return the transcript so far. With no minimum, answer
immediately.

## Tests

The conversation the tests use is a channel of their own naming. The
tests' own agent sends every post, so the reply under the first post
tells an agent it is for, and the first post tells none.

Exercise a person's reply with a file and inspect the thread in
history. Include an empty file. An over-limit post leaves no message.

Check the transcript of an empty conversation and the order of a post
and its reply. A waiting transcript must wake when the requested number
of messages arrives, including a message already in the conversation.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
