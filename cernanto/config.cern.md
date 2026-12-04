# cernanto/config

Uses: cernanto/documents

Keep the plane's configuration: every setting under the place of the
agent that reads it, written by the operator and read by that agent by
its bare name, and each interface's default implementor. Values are
plain JSON; the credentials of accounts belong to cernanto/auth, and
the keys the plane's own engines need are settings here like any
other. THE WHOLE CONFIGURATION IS SECRET: every ask's parameters and
answer carry the os module's `Secret` mark, a token and a channel name
alike, so no trace at either end carries a key, a value or a listing.

## The key

AN AGENT IS TWO VALUES, its namespace and its id as that namespace
writes it. A platform agent's namespace is `cernanto` and its id begins
`cernanto/`; whoever names an agent by an id that begins `cernanto/`
names that platform agent, whatever namespace stands beside the id. A
namespace left out is `default`. A NAMESPACE IS A NAME OF ONE SEGMENT: lowercase letters
and digits with single hyphens inside, 63 characters at most
(`^(?=.{1,63}$)[a-z0-9]+(?:-[a-z0-9]+)*$`). A function handed a
`namespace` that is not such a name, the empty text and a text with a
slash among them, refuses it before it reads or makes anything from it,
with exactly `"<namespace>" is no namespace's name: lowercase letters
and digits, with single hyphens inside, 63 characters at most`: a name
of several segments would name another namespace's agent.

A key is `<place>/<name>`: a place, then a slash, then the name of one
setting. A place is an agent's id, a linked module's id, or an agent's
id followed by `/tests` for its tester; a name is one segment. The
whole key matches the agent path rule of the plane, lowercase words
joined by hyphens and segments joined by slashes,
`^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$`, with at
least two segments: `cernanto/trace/retention-minutes`,
`cernanto/assistant/codex/api-key`, `workflows/helpdesk/bot/channel`,
`connectors/jira/tests/project`. A key is split at its last slash into
its place and its name. A key that is not of this shape (one segment
alone, a dot, an uppercase letter, an empty segment) is refused in
words naming the shape, `<agent id>/<name>`. A name carries no
structure; what has parts is a value with fields. The one reserved
name is `default` (THE DEFAULTS below). A key is of a namespace, its
agent's: the same key names another setting in another namespace.
WHETHER AN ID BEGINS `cernanto/` IS ASKED OF THE AGENT'S ID AND OF NO
LONGER TEXT: the key `cernanto/mode` is the setting `mode` of the agent
whose id is the one segment `cernanto`, an agent of the namespace the
key is read in, `cernanto/tests/probe` the setting `probe` of that
agent's tester, and `cernanto/llm/model` the platform agent
`cernanto/llm`'s, of the namespace `cernanto` wherever it is read.

## The place of a caller

An agent never spells its place: the calling agent comes on the call as
its two values, the os module's `caller` answering its `namespace` and
its `agentId`, and its place is that id in that namespace, exact, a
linked module's its own id. The two verification forms are the one
exception, and the call states the agent they stand for beside the
caller, as `target`, an id of the caller's namespace: a caller
whose id is that agent is its test form and reads that agent's place,
so a live verify proves the agent as deployed, with the values the
real agent reads; any other caller the call states a target for is the tester, and its
place is `<the target's id>/tests`, where the operator sets the fixtures
a tester needs (`connectors/jira/tests/project`); a tester reads that
place alone, and nothing the operator set for the agent it tests.

## The records

Reach the plane's records through cernanto/documents, bound with no
name, so the plane binds its implementor. A failure of the documents to
answer is a retryable failure in its words. Read the records fresh on
every ask.

One record per setting: THE SETTING at a key of a namespace is the
record `config/setting/<the namespace>/<the key>`
(`config/setting/staging/desk/router/channel`), and a platform agent's,
whose id carries its namespace already, the record
`config/setting/<the key>`
(`config/setting/cernanto/trace/retention-minutes`,
`config/setting/cernanto/assistant/codex/api-key`), its string the
value's JSON text, written through this agent alone. A record that does
not exist is a setting that does not stand; one whose string is not
JSON fails the ask naming the record. Write a record by compare-and-set
against exactly what was read, up to about twenty rounds, then fail
retryable naming the record; removing a setting removes its record,
against what was read. A value that serializes past 65536 bytes is
refused naming the cap. A name spelled `__proto__`, `constructor` or
`prototype` is refused in words. A read of a key answers its setting,
or null when none stands.

THE SETTINGS OF A PLACE are the records one listing of the place's own
prefix answers, the prefix of a setting's record up to its name, whose
key carries one more segment and no other, the name: a key with a
further slash (`config/setting/cernanto/assistant/codex/api-key` under
`config/setting/cernanto/assistant/`) is a deeper place's and is left
out. A NAMESPACE'S SETTINGS are one listing of
`config/setting/<the namespace>/`, each record's key after that prefix
split at its last slash into its place and its name; the namespace
`cernanto`'s are the platform agents', whose places are written with
the `cernanto/` they begin with. EVERY NAMESPACE'S SETTINGS are one
listing of `config/setting/`, the first segment after it the
namespace's name. Every place that has a setting is in its mapping
whatever word its id is, an agent named `constructor` like any other:
an id is a key of the mapping, and never a word the mapping carries of
its own.

THE STARTER'S SETTINGS. A plane started with a machine file of its own
may name settings before any agent serves, and `cernanto-agent` lays them in
every copy's mark. Before every ask is answered, read the mark, the
file `materialized.json` in this copy's working folder, with the file
system's own read, and take the `settings` entry of its `machine`
object (`machine.settings`), a mapping from a key to its value. A mark
that cannot be read, or that names no settings (every plane an operator
runs), is the end of it: nothing more is read. An entry's key is the
text after `config/setting/` in the name of the record it is for, the
record's own spelling: write each entry into that record, and leave an
entry whose value already stands equal (compared as JSON text) as it
is, so an ask on a plane whose settings stand writes nothing. An entry whose
key is not of the key's shape is passed over. They are settings, read
and listed like any other, and the starter's file is the word for the
keys it names: an operator's write of one is put back at the next ask.

## The defaults

An interface is an agent with one setting, `default`: the implementor a
consumer gets when it names none. It is a setting like any other, its
record the one of the key `<the interface id>/default`, a JSON string
holding the implementor's id. Two write it: the host job seeds
the platform's defaults at a fresh plane's bring-up, each by a write
resting on absence, and the operator sets, changes and removes them
(`cernanto config cernanto/decision default=cernanto/decision/jev`).
`defaultOf` takes `interfaceId` and an optional `namespace`, the two
values of the interface, and answers `value`, the default's id or null;
any caller may ask it, since which implementor serves an interface is a
fact of the plane and no secret.

A DEFAULT'S VALUE IS AN AGENT'S ID, the one value here that names an
agent, AND IT IS KEPT AS IT IS WRITTEN: the implementor's id as the
interface's namespace writes it, which is that namespace's own agent or
a platform agent. So it carries no namespace of its own, and whoever
reads it reads it in the namespace of the interface. The default of an
interface whose id begins `cernanto/` names a platform agent: a write
of it with a text that does not begin `cernanto/` is refused with
exactly `the default of <the interface's id> names a platform agent, an
id under cernanto/, not "<the text>"`. A value that is no text is stored
as it is. `defaultOf`, `configGet` and `configList` answer what is
stored.

## The agent's road

An agent reads its own settings by their bare names, and reads nothing
else: `setting` takes `name` and answers `value`, the value at
`<the caller's place>/<name>`, null when none stands; `settings` takes
`names`, a list, and answers `values`, a mapping from each name to its
value, each name's record read once for the whole ask, a name repeated
answered once. A
name with a slash or a dot is refused in words: "a setting is one word
under your agent; another agent's value comes through its function".
A TESTER'S READ, one whose place is `<the target's id>/tests`, of a
name under which no setting stands is refused with exactly `the
setting "<name>" is not set at <place>; set it: cernanto config
<the place's words> <name>=<value>`, the last word `<value>` spelled
so; a `settings` ask is refused for the first such name in the order
asked. The sentence names the place as a person reads it: `<place>` is
the place alone when its namespace is `default` or `cernanto`
(`desk/router/tests`, `cernanto/config/tests`), and `<the
namespace>/<the place>` otherwise (`staging/desk/router/tests`); THE
PLACE'S WORDS, what the cli takes after `config`, are the place alone
when its namespace is `default` or `cernanto`, and `-n <the namespace>
<the place>` otherwise (`-n staging desk/router/tests`).
An agent writes nothing: the configuration is the operator's to write,
and an agent's own durable state is its records. The agent's two
functions refuse the operator's ask (one with no calling agent) in
words naming the operator's road.

## The operator's road

THE OPERATOR is an ask with no calling agent, or one whose calling agent
is `cernanto/gateway`, which speaks for the operator. The operator
speaks keys through three verbs of its own, each the operation of the
plane's API of the same name, refused to any other calling agent in
plain words naming the agent's road:

- `configGet` takes `key` and an optional `namespace` and answers
  `value`: the setting at the key, or null.
- `configSet` takes `key`, `value` and an optional `namespace`; a null
  or absent value removes the setting; it answers `present`, whether a
  value now stands at the key.
- `configList` takes an optional `place`, `namespace` and
  `allNamespaces` and answers `configuration`.

THE NAMESPACE is `namespace`, and `default` when it is absent; a key
whose agent's id begins `cernanto/` is the platform agent's whatever
the namespace. THE NAMESPACE `cernanto` HOLDS THE PLATFORM'S AGENTS
ALONE: in it, a key, a place or an interface whose agent's id does not
begin `cernanto/` (`config/name`, `cernanto/name`) is refused before
any record is read or written, exactly `the namespace cernanto holds
the platform's agents alone: "<the agent's id>" is none of them`, since
such a key would name the record where the platform agent
`cernanto/<the agent's id>` keeps its settings. A key that is not of the key's shape is refused as it
was handed in. EVERY NAMESPACE AT ONCE NAMES NO ONE PLACE: `configList`
asked with `allNamespaces` true beside a `place` that is not empty is
refused: `every namespace at once names no agent: ask for "<place>"
with its namespace`. A SETTING IS KEPT UNDER ITS AGENT, WHATEVER
NAMESPACE THAT IS: this agent does not know which namespaces the plane
has made, so a verb asked with a namespace reads and writes under that
name whether or not the plane lists it.

`configList` with a `place` answers that place's mapping from names to
values, its `default` among them, empty when nothing stands; a `place`
that is the empty text is no place, and the listing answers as it does
with none. With no `place`, it answers A NAMESPACE'S SETTINGS, the
namespace's alone, as a mapping from each place that has a setting,
written as the namespace writes it, to its mapping. With
`allNamespaces` true and no `place`, it answers a mapping from each
namespace's name to that namespace's own mapping of its places, and
`namespace` is not read.

## The runtime's seam

The hand-written runtime binds an interface's implementor for a consumer
that names none by asking `defaultOf` with the interface's two values,
`interfaceId` and `namespace`, and reads `value` off the answer, an id
it reads in that namespace; and it reads the trace retention
off the record `config/setting/cernanto/trace/retention-minutes`, a
JSON number: that parameter, that field and that record are a contract
the runtime speaks by hand, kept as they are. The host job reads its
own two settings the same way, off their records.

## Tests

The live plane's configuration is the operator's truth and stays as it
is; the tests write nothing. The tests' own place is this agent's
tester's, `cernanto/config/tests`, where the operator sets one fixture
on every plane the tests run on, `probe`, any JSON (`cernanto config
cernanto/config/tests probe=ok`). They prove: `setting` of `probe`
answers what the operator set there, and `settings` of `probe` alone
answers it under its name; `setting` of a name nothing stands under is
refused in the exact words, which carry that name and this tester's
place; `settings` of `probe` beside such a name is refused the same
way; a
name with a slash or a dot is refused in words; `defaultOf` of
`cernanto/llm-prompt` answers a string, the default the host job seeds on
every plane, with no namespace and with the namespace `cernanto` alike;
`defaultOf` of `llm-prompt` with the namespace `cernanto` is refused in
the exact words of THE NAMESPACE `cernanto`, naming `llm-prompt`;
`configGet`, `configSet` and `configList` refuse an agent caller in
plain words. The operator's verbs are proven by the plane's own tier,
which makes namespaces and settings of its own.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
