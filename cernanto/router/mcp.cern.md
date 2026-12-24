# cernanto/router/mcp

Type: module

Uses: npm:ajv, npm:@modelcontextprotocol/server

Speak MCP for whoever holds a listener: say what a request of an MCP
client asks, write its reply once the answer is known, make a tool of a
function's words and schemas, and say how a value fails a schema. The
listener, the tools and whatever a tool stands for are the caller's.

## What a request asks

`asks` takes `request` and `server` and answers what the request asks
of its caller.

THE REQUEST is one http request of an MCP client as its listener read
it, `{method, url, headers, body}`: `url` whole, with its scheme and
its host; `headers` a record of the headers' names, in lower case, to
their values; `body` the bytes of the body, read whole, possibly none.
THE SERVER is what the MCP server says of itself to the client,
`{name, version, instructions?}`.

THE PROTOCOL IS THE SDK'S. For each request a server of
`@modelcontextprotocol/server` is made, named `name`, of the version
`version`, with the one capability `tools`, and with `instructions`
where they are given; and the request is handed to the SDK as a web
`Request` of the same method, url, headers and body, whatever protocol
version it speaks. A request the SDK reads as one of the older protocol
(its `isLegacyRequest`) is served by its web-standard Streamable HTTP
transport, with no session (`sessionIdGenerator: undefined`) and plain
JSON answers (`enableJsonResponse: true`), the server connected to it;
any other by the one its package makes for the newer protocol, made to
refuse the older (`legacy: 'reject'`). Both read a body of 256 MiB at
most. Nothing is kept between two requests, and no answer is a stream:
every answer is one JSON object or nothing.

THE ANSWER is one of three:

- `{reply}`: the request asks nothing of the caller. It is the
  handshake, a notification, a ping, or a message the SDK refuses by
  itself. `reply` is what the SDK answered, to write back as it is:
  `{status, headers, body}`, `headers` a record of names to values and
  `body` the bytes, possibly none.
- `{list: <ticket>}`: the request asks the list of the tools
  (`tools/list`). The caller answers it with `listed`, or `refused`.
- `{call: {ticket, name, arguments?}}`: the request asks a tool
  (`tools/call`), `name` as the client wrote it and `arguments` as it
  sent them, left out when it sent none. The caller answers it with
  `answered`, or `refused`.

A TICKET is a random text that names a request this module still holds.
The SDK is in the middle of that request and waits for the list or for
the tool's result, and the module keeps it in its process's memory
until one of the functions below answers it. So a ticket is good in the
process that made it and nowhere else, and it is answered once: a
second answer for it, and a text no request waits under, is refused
with exactly `no MCP request waits under this ticket`.

## The answer to it

Each of these three gives the SDK what it waits for and answers
`reply`, what the SDK then wrote for the request, to write back as it
is.

- `listed` takes `ticket` and `tools`, each tool `{name, description,
  inputSchema, outputSchema?}`, and gives the SDK that list, each
  schema said with the type `object` whatever it carries.
- `answered` takes `ticket` and `outcome` and gives the SDK the tool's
  result. An outcome `{text, isError?}` is a result of that one text in
  `content`, marked `isError` where the outcome says true. An outcome
  `{value, outputSchema?}` is the value as JSON for the one text,
  `null` for nothing; and where the value is an object and an
  `outputSchema` is given, the value is `structuredContent` too, the
  result made by the SDK's own projection for the tool's `outputSchema`
  (its server's `projectCallToolResult`), which fits it to the protocol
  the client speaks.
- `refused` takes `ticket` and `message` and makes the request fail as
  an MCP error of the code `-32602` in those words.

`dropped` takes `ticket` and lets go of a request whose client is
gone: the SDK's wait is ended, what it writes for the request is left
unread, and the ticket is good no more. It answers nothing, once the
SDK is done with the request. A text no request waits under is passed
over.

## A tool of a function

`toolOf` is plain. It takes one function as a contract's schemas say
it, `{name, description, returns?, throws?, examples?, input,
output?}`, and answers the tool a list shows for it:

- `name`, as given;
- `description`, the function's own, then, each after a blank line,
  `Returns: <its returns>`, a line `Throws: <words>` for each of its
  `throws`, and a block `Example:` with each of its `examples`, a
  blank line between two of them;
- `inputSchema`, its `input`;
- `outputSchema`, its `output`, when it has one that says an object,
  with the outermost type written out in place: a schema that is only a
  reference to one of its own `$defs` is that definition itself, the
  `$defs` kept beside it. A schema is only a reference when it carries
  a `$ref` that begins `#/$defs/` and nothing else but `$defs`,
  `$schema` and `$id`; and a definition that is itself only such a
  reference is followed the same way, sixteen times at most. A
  reference that names no definition gives the tool no `outputSchema`.
  THE NAME A REFERENCE CARRIES IS
  PERCENT-DECODED ONCE before it is looked up there, since a type of
  other signs, `Page<Order>`, stands under `$defs` as it is written and
  in a reference percent-encoded, `Page%3COrder%3E`; a name that cannot
  be decoded is looked up as it came. An `output` that says no object
  (a text, a number, a list, a choice of several) gives the tool no
  `outputSchema`.

## A value against a schema

`faultsOf` is plain. It takes `schema`, a JSON Schema of the 2020-12
dialect, a `value`, and optionally `held`, and answers the faults as a
list of texts, empty when the value fits. The check is ajv's validator
of that dialect (the class `Ajv2020` of `ajv/dist/2020.js`; ajv's
default class reads an older dialect and holds no member of a tuple to
its place), with every fault collected and the schema itself not
checked. A FAULT is its place in the value, `/` for the value itself,
a blank, ajv's words for it, and, where the fault names a property that
is missing or that the schema does not declare, a colon, a blank and
that property's name: `/ must NOT have additional properties: in`.

`held` is `{formats?, open?}`, each no when left out:

- WITH `formats`, a text that the schema says is a moment
  (`format: 'date-time'`) is held to reading as one: a date, a `T` or a
  blank, a time with its seconds and any fraction of them, and a `Z` or
  an offset of hours and minutes, which names a moment that exists. And
  a text that the schema says is bytes (`contentEncoding: 'base64'`) is
  held to being base64 with nothing else in it, padded to fours. Their
  faults read `<place> is no date and time` and `<place> is no base64`.
  Without it no format is validated and neither is looked at.
- WITH `open`, every object that the schema closes
  (`additionalProperties: false`), at any depth and under its `$defs`
  too, is read as an open one: a property the schema does not declare
  is no fault. The schema handed in is left as it was.

## Tests

The tests speak MCP to this module as a client does. Each message is a
`POST` to `http://localhost/mcp` with the headers `content-type:
application/json` and `accept: application/json, text/event-stream`,
its body one JSON-RPC message, and each reply's body is read as JSON.
The server is `{name: 'orders', version: '1', instructions: 'The
orders of a shop.'}`.

- An `initialize` of the protocol version `2025-06-18` is answered
  `{reply}` at once, with the status 200 and a result that names the
  server `orders` and carries the capability `tools` and those
  instructions.
- A `tools/list` is answered `{list}`. `listed` with two tools answers
  a reply whose result lists those two by their names, each with its
  description and its `inputSchema`. The same ticket answered a second
  time is refused with the words of a ticket nothing waits under, and
  so is a text that was never a ticket.
- A `tools/call` of `lookup` with the arguments `{orderId: 'A-17'}` is
  answered `{call}` with that name and those arguments. `answered` with
  the value `{status: 'delivered'}` and an `outputSchema` of an object
  with the text property `status` answers a reply whose result carries
  the value as JSON in its one text and as `structuredContent`. A
  second such call answered with `{text: 'no such order', isError:
  true}` carries that text marked `isError`. A third answered by
  `refused` with `the list is closed` is an error of the code `-32602`
  in those words.
- A `tools/call` whose ticket is `dropped` leaves nothing waiting:
  `answered` for it is refused.
- `toolOf` of a function with a description, a `returns`, two `throws`
  and one example answers the description, `Returns:`, the two
  `Throws:` lines and the `Example:` block in that order, a blank line
  between each. An `output` that is only a reference to
  `#/$defs/Page%3COrder%3E` answers the definition `Page<Order>`
  written out, an object, with the `$defs` beside it; so does one whose
  reference names a definition that is only a reference to that one;
  an `output` of a text answers no `outputSchema`, and neither does a
  reference to a name its `$defs` have not.
- `faultsOf` against `{type: 'object', properties: {orderId: {type:
  'string'}, at: {type: 'string', format: 'date-time'}, file: {type:
  'string', contentEncoding: 'base64'}}, required: ['orderId'],
  additionalProperties: false}`: the value `{orderId: 'A-17'}` answers
  no fault; `{}` answers one fault that begins with `/ ` and ends with
  `: orderId`; `{orderId: 'A-17', more: 1}` answers `/ must NOT have
  additional properties: more`, and no fault with `open`; `{orderId:
  7}` answers one fault that begins with `/orderId `. The value
  `{orderId: 'A-17', at: 'next week', file: 'not base64!'}` answers no
  fault without `held`, and with `formats` the two faults `/at is no
  date and time` and `/file is no base64`; with a moment written as
  `2026-12-20T10:00:00.000Z` and the base64 of a few bytes it answers
  none.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
