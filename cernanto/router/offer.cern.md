# cernanto/router/offer

Type: module

Uses: cernanto/naming, cernanto/schemas, cernanto/controller/state

Say what the agents of a namespace offer the world: for one agent, a
folder or the whole namespace, each agent's functions with their names,
their words and the schemas of their arguments and their answers, read
from the plane's agents record and the agents' contracts.

## offerOf

`offerOf` takes `namespace` and `path` and answers `{agents}` or
`{refused: {status, message}}`.

THE PATH says which agents, as an address does after its namespace:

- the empty text is every agent of the namespace;
- a text that ends in a slash is A FOLDER, every agent whose id begins
  with that text;
- any other text is ONE AGENT, the agent of exactly that id.

In the namespace `cernanto` the ids are `cernanto/` and what the path
names, since a platform agent's address leaves out what its namespace
says already; a text that is no namespace's name is refused 404, `no
namespace "<namespace>"`, and so is a namespace the plane has not: one
that is neither `default` nor `cernanto` nor among the `namespaces` the
agents record lists, `the plane has no namespace "<namespace>"`.

THE AGENTS are read from the plane's agents record, without their
contracts: by the state module's read of one agent without its
contract where the path is one agent, and by its read of one
namespace, once, where it is a folder or the namespace. An entry so
read carries `contractHash`, the sha256 hex of its contract's text, in
place of the text. An entry that
carries a `form`, and an interface, is never offered. One agent that is
not there, or is not offered, is refused 404, `no agent "<the path>" in
the namespace <namespace>`, and where agents stand under that path as a
folder the words go on, `; "<the path>/" is the folder of the <how
many> agents below it`. A folder and a namespace with no agent to offer
answer an empty list.

Each agent is answered `{agentId, type, description?, contractHash?,
document?, functions}`, in the order of their ids: `agentId` as its
namespace writes it, `type` its entry's (a service where the entry
names none), `description` the entry's when it has one, `contractHash`
the entry's own, `document` the first id
of its `implements` that begins `openapi:`, when it has one, and
`functions` what it offers, below.

## What an agent offers

A SERVICE, A TASK AND A JOB offer the functions their contract
declares, said as schemas. THE SCHEMAS ARE ASKED BY THE CONTRACTS'
HASHES: every `contractHash` of the list in one ask of the schemas the
schemas module holds. For a hash it holds none of, and for those
alone, the contract's text is read from an agent of the list that
carries that hash, the state module's read of that agent's contract,
and those texts are handed to the schemas module in one ask, which
turns them and keeps what it made. SEVERAL AGENTS MAY CARRY ONE HASH,
the implementors of one interface among them: where the read of one
answers nothing, or a text of another hash, the next agent of the
list that carries the hash is read, until one answers the text of
that hash or none is left. AN AGENT WHOSE OWN READ ANSWERED NOTHING OR
A TEXT OF ANOTHER HASH left the plane or moved to another contract
after the list was read: that agent is read again, once, and offered
by what the second read holds, and not at all when it is there no
more. THE ANSWER IS OF THE AGENTS AS THE LAST READ HOLDS THEM: where
the one agent a path names is there no more, or is offered no more,
after its second read, the answer is the refusal of an agent that is
not there, in the same words. An entry with no `contractHash` declares nothing. A function is offered when it is one of the
entry's `functions`, has an `input`, and is neither `secret` nor a
`stream`. Each is answered `{name, tool, description, returns?,
throws?, examples?, parameters, input, output?}`: `parameters` the
names in the contract's order, each `{name, optional}`, optional where
the `input` does not require it, and the rest as the schemas say it.

A MODULE offers its functions the same way, each with one more
parameter, `in`: the agent to run the function inside. Its `input`
gains the property `in`, a text whose `enum` lists the choices and
whose `description` reads `The agent to run this module's function
inside: one of the agents that link it. Left out, the module runs by
itself.`, and its `parameters` gain `{name: 'in', optional: true}`
last. The choices are the services, tasks and jobs of the namespace
with no `form` whose entry's `composition` names the module's whole id,
by their ids as the namespace writes them, sorted; with none the
property is left out and the function is offered without it. The
function's `module` is true. A module asked for alone reads its
namespace as well, once, for those choices.

A WORKER offers one function, `run`, of no parameter: its `input` is
`{type: 'object', properties: {}, additionalProperties: false}`, it has
no `output`, and its `description` reads `Runs this worker's program
again, from the top. The plane already runs the worker by itself; this
starts one more run of it.` and, after a blank line, the entry's
`description` when it has one. The function's `worker` is true.

An agent with nothing to offer is answered with no functions.

## The names

`tool` is the name a function is offered under in a list, the same
today and after any deploy, whatever other agents stand beside it:

1. The agent's part is its id below what the path chose: nothing for
   one agent, the id after the folder's text for a folder, the whole
   id for the namespace (in `cernanto` the id after `cernanto/`). Its
   segments are joined by `_`.
2. The function's part is its name with every `_` written twice.
3. The name is the agent's part, a `_`, and the function's part; the
   function's part alone where the agent's part is nothing.
4. A character that is none of `A-Z`, `a-z`, `0-9`, `_`, `-` and `.`
   is written as its code point in lower-case hex between two hyphens,
   so `$` is `-24-`.
5. A name longer than 128 characters is its first 119, a hyphen, and
   the first eight hex digits of the sha256 of the whole name.
6. The name `wait_for_call` is the list's own: a function that would
   get it is offered as `wait_for_call-`.

## Tests

The agents these tests name are the plane's own, deployed wherever the
tests run. `cernanto/controller/waits`, a service, asked alone, offers
its `mark` under the tool `mark`, with a closed `input` of no property
and an `output`; asked as the folder `controller/` of `cernanto`, the
same function is the tool `waits_mark`; asked as the whole namespace,
`controller_waits_mark`. `cernanto/naming`, a module, offers its
functions with `module` true. `cernanto/documents`, an interface, asked
alone is refused 404 for no agent. The path `controller` alone, the
controller's own id, answers the controller and not the agents below
it. The path `trace/reader` alone, a folder's name with no agent of
that very id offered, is refused 404 in the words that name the folder
`trace/reader/`; a path of a random name is refused 404 plain, and the
same name with a slash answers an empty list. A namespace that is no
namespace's name is refused 404, and so is a name of the right form,
made for the test with a random suffix, that the plane has not, in its
own words.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
