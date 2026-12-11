# cernanto/naming

Type: module

Say how the plane names an agent: what a namespace's name is, the whole
id the plane's records keep an agent under, and how a sentence and a
command name one. Every function here but `describe` is plain: it
answers a value at once, with no promise, and whoever uses it calls it
with no wait. `describe` is the module's one call.

## The rule as data

`describe` takes nothing and answers the rule itself: `pattern`, the
pattern a namespace's name matches, as the text
`^(?=.{1,63}$)[a-z0-9]+(?:-[a-z0-9]+)*$`; `defaultNamespace`, `default`;
and `platformNamespace`, `cernanto`.

## A namespace's name

AN AGENT IS TWO VALUES, its namespace and its id as that namespace
writes it. A platform agent's namespace is `cernanto` and its id begins
`cernanto/`; whoever names an agent by an id that begins `cernanto/`
names that platform agent, whatever namespace stands beside the id. A
NAMESPACE IS A NAME OF ONE SEGMENT: lowercase letters and digits with
single hyphens inside, 63 characters at most
(`^(?=.{1,63}$)[a-z0-9]+(?:-[a-z0-9]+)*$`).

`namespaceName` takes `namespace`, which may be absent, and answers the
namespace it names: `default` when it is absent, and the text as it is
when it is a namespace's name. Any other text, the empty text and a
text with a slash among them, is refused with exactly `"<namespace>" is
no namespace's name: lowercase letters and digits, with single hyphens
inside, 63 characters at most`.

## The whole id

AN AGENT'S WHOLE ID is the one text the plane's records keep it under:
its id when the id begins `cernanto/`, and `<its namespace>/<its id>`
otherwise.

`wholeIdOf` takes `namespace`, which may be absent, and `agentId`, and
answers the agent's whole id. It refuses two things, in this order. A
namespace that is no namespace's name is refused first, in the words
`namespaceName` refuses it in, whatever the id is. THE NAMESPACE
`cernanto` HOLDS THE PLATFORM'S AGENTS ALONE: an id handed with it that
does not begin `cernanto/` is refused with exactly `the namespace
cernanto holds the platform's agents alone: "<agentId>" is none of
them`, since its whole id would be a platform agent's.

`agentOfWholeId` takes `wholeId` and answers `namespace` and `agentId`,
the two values of the agent it names: for a whole id that begins
`cernanto/`, the namespace `cernanto` and the whole id itself; for any
other, its first segment and what follows the slash after it. A text
with no slash that does not begin `cernanto/` is answered as a
namespace with the empty text for its `agentId`.

`writtenFor` takes `wholeId` and `namespace` and answers the id as that
namespace writes it: a whole id that begins `<namespace>/` loses that
beginning, unless the namespace is `cernanto`; any other whole id is
answered as it is.

## In a sentence and in a command

`namedInSentence` takes `wholeId` and answers how a sentence names the
agent: the whole id, without the leading `default/` when its namespace
is `default` (`default/desk/router` reads `desk/router`).

`namedInCommand` takes `wholeId` and answers how a command of the cli
names the agent: `-n <namespace> <the id as that namespace writes it>`
(`-n staging desk/router`), and the id alone, with no `-n`, when the
namespace is `default` (`desk/router`) or the id begins `cernanto/`
(`cernanto/llm`). A text with no slash is answered as it is.

## Tests

`describe` answers the pattern above as its text, `default` and
`cernanto`. Every other function is proven on plain texts, called with
no wait.
`namespaceName` answers `default` for no namespace and `staging` for
`staging`; it passes a name of 63 characters, and refuses in the exact
words the empty text, `Staging`, `a/b`, `-a`, `a--b` and a name of 64
characters, each sentence carrying the text refused. `wholeIdOf`
answers `staging/desk/router` for `staging` and `desk/router`,
`default/desk/router` for no namespace and `desk/router`, and
`cernanto/llm` for `cernanto/llm` beside `staging`, beside `cernanto`
and beside no namespace; it refuses `config` beside `cernanto` in the
exact words, naming `config`, and refuses `cernanto/llm` beside `a/b`
as no namespace's name. `agentOfWholeId` answers `staging` and
`desk/router` for `staging/desk/router`, `cernanto` and `cernanto/llm`
for `cernanto/llm`, and `counter` with the empty text for `counter`.
`writtenFor` answers `desk/router` for `staging/desk/router` written
for `staging`, the whole id as it is for the same written for
`production`, and `cernanto/llm` for `cernanto/llm` written for
`staging` and written for `cernanto`. `namedInSentence` answers
`desk/router` for `default/desk/router`, and the whole id as it is for
`staging/desk/router` and for `cernanto/llm`. `namedInCommand` answers
`desk/router` for `default/desk/router`, `-n staging desk/router` for
`staging/desk/router`, `cernanto/llm` for `cernanto/llm` and `counter`
for `counter`.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
