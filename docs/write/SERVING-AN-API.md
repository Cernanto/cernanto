# Serving an API: one line names the document, and the plane serves it at the agent's own address

[Documentation](../README.md) · [Project README](../../README.md)

How do you make an agent serve an existing API? Suppose you're writing a ferry line's rebooking agent. It takes a booking reference and the passenger's message and returns a decision and a reply. The app team has already specified the API in an OpenAPI document with one `POST` operation and a 404 response for a missing booking. To put the agent behind that document, you pick a web framework, write the route, check each body against the document and turn a missing booking into its 404 by hand. Then you run it on a server, and once there are two, a load balancer goes in front so the app can find it. The document is read once, by you, on the day you write the route. In the spring the app team adds an operation for cancellations, and nobody remembers that it needs a route of its own. The first passenger who cancels in the app is the one who finds out.

None of that is hard for your team, which has run web services for years, and a route you write yourself gives you control over exactly what the app sees. But an API that's already written down shouldn't have to be written a second time as routes.

In Cernanto, a new programming language, a source is plain English, and a deploy compiles it into a TypeScript agent and runs it on the plane, Cernanto's runtime on your laptop or on your servers. An agent that serves an API names its document on an `Implements:` line, and that line is all its source says about serving. The compile holds the code to the document's operations, and the plane serves the document at the agent's own address, on the one port every server of the plane answers. The agent names no port and opens no server. The examples have no ferry desk, but they have a desk of the same shape, a refund desk that serves a shop's storefront. Here's its `Implements:` line and the paragraph under it, up to the policy, from [`refund-desk.cern.md`](../../agents/examples/workflows/refund-desk.cern.md):

```md
Implements:

- openapi:refund-desk/openapi.yaml

Serve the storefront's refund requests as the API document describes.
Given an order id and the customer's message,
fetch the order and, at the same time, decide what the customer asks
for, a return, a refund, an exchange or something else, and whether
they say the item is unused. A return is a refund request.
```

The [API document](../../agents/examples/workflows/refund-desk/openapi.yaml) declares `submitRefundRequest`, a `POST` to `/refund-requests`. A missing order has a declared 404 response. Append the document path to `/api/<namespace>/<agent-id>`. Use `curl -i` to check both the status and the JSON body, as in this [unknown order example](../../agents/examples/notebooks/refund-desk.md).

```text
$ curl -s -i -X POST -H 'content-type: application/json' -d '{"orderId":"A-9999","message":"refund please"}' http://127.0.0.1:7434/api/default/examples/workflows/refund-desk/refund-requests
HTTP/1.1 404 Not Found
content-type: application/json
...
{"error":{"kind":"terminal","message":"no order with id A-9999"}}
```

That's the document's 404, at the desk's own address, and no sentence of the source mentions a 404 or a port. The `A-9999` in the body tells you which 404 came back: a path the document doesn't declare gets another, which says that no operation stands there.

## How the 404 got there

The compile renders the document as a contract, the declarations the code must export: one function per operation, named from its `operationId` and typed by the request and the answer the document declares. Its documentation comes from the document's words, with a `@throws` line for each declared error answer other than a `default`. An `operationId` that is a reserved word is served under another name (`delete` becomes `opDelete`), and an operation with none is refused, since "a served operation is addressed by name" ([`lanes.cern.md`](../../cernanto/compile/lanes.cern.md)). The desk's `contract.d.ts` carries the 404 on a `@throws` line, above the function its `operationId` names:

```ts
 * @throws an Error carrying `status: 404`: No order with that id..
 ...
export declare function submitRefundRequest(args: SubmitRefundRequestInput): Promise<SubmitRefundRequestResult>;
```

The coding assistant's file starts from that contract: one empty function per operation, typed and documented as the contract has it, and nothing beside them. When a document gains an operation later, the next compile appends an empty function for it to the code that stands, typed and documented the same way ([`workspace.cern.md`](../../cernanto/compile/workspace.cern.md)). That's where the ferry's spring cancellation would go, on the first deploy after the document gained it, with nobody having to remember it.

Then the configured coding assistant fills each body without changing its signature. Its instructions say what the file is and what it isn't: "The code opens no listener and names no port for the document", and "A declared error answer is a thrown Error carrying that status and the declared body" ([`prompt-code.md`](../../cernanto/compile/sessions/doctrine/prompt-code.md#implements-document)). Here's the line that throws, from `code/index.ts` in the package `agents/examples/workflows/.cern/refund-desk.cern`:

```ts
if (/no order/i.test(text))
  throw Object.assign(new Error(`no order with id ${orderId}`), { status: 404 });
```

Nothing in that file listens. A request reaches the function in two steps that neither the source nor the code spells. The first is the router, the platform agent that holds the plane's port: it reads the address, finds the agent the address names and passes the request on, as it came, to a copy of that agent ([`router.cern.md`](../../cernanto/router.cern.md#passing-a-request-on)). The second is the copy itself. Every copy of every agent already has a small server for the plane's own calls, and on it the runtime answers by the document: it matches the path and the method to an operation, checks the request against the document, calls the function of that operation and answers by the declared responses ([`server.ts`](../../runtime/lib/src/lanes/openapi/server.ts)). A declared path asked with a method the document doesn't declare gets a 405 that names the methods it does. A request it takes becomes a call of `submitRefundRequest`, journaled and traced like any call, and `cernanto call` reaches the same function, as the desk's README shows. For the desk's error, a status with no body, the answer is that status with the error's kind and message. The kind reads `terminal` because the request reached the function as a call, which records a plain error under that kind.

## What the gate refuses and the tests prove

After the type-check and the scans, the coverage gate, named `implements`, compares the declarations the code exports with the contract, so what the seed put there stays. It reads declarations, so an empty function typed as declared satisfies it, and the live tests are what prove a body. What it refuses is an operation the code doesn't export, or exports with another signature. The gates module's own tests stage the ferry's gap with a fixture: an interface, `email/client`, whose contract declares a `cancel` the code doesn't export (`tests/gates.test.ts` in [the module's package](../../cernanto/compile/.cern/gates.cern)). The gate answers in the contract module's words, with the contract to cover after them, and the test checks the first line:

```text
the emitted contract does not cover the interface email/client this agent implements:
- the interface declares the function `cancel(args: SendArgs): Promise<SendResult>` and the emitted contract does not export it; export it exactly as declared
The interface contract to cover, verbatim:
...
```

The session gets that report back and writes again. A document's contract holds every operation but a `TRACE`, which the compile leaves out, so the gate can't report one missing. An operation that leaves the document has to leave the code's exports too, which the surface gate checks, while its private code may stay ([`gates.cern.md`](../../cernanto/compile/gates.cern.md#the-coverage-the-surface-the-mocks-and-the-anchor)).

A second session writes the tests and never sees the code. It had the source, whose Tests section names four roads and no 404, and the contract, whose `@throws` line carries the document's. Among the six tests it wrote is one for an order that doesn't exist (`tests/refund-desk.test.ts` in the desk's package):

```ts
it('answers 404 for an order that does not exist', async () => {
  await assert.rejects(
    submitRefundRequest({ body: { orderId: 'Z-0000-none', message: 'Refund please, it is unused.' } }),
    (err: unknown) => {
      const e = err as { status?: number };
      assert.equal(e.status, 404, `error: ${String(err)}`);
```

The tester runs those tests on the plane against a fresh copy of the desk in its test form, with the shop live. The tests reach that copy by its calls. It answers at no address, so a desk already serving keeps its own ([`router.cern.md`](../../cernanto/router.cern.md#where-an-address-goes)). When a test fails, a triage sends a fix to the code's session or the tests'. When it blames the platform, the round runs once more with no edit, and a second such verdict fails the compile ([When a test fails](../inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)). The package that passes carries the document as `files/openapi.yaml` and records it under `implements` with its hash, so a copy on the plane serves the document the gate held the code to.

## The model decided before the first request

The [refund desk](../../agents/examples/workflows/refund-desk.cern.md) fetches the order and asks two questions about the customer message. Code checks the order facts and the thirty-day limit before it can call `refundOrder(order.id, order.total)`. A model drafts the reply. The [walkthrough](../../agents/examples/notebooks/refund-desk.md) tests the same expired order with several messages. Changing the wording cannot change the date the desk reads from the order.

## One address on every server

On a laptop the plane is one machine, and its port, 7434 unless a setting names another, answers for every agent on it. On a plane of several Linux servers, the router runs on every server, as one of the handful of agents a plane starts with, so every server answers that port. The desk starts at zero copies by default. An HTTP request to the desk wakes one copy through the router. The controller then scales the desk on sustained CPU use like any other task. Once idle it can return to zero ([Running on several servers](../run/SEVERAL-SERVERS.md#more-copies-of-the-desk-one-copy-of-the-crm)).

The router holds the original request while the copy starts. It allows up to twenty seconds for a copy to take the request. If none is ready, the router returns HTTP 503 with `Retry-After: 1`. It never resends a request that a copy has already taken. Its copies run on whichever servers the plane placed them, and the storefront shouldn't have to know which. The router's source says why it doesn't ([`router.cern.md`](../../cernanto/router.cern.md#passing-a-request-on)):

```md
A request goes to one copy of its agent, over http, to the call server
every copy has: `http://<host>:<port>/openapi<path>` at the `address`
its record names (an IPv6 host in brackets), by the request's own
method.
```

Every copy writes the address of its call server into its record on the plane, and the router on any server reads that record. For the desk:

```text
the storefront --POST :7434/api/default/examples/workflows/refund-desk/refund-requests--> server B
                                                                                             |   the router there reads the desk's record
                                                                                             v   and passes the request over the plane's call port
                                                                                          server A   a copy of the desk answers by its document
```

The call ports are the plane's own, 20000 to 20999, and each server's firewall table, which its host job keeps, admits them and SSH from the private address ranges alone, and the plane's port from anywhere ([The firewall](../../cernanto/host.cern.md#the-firewall)). So a request from outside always comes in through a router, which is also where it is let in: with one of the plane's tokens, or with none when it is made on the plane's own machine. Your network has to let the plane's port in as well ([Before you start](../RUNNING-A-PLANE.md#before-you-start)).

The plane's own API answers the same way. It's an implementor too: [`api.cern.md`](../../cernanto/api.cern.md) names `openapi:./api/openapi.yaml` on its `Implements:` line, and its address is `/api/cernanto/api`, which is where the cli and the web UI ask it.

So no balancer has to know which server holds the desk. A front still has two jobs, and both stay yours. The plane terminates no TLS, so a front of yours does. An address that outlives one server's death is yours to provide too, a DNS name over several servers or your cloud's load balancer ([Reaching the plane from outside](../RUNNING-A-PLANE.md#reaching-the-plane-from-outside)).

## Where it stops

One agent handles the whole API document. If the code exports no functions, the entry check stops the compile with `src/index.ts exports no functions`. Otherwise, the coverage check rejects the code if it omits any operation except `TRACE`. You can’t split a document’s operations across agents.

Who may ask is the plane's rule and the same for every agent: one of the plane's tokens, from `cernanto token create <name>`, or no token on the plane's own machine. The token ends at the router, and the agent never sees it. A security scheme the document declares is not judged, so an API with a login of its own, or one open to everyone, is not something this release serves.

An address belongs to the longest id that fits it. If an agent `shop` implements a document with a path `/orders/{id}` and somebody deploys an agent `shop/orders`, the requests under `/api/<namespace>/shop/orders/` go to the deeper agent from then on, and the document the plane hands out for `shop` says so.

An operation that answers a stream doesn't hold its copy. The stream ends when the copy leaves, at a deploy or when the plane closes a copy it no longer needs, and the client opens it again. A stream adds nothing to the measured load either, so an agent that mostly streams stays at its one copy.

A request's body is read up to 256 MiB. The longer list of limits is in [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits).

## Try it

From the `agents/` folder of a clone, with the cli installed and no plane at all, `cernanto compiled examples/workflows/.cern/refund-desk.cern` prints the desk's code, the `throw` among it and no listener, and `cernanto tests` with the same file prints its six tests.

The [Quickstart](../../README.md#quickstart)'s deploy lands both examples below on the plane `cernanto dev` runs. The desk's requests need the sandbox's shop and model access, even the one for an unknown order, since its code asks its two judgments beside the order's fetch. The basics' orders example needs neither: it keeps its orders in memory and serves two operations ([`orders.cern.md`](../../agents/examples/basics/orders.cern.md)).

```sh
cernanto deploy examples/basics/orders
curl -s -X POST http://127.0.0.1:7434/api/default/examples/basics/orders/orders -H 'content-type: application/json' -d '{"total": 12, "lines": ["a"]}'
curl -s -i http://127.0.0.1:7434/api/default/examples/basics/orders/orders/o-0
curl -s -X POST http://127.0.0.1:7434/api/default/examples/basics/orders/orders -H 'content-type: application/json' -d '{"lines": ["a"]}'
curl -s http://127.0.0.1:7434/api/default/examples/basics/orders
```

The [basics tour](../../agents/examples/notebooks/orders.md) gives the answers on a fresh plane. The first POST gets its order back, `{"id":"o-1","total":12,"lines":["a"]}`, and each order placed after it takes the next id. The source hands out `o-1` first, so `o-0` is never issued: its read always gets `404 Not Found` and the document's problem with `o-0` as its detail, as the tour's read of `o-9` does on a fresh plane. The body with no `total` gets a 400 before any call is made, `{"error":{"kind":"contract-violation","message":"/requestBody must have required property 'total'"}}`. The last request, a `GET` of the agent's address itself, answers the document, with that address as its server.

Then do what the ferry's app team did. With a coding assistant configured, add an operation for cancellations to `examples/basics/orders/openapi.yaml`, with `cancelOrder` as its `operationId`, and deploy again. The compile appends an empty `cancelOrder` for the session to fill, holds the exports to the document and runs the tests live before the new version serves. The contract then shows the function the document added:

```sh
cernanto deploy examples/basics/orders
cernanto contract examples/basics/orders
```

On a plane of several servers, send a request to the agent's address at each server's private address in turn. Every one answers, through the router on that server.

## Where to go next

- [Implementing an OpenAPI document](../WRITING-AGENTS.md#implementing-an-openapi-document): the author's rules, and who may ask.
- [Agents as MCP servers and APIs](MCP-AND-API.md): the address every agent has, with or without a document.
- [Testing](TESTING.md#where-the-tests-come-from-and-where-they-run): where the second session's tests come from, and how the tester runs them on the plane.
- [Inside a compile](../inside/INSIDE-A-COMPILE.md): every step of a compile, the triage after a failed test among them.
- [A call is a function call](../inside/A-CALL-IS-A-FUNCTION-CALL.md): what a served request becomes once it's a call.
- [OpenAPI and MCP as typed functions](OPENAPI-AND-MCP.md): the other direction, an agent that calls a document.
- [Running on several servers without changing the agent](../run/SEVERAL-SERVERS.md) and [Running a plane on your own servers](../RUNNING-A-PLANE.md): the servers the plane's port answers on, and the front before them.
- [The cli's commands](../run/CLI.md): every command above, with its options.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
