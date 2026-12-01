# The two interfaces

`interfaces/email` and `interfaces/chat` are the mail and the chat a
process reaches people through: tell someone, wait for an answer. An
interface is a contract nothing runs: a workflow grants it, binds an
implementor by its id at run time, and switches providers without a
recompile.

| id                 | what it is                                                                                                                                                                            | what it shows                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `interfaces/email` | an email account: send, reply, wait for a mail by sender, subject, thread or attachment, from a mail or a moment, one at a time or a page at a time; a mail names the agent it is for | an interface with a `## Tests` section every implementor's compile runs   |
| `interfaces/chat`  | a chat account: send to a conversation or under a thread, wait for a message by sender, text, thread or mention, from a message or a moment, one at a time or a page at a time        | the same, for chat; a wait answers the account's own posts like any other |

**Who serves is one setting.** A workflow says `Uses: interfaces/chat`
and what it does with it. The provider is the interface's default,
`cernanto config interfaces/chat default=<an implementor>`, read at
each call, so a switch needs no deploy.

**The implementors here.** The sandbox's inbox and chat
(`examples/sandbox/inbox`, `examples/sandbox/chat`) are the first, and
`examples/connections/google/gmail` and `examples/connections/slack` are
the real ones. Your own provider joins with a source that names one on
its `Implements:` line: the compile holds its functions to the
interface exactly.

Every operation takes an optional account name: without one it acts as
the implementor's default account (named for its provider), with one
as the account of that name; an account nobody has logged in parks the
call until the operator answers the implementor's ask.
A wait answers from a position: the moment it began when none is
given, or the mail or message it is handed, or a moment, either of
them before the call, so history and live are one call, as far back as
the account's record keeps; the batch waits answer a page and the
position to continue from, so a follower misses nothing between two
calls. Five minutes is the default timeout and null, or an empty page,
is the timeout's answer. A mail or message names the agent it is for
when the account can tell: the one that sent what it replies to, else
the one that last wrote to that sender from the account; a router
leaves such a mail to the desk waiting for it.

The `## Tests` section of an interface is the family's knowledge: it
runs at every implementor's compile on the implementor's own provider
with one account, the default, writing to itself. The same tests prove
the sandbox's two and the real ones, each on a test account of your
own.

They are the two we recommend, and nothing requires them: an interface
is an ordinary agent, and another is written the same way.

`cernanto contract interfaces/email` prints an interface's functions
and the shapes they take and answer.
