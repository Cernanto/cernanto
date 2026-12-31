# Chat router

Uses:

- interfaces/chat
- examples/workflows/helpdesk
- examples/workflows/refund-desk
- examples/workflows/order-status
- examples/sandbox/orders
- cernanto/config
- cernanto/decision

Route a chat message and report who handled it, which desk should
take the next message and whether the conversation is done.

Use the plane's chat provider, falling back to `examples/sandbox/chat`
when none is bound. Reply in the same thread. If there's no thread,
start one under the incoming message. An undelivered post is a normal
result. Continue routing without retrying or raising an error. If a
call itself throws, let the caller see the error.

Read both settings at the start of each call. Use any nonempty
`triage-channel` string, defaulting to `#triage`. For `idle-minutes`,
use 60 if the setting is missing or null. Otherwise convert the value
to a number and use any finite result, including zero for a blank
string. Fall back to 60 if the result isn't finite.

The message identifies the chat, sender, thread if any, and any desk
already handling the conversation. Recognize only the helpdesk and
refund desk. If that desk last spoke more than the idle window ago,
start fresh. Ignore both the old handler and the conversation history.

For an active thread or a conversation that follows a desk, ask the
provider for one batch of up to 500 messages from the beginning,
waiting up to one second. Ask for that thread alone when given,
or the whole chat otherwise. Exclude the incoming message itself.
A new channel post starts with no history. If anyone besides
the sender and the account has posted, a teammate has stepped in.
Post nothing, route to nobody and mark the conversation done.

Give the desk the text alone when there's no history. Otherwise
start with `Conversation so far:` on its own line. Put each earlier
message on a line as `<name>: <text>`, using `Assistant` for the
account. Leave a blank line before `Latest message: <text>`.
If the conversation already follows a desk, stay with it and post
its reply without classifying again, even if it couldn't answer.

Otherwise ask `What does the message ask for?` with the latest text
as `message` and the earlier lines alone as `conversation`. Use the
following choices in order, with their exact wording. An inconclusive
judgment is an error and must reach the caller.

`The message asks about the status or whereabouts of an order`
Send the latest text and the sender's chat handle to order-status.
Post the answer as is. Leave the conversation open with no handler.

`The message asks for a refund, a return or an exchange`
Look up the sender's orders by chat handle. In the shop's order,
take the first ID that appears anywhere in the latest message.
If none matches, do the same with the whole conversation. Ignore
case. Otherwise use the first order in the list, their latest.
Post the refund desk's reply and stay with that desk. If the sender
has no orders, hand a new request to a person. On an existing refund
thread, keep the handler and reply `I could not find an order of yours in the shop. A person will follow up.`

`The message is a question the company handbook might answer, about the company, its products or how things are done here`
Ask the helpdesk, post its answer and stay with that desk.

`Anything else`
Hand the message to a person. Post `<sender name> asked: <message>`
in the triage channel. Tell the sender `A person will follow up with you.`
and mark the conversation done. A finished conversation follows no handler.

If order-status found no order or the helpdesk couldn't answer on
the first choice, try once more without that handler. Hand anything
left to a person.

## Tests

Uses:

- examples/sandbox/chat
- examples/sandbox/orders

Play the customer through the sandbox chat as a second person, in a
channel of the tests' own naming, and read the posts back: a handbook
question, how many days of holiday and time off employees get (the
handbook covers holidays and time off, expenses, security, the tools
and the office), in a channel that already holds other people's posts; an order asked for and answered at once, the order
placed in the shop under that person's handle first; an order asked
about by a stranger the shop does not know, judged again and ending
with a person; a refund request that reaches the refund desk and keeps
the thread for the follow-up line, handed back as a conversation that
follows the refund desk; a teammate's message in the thread that ends
the conversation; and a conversation whose last message is older than
the idle window, judged afresh on its next message.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
