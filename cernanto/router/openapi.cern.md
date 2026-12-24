# cernanto/router/openapi

Type: module

Uses: cernanto/naming, cernanto/packages, cernanto/router/offer, cernanto/controller/state, npm:yaml

Write the OpenAPI document of what stands at an address of the plane's
API: one agent's functions, a folder's or a namespace's, or the
document an agent's author wrote, with the address it is served at put
in, ready for an application, an API tool or a generator of clients.

## documentOf

`documentOf` takes `namespace`, `path`, `origin` and `token`, and
answers `{document}`, an OpenAPI 3.1.0 document as a JSON object, or
`{refused: {status, message}}`. `path` says which agents as the
offer's does: the empty text the namespace, a text that ends in a
slash a folder, any other one agent. `origin` is the scheme and host
the client reached the plane by, `https://company.com`; THE ADDRESS of
the document is `<origin>/api/<namespace>` and, after a slash, the path
without the slash at its end, where the path is not empty. `token`
says whether a client must present the operator's token, false for a
document asked for at the plane's own machine.

What is offered at the path is asked of the offer, and its refusal is
this function's.

## A document made from contracts

For a folder, a namespace, and one agent that implements no OpenAPI
document, the document is made of what the agents offer:

- `openapi: '3.1.0'`; `info`: `title` the address without its scheme,
  `version` `1`, and for one agent its `description` when it has one;
  `servers: [{url: <the address>}]`.
- With `token`: `components.securitySchemes.operator`, `{type: 'http',
  scheme: 'bearer', description: 'An operator token of the plane.'}`,
  and `security: [{operator: []}]`.
- A path for every function, `/<function>` for one agent and `/<the
  agent's id below the path>/<function>` for a folder or a namespace,
  the id as an address writes it: in the namespace `cernanto` without
  the `cernanto/` it begins with, since the namespace says it already,
  so `cernanto/controller/waits` is `/controller/waits/mark` below the
  namespace and `/waits/mark` below the folder `controller/`. Each
  path has one operation, `post`: `operationId` the function's `tool`;
  `description` the function's own, then, each after a blank line, a
  line `Throws: <words>` for each of its `throws` and a block `Example:`
  with each of its `examples`; `tags` the agent's id, for a folder or a
  namespace; a `requestBody` of `application/json` with the function's
  `input` for its schema, `required` when the input requires any
  member, left out for a function of no parameter; and the responses
  below.
- A MODULE'S `in` is a query parameter, never a member of the body: the
  property `in` is taken out of the body's schema and said as
  `parameters: [{name: 'in', in: 'query', required: false, schema,
  description}]`, the schema and the description the property had. A
  module that no deployed agent links is offered with no `in`, and its
  operation names no such parameter.
- The responses: `200`, its `description` the function's `returns`
  (`The answer.` without one) and its content `application/json` with
  the function's `output` for its schema, the empty schema `{}` where
  it has none; for A WORKER'S `run` (the function's `worker` is true)
  `202` in its place, since a start is taken and answered before the
  program runs: `The start is on the list; the plane births the version
  that runs it.`, its schema `{type: 'object', required: ['namespace',
  'agentId', 'run'], properties: {namespace: {type: 'string'}, agentId:
  {type: 'string'}, run: {type: 'integer'}}}`; `400`, `The arguments do not fit the function, or the
  agent refused the call.`; `404`, `No such agent or function.`; `503`,
  `The agent could not take the call now.`; and with `token`, `401`,
  `No operator token, or one that is not live.`; each of the four with
  the content `application/json` and the schema
  `#/components/schemas/ErrorResponse`, which is `{type: 'object',
  required: ['error'], properties: {error: {type: 'object', required:
  ['message'], properties: {kind: {type: 'string'}, message: {type:
  'string'}}}}}`.
- THE NAMED TYPES of the schemas stand under `components.schemas`, and
  every reference to one is written to there: a type `Order` of a
  schema's `$defs` is `components.schemas.Order` for one agent, and for
  a folder or a namespace it is named after its agent as a function's
  `tool` is, `<the agent's part>_Order`, so two agents' types of one
  name stay two. The `$defs` member itself is left out of every schema.
- A SCHEMA IS READ BY ITS KEYWORDS, AND A NAME IS NO KEYWORD. What
  stands under `properties`, `patternProperties`, `dependentSchemas`
  and `$defs` is a list of names, each with a schema of its own: a
  parameter or a member that is itself called `$defs`, `$ref` or
  `allOf` is a name like any other and is kept with its schema. What
  stands under `const`, `enum`, `default` and `examples` is a value,
  written as it came and never read as a schema. This holds wherever a
  schema is read here: for the `$defs` left out, for the references
  written to their components, for the reference that stands alone in
  its object, and for what a definition reaches.
- A NAME STANDS FOR ONE DEFINITION. The schemas of one agent can define
  a type of one name in two ways, since an input takes no name it does
  not declare and an answer may carry more. The first definition met
  keeps the name. A later one is that one when it is the same JSON,
  its keys in any order, and so is every definition that can be reached
  from it by references, each held against the one of its own name: a
  list of orders that takes no further name is another type than a list
  of orders that takes any, though the two read the same. THAT SAMENESS
  IS TOLD BY A FINGERPRINT OF FIXED SIZE, made once for each definition
  of a schema and kept while the schema is read: a sha256 over the
  definition's own JSON and that of every definition reachable from it,
  each under its name, the names in order. The definitions reachable
  from one are found by walking the references once, a definition
  already met never walked again, so a type that many others point at,
  or that points back at itself, is read once and never once for each
  way that leads to it. Each that differs from
  every definition standing under the name so far stands under the
  name with `_2`, `_3` and so on after it. Every reference is written to the definition its
  own schema carried. THE ROUTER'S OWN `ErrorResponse` is there first
  and keeps its name, so an agent's type of that name takes the next.
- A NAME IS WRITTEN AS A COMPONENT'S NAME MAY BE, in letters, digits,
  dots, hyphens and underscores alone: every other sign of a type's
  name becomes an underscore, so `Record<string,unknown>` is
  `Record_string_unknown_`, and two names made one this way are told
  apart as two definitions of one name are.
- A REFERENCE STANDS ALONE IN ITS OBJECT. A schema that carries a
  `$ref` beside other members, as a parameter's own description beside
  the type it is of, is written `{<the other members>, allOf: [{$ref}]}`
  everywhere in the document: readers of OpenAPI documents take what
  stands beside a `$ref` in different ways, and the plane's own cannot
  read a type that two such references point at.
- For a folder or a namespace, `tags` lists every agent, `{name: <its
  id>, description?}`, and AN AGENT THAT IMPLEMENTS A DOCUMENT OF ITS
  OWN is named there alone, with no paths: its tag carries
  `externalDocs: {url: <the address of that agent>, description: 'This
  agent has an OpenAPI document of its own.'}`, since one document
  holds no other. THE ADDRESS OF AN AGENT is `<origin>/api/<namespace>/`
  and its id as an address writes it, so that of `cernanto/api` is
  `<origin>/api/cernanto/api`.

## An author's document

For one agent that implements an OpenAPI document the answer is that
document as its author wrote it. The agent's entry names its package
by `digest`. A package is read from the packages agent one file at a
time, by the file's path inside it, as text: the package's manifest is
its file `cernanto.json`, JSON, and names the document's file in the
`implements` entry whose id begins `openapi:`, as `file`, a path
inside the package (`files/openapi.yaml`). The document's text is JSON
or YAML: parsed as JSON where it begins with `{`, as YAML otherwise. A
package or a file that cannot be read is refused 503 in words that
name it.

A PATH THAT IS A REFERENCE to something of the document itself, a
`$ref` that begins `#/` as `{$ref: '#/components/pathItems/<name>'}`
does, is read as the path item it leads to first. The reference is
followed as a JSON pointer into the document, its segments cut at the
slashes with `~1` read as a slash and `~0` as a tilde, and where what
it names is such a reference again that one is followed too, until an
object that is none. A copy of that object stands in the path's place
before anything below is put in or taken out, so a referenced path is
treated as one written in place however many references led to it, and
what the references named stays as it came. A reference that names
nothing of the document, that names what is no object, or that leads
back to one already followed, is left as it came.

Three things are put in, and nothing else of the document moves:

- THE ADDRESS takes the place of every server the document names:
  `servers` at its root is `[{url: <the address>}]`, and a `servers`
  member of a path or of an operation is removed, since all of it is
  served here.
- THE TOKEN, with `token`: a security scheme `{type: 'http', scheme:
  'bearer', description: 'An operator token of the plane.'}` is added
  under `components.securitySchemes`, named `operator`, or
  `cernantoOperator` where the document has a scheme of that name
  already, and it is added to what every operation asks for, also to
  one the document calls open: each requirement of the root's
  `security` and of every operation's own gains the scheme with the
  empty list, and a `security` that is absent at the root, or that is
  the empty list anywhere, becomes the one requirement of the scheme
  alone.
- WHAT A DEEPER AGENT TOOK, below.

## What a deeper agent took

An agent deployed below this one, `shop/orders` below `shop`, has every
address under its own id, and the `GET` of its own id. `takenFrom`
takes an author's `document`, `agentId`, the id of its agent, and
`below`, the ids of the agents deployed below that agent, each as the
part of the id after the agent's own and its slash (`orders`,
`orders/special`), and answers `{document, taken}`: the document with what those agents took said in
it, and `taken` a line for each operation that moved, for a reader of
the tests.

A path of the document is read by its segments, a segment in braces
standing for any one value. A slash at a path's end is a segment of its
own, an empty one, as an address reads it: `/orders/` has one segment
more than `/orders`, so beside an agent `orders` every operation of
`/orders/` is lost, a `POST` too, while a `POST` of `/orders` stays. For each operation, by its method and its
path, and for each id below:

- The path has more segments than the id, and its first segments are
  the id's, each the same text: the operation is LOST, whatever its
  method.
- The path has exactly the id's segments, each the same text: a `GET`
  is LOST, and any other method stays.
- The same two cases where one or more of the path's segments in that
  part stand in braces, the others the same text: the operation LOST
  ONE VALUE, the id's own segments in those places, and stays.

A lost operation is taken out of the document, a path left with no
operation taken out with it, and the document's `info.description`
gains, after a blank line, one line for each: `<METHOD> <path> is
answered by the agent <agentId>/<the id below> now.` An operation that
lost one value keeps its place, and its own `description` gains, after
a blank line: `<METHOD> <the path with the id's segments in the places
of the braces> is answered by the agent <agentId>/<the id below> now.`

`documentOf` hands `takenFrom` the ids the plane's agents record lists
below the agent, read by its focused listing of every id, and the
document with its referenced paths already read in place.

## Tests

The agents these tests name are the plane's own. The document of
`cernanto/controller/waits`, asked as one agent with the origin
`https://plane.example` and `token` true, is OpenAPI 3.1.0, names the
server `https://plane.example/api/cernanto/controller/waits`, has the
path `/mark` with a `post` whose `operationId` is `mark`, a `200` and
a `401`, and the bearer scheme under the name `operator`; with `token`
false it has no `security`, no scheme and no `401`. The document of
the folder `controller/` has the path `/waits/mark` with the
`operationId` `waits_mark` and the tag `cernanto/controller/waits`.
The document of `api`, an author's own, names the one server
`https://plane.example/api/cernanto/api`, keeps its paths, and
every operation of it asks for the scheme `operator`. The document of
the namespace, the path empty, has the path `/controller/waits/mark`
and no path that begins `/cernanto/`, and its tag `cernanto/api`
carries the link `https://plane.example/api/cernanto/api`. The document
of `git/sync`, a worker, has the path `/run` with a `202` and no `200`.
In the namespace's document no object that carries a `$ref` carries
another member, every name under `components.schemas` is made of
letters, digits, dots, hyphens and underscores alone, every `$ref`
names a schema that stands there, and `ErrorResponse` is the schema
this module gives it.
A path of a random name is refused 404.

`takenFrom` over a document written in the test for an agent `shop`, with `POST /orders`,
`GET /orders`, `GET /orders/{id}`, `GET /orders/{id}/lines` and `GET
/health`: below `orders`, `GET /orders`, `GET /orders/{id}` and `GET
/orders/{id}/lines` are lost and named in the document's description,
`POST /orders` and `GET /health` stay; below `orders/special`, nothing
is lost, and `GET /orders/{id}` and `GET /orders/{id}/lines` each say
in their own description that `GET /orders/special`, and `GET
/orders/special/lines`, is answered by the other agent now. Over a
document with `POST /orders` and `POST /orders/`, below `orders`: `POST
/orders/` is lost and `POST /orders` stays.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
