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
the real ones. `solutions/shared/inbox` and `solutions/shared/chat`
provide the company simulations. Your own provider joins with a source that names one on
its `Implements:` line: the compile holds its functions to the
interface exactly.

## Attach a file

Email and chat take a list of files. Each item has a name, a content
type and native bytes. In the UI use the paperclip to upload a file or provide its URL. In the CLI, `--file` supplies the whole item,
including the name and type. Use `--file` on the bytes field alone
when setting the other fields yourself.

From `agents/`, with the sandbox providers deployed in a disposable
namespace, send the same synthetic PDF to the billing team and the
chat channel. Replace `NAMESPACE` with that namespace.

```sh
cernanto call -n NAMESPACE examples/sandbox/inbox send \
  'mail:={"to":["billing@acmeledgers.example"],"subject":"Invoice","text":"Please review."}' \
  --file mail.attachments.0=examples/sandbox/purchasing/data/invoices/HK-77812.pdf
cernanto call -n NAMESPACE examples/sandbox/chat send chat='#billing' text='Please review.' \
  --file attachments.0=examples/sandbox/purchasing/data/invoices/HK-77812.pdf
```

For a second file repeat the flag with index `1`. Email replies take
`attachments.0` directly. A chat reply adds the original post's id in
`thread`. A single or batch wait can filter on `hasAttachment`, even
for a file whose bytes could not be retrieved.

The sending limit is 10 MiB across all files. An incoming file has a
size in bytes. If a file exceeds 10 MiB or cannot be read, check
`unavailableReason` and retain its metadata. A present zero-length
file is different from a missing file. When migrating an older agent,
pass the native `bytes` field through to the next agent. Remove any
manual conversion of mail attachment data to or from base64.

## Accounts and waits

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
