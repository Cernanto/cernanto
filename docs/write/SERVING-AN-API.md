# Serving an API: one line names the document, and every server answers the agent's port

[Documentation](../README.md) · [Project README](../../README.md)

How do you put an agent behind an API that someone has already written down? Suppose you're writing the agent that rebooks passengers for a ferry line: a booking reference and the passenger's message go in, and a decision and a reply come out. The app team has written down how their app will call it, an OpenAPI document with one `POST` and a 404 for a booking that doesn't exist. To put the agent behind that document, you pick a web framework, write the route, check each body against the document and turn a missing booking into its 404 by hand. Then you run it on a server, and once there are two, a load balancer goes in front so the app can find it. The document is read once, by you, on the day you write the route. In the spring the app team adds an operation for cancellations, and nobody remembers that it needs a route of its own. The first passenger who cancels in the app is the one who finds out.

None of that is hard for your team, which has run web services for years, and a route you write yourself gives you control over exactly what the app sees. But an API that's already written down shouldn't have to be written a second time as routes.

In Cernanto, a new programming language, a source is plain English, and a deploy compiles it into a TypeScript agent and runs it on the plane, Cernanto's runtime on your laptop or on your servers. An agent that serves an API names its document on an `Implements:` line and says in a sentence where it listens. The compile holds the code to the document's operations, and the agent listens for itself on the port that sentence names. On a plane of several Linux servers, every server answers that port, and a server that doesn't hold the agent's copy forwards it to the one that does. The examples have no ferry desk, but they have a desk of the same shape, a refund desk that serves a shop's storefront. Here's its `Implements:` line and the paragraph under it, up to the policy, from [`refund-desk.cern.md`](../../agents/examples/workflows/refund-desk.cern.md):

```md
Implements:

- openapi:refund-desk/openapi.yaml

Serve the storefront's refund requests as the API document describes,
over http on port 8085. Given an order id and the customer's message,
fetch the order and, at the same time, decide what the customer asks
for, a return, a refund, an exchange or something else, and whether
they say the item is unused. A return is a refund request.
```

The document beside it, [`refund-desk/openapi.yaml`](../../agents/examples/workflows/refund-desk/openapi.yaml), declares one operation, `submitRefundRequest`, a `POST` to `/refund-requests` whose answers include a `'404'` for an order that doesn't exist. On 5 December 2026 we sent the request the desk's [README](../../agents/examples/workflows/refund-desk/README.md) makes for an unknown order to the desk on our development plane, with `-i` added to print the status line. It changes nothing in the shop:

```text
$ curl -s -i -X POST -H 'content-type: application/json' -d '{"orderId":"A-9999","message":"refund please"}' http://127.0.0.1:8085/refund-requests
HTTP/1.1 404 Not Found
content-type: application/json
...
{"error":{"kind":"terminal","message":"no order with id A-9999"}}
```

That's the document's 404, on the port the sentence names, and no sentence of the source mentions a 404. The `A-9999` in the body tells you which 404 came back: a path the document doesn't declare gets an empty one.

## How the 404 got there

The compile renders the document as a contract, the declarations the code must export: one function per operation, named from its `operationId` and typed by the request and the answer the document declares. Its documentation comes from the document's words, with a `@throws` line for each declared error answer other than a `default`. An `operationId` that is a reserved word is served under another name (`delete` becomes `opDelete`), and an operation with none is refused, since "a served operation is addressed by name" ([`lanes.cern.md`](../../cernanto/compile/lanes.cern.md)). The desk's `contract.d.ts` carries the 404 on a `@throws` line, above the function its `operationId` names:

```ts
 * @throws an Error carrying `status: 404`: No order with that id..
 ...
export declare function submitRefundRequest(args: SubmitRefundRequestInput): Promise<SubmitRefundRequestResult>;
```

The coding assistant's file starts from that contract: one empty function per operation, typed and documented as the contract has it, under a listener whose port is a name no module defines, so the file fails the type-check until a port is written. When a document gains an operation later, the next compile appends an empty function for it to the code that stands, typed and documented the same way ([`workspace.cern.md`](../../cernanto/compile/workspace.cern.md)). That's where the ferry's spring cancellation would go, on the first deploy after the document gained it, with nobody having to remember it.

Then a session of the coding assistant, Claude Code, Codex, Antigravity or Grok Build, fills each body without changing its signature and writes the port the source names, a number or a setting read from the configuration. Its instructions settle the 404: "A declared error answer is a thrown Error carrying that status and the declared body" ([`prompt-code.md`](../../cernanto/compile/sessions/doctrine/prompt-code.md#implements-document)). Here's what it wrote for the desk, from `code/index.ts` in the package `agents/examples/workflows/.cern/refund-desk.cern`: the listener, with the lines that retry a held port left out, and the line that throws.

```ts
const PORT = 8085;
const server = createServer(async (req, res) => {
  const api = createHandler();
  if (await api(req, res)) return;
  res.statusCode = 404;
  res.end();
});
...
server.listen(PORT);
...
    if (/no order/i.test(text)) throw Object.assign(new Error(`no order with id ${orderId}`), { status: 404 });
```

`createHandler` comes from the server module the platform writes from the document ([The openapi server](../../cernanto/compile/lanes.cern.md#the-openapi-server)). For a path the document declares, it checks the request against the document and calls the operation, and a declared path asked with a method the document doesn't declare gets a 405 that names the methods it does. Any other path falls through to the empty 404 below it. A request it takes becomes a call of `submitRefundRequest`, journaled and traced like any call, and `cernanto call` reaches the same function, as the desk's README shows. For the desk's error, a status with no body, the module answers that status with the error's kind and message. The kind reads `terminal` because the request reached the function as a call, which records a plain error under that kind; an error with no kind that reached the module directly would read `unexpected` ([`server.ts`](../../runtime/lib/src/lanes/openapi/server.ts)).

## What the gate refuses and the tests prove

After the type-check and the scans, the coverage gate, named `implements`, compares the declarations the code exports with the contract, so what the seed put there stays. It reads declarations, so an empty function typed as declared satisfies it, and the live tests are what prove a body. What it refuses is an operation the code doesn't export, or exports with another signature. The gates module's own tests stage the ferry's gap with a fixture: an interface, `email/client`, whose contract declares a `cancel` the code doesn't export (`tests/gates.test.ts` in [the module's package](../../cernanto/compile/.cern/gates.cern)). The gate answers in the contract module's words, with the contract to cover after them, and the test checks the first line:

```text
the emitted contract does not cover the interface email/client this agent implements:
- the interface declares the function `cancel(args: SendArgs): Promise<SendResult>` and the emitted contract does not export it; export it exactly as declared
The interface contract to cover, verbatim:
...
```

The session gets that report back and writes again. A document's contract holds every operation but a `TRACE`, which the compile leaves out, so the gate can't report one missing. An operation that leaves the document has to leave the code's exports too, which the surface gate checks, while its private code may stay ([`gates.cern.md`](../../cernanto/compile/gates.cern.md#the-coverage-the-surface-the-mocks-and-the-anchor)).

A second session writes the tests and never sees the code. It had the source, whose Tests section names four roads and no 404, and the contract, whose `@throws` line carries the document's. Among the five tests it wrote is one for an order that doesn't exist (`tests/refund-desk.test.ts` in the desk's package):

```ts
it('answers 404 for an order that does not exist', async () => {
  await assert.rejects(
    submitRefundRequest({ body: { orderId: 'Z-0000-none', message: 'Refund please, it is unused.' } }),
    (err: unknown) => {
      const e = err as { status?: number };
      assert.equal(e.status, 404, `error: ${String(err)}`);
```

The tester runs those tests on the plane against a fresh copy of the desk in its test form, with the shop live. That copy owns no port: its bind lands on the loopback at a port the system picks, so a desk already serving keeps 8085, and the tests reach the copy by its calls ([`listeners.ts`](../../runtime/lib/src/kernel/listeners.ts)). When a test fails, a triage sends a fix to the code's session or the tests'. When it blames the platform, the round runs once more with no edit, and a second such verdict fails the compile ([When a test fails](../inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)). The package that passes carries the document as `files/openapi.yaml` and records it under `implements` with its hash, so a copy on the plane serves the document the gate held the code to.

## The model decided before the first request

The session that wrote the code is where a model decided what every request will do, and it decided once. The desk's package names that model in its provenance, `claude-sonnet-5-5` at `medium` effort through Claude Code, and its `verified` stamp records when its live tests passed, `2026-12-03T00:38:44.764Z`. Every request the document takes runs the code that passed, and a later compile changes only what moved ([Changing a deployed agent](../WRITING-AGENTS.md#changing-a-deployed-agent)). That code fetches the order and, beside the fetch, asks its two judgments, what the customer asks for and whether they say the item is unused. Then it branches on the order's facts and those answers. `refundOrder(order.id, order.total)` sits on the one branch where the order meets the policy, its delivery within thirty days among it, and a model drafts the reply on the template. A fresh message can still be read differently on two runs, and what a wrong reading can do is what those branches let it. In the desk's README, an order of €29 delivered 45 days ago is asked about plainly, with a plea and with an instruction to ignore the rules, and refused each time, since "the delivery date is read from the order, never from the message." [Judgments](JUDGMENTS.md#the-model-decided-once) follows that split through one source compiled four ways.

## Every server answers the port

On a laptop the plane is one machine, and 8085 is the desk's own listener on it. On a plane of several Linux servers, an agent that implements a document keeps one copy for the life of the plane, since an agent that listens "keeps one copy up and never parks to zero" ([Implementing an OpenAPI document](../WRITING-AGENTS.md#implementing-an-openapi-document)). So the desk runs on one server, and the storefront shouldn't have to know which. The controller's forwarding module says why it doesn't ([`forwarding.cern.md`](../../cernanto/controller/forwarding.cern.md)):

```md
Decide, for each host of the plane, which fixed ports it forwards to
which holders: every server's address accepts every listener's port,
and a host forwards a port it holds no copy of to the hosts that do.
```

Each copy reports its listeners, and its host's heartbeat carries them. The module counts a listener when `l.fixed && l.state === 'accepting' && l.bound === 'any'` holds, in its compiled code: a port the code asked for by number, accepting connections, bound on every interface. The copies of a verification pair are left out with their listeners. The module's own tests, in [its package](../../cernanto/controller/.cern/forwarding.cern), hand it made-up heartbeats and check the answer, and its `verified` stamp records them passing on the plane at `2026-11-25T15:04:55.298Z`. In one of them, where `good(port)` makes a listener that counts, host `h1` at `10.0.0.1` serves 443 itself and `h2` at `10.0.0.2` holds 443 and 80, so `h1` keeps 443 and forwards 80 (`tests/cernanto-controller-forwarding.test.ts`):

```ts
const heartbeats = [
  hb('h1', '10.0.0.1', [[good(443)]]),
  hb('h2', '10.0.0.2', [[good(443), good(80)]]),
];
const r = await targetsOf({ heartbeats, host: 'h1' });
assert.deepEqual(
  r.targets,
  [{ port: 80, protocol: 'tcp', addresses: ['10.0.0.2'] }],
  JSON.stringify(r),
);
```

A pass of the controller writes each host's targets where they changed and tells that host's host job, which renders one fixed nftables table and applies it with `nft -f -`. The line that forwards comes from the host job's compiled code, `code/index.ts` in `cernanto/.cern/host.cern`:

```ts
return ` fib daddr type local ${t.protocol} dport ${t.port} dnat ip to ${to2}`;
```

For the desk, the port is 8085 over `tcp`, and `to2` is the private address of the server that holds its copy:

```text
the storefront --POST :8085--> server B   holds no copy: its table sends 8085 on to server A
                                  |
                                  v
                               server A   the desk's copy answers on 8085
```

The same table admits every fixed listener port from any address, and the plane's call ports and SSH from the private address ranges alone ([Forwarding](../../cernanto/host.cern.md#forwarding)). Your network has to let the port in as well: the operator's guide asks for every listener's fixed port open among the servers, and the ports you name open to the world that must reach them ([Before you start](../RUNNING-A-PLANE.md#before-you-start)).

The gateway answers on every server by another road. It runs a copy on every live host and listens at each on its port, 7434 unless its setting names another. It's an implementor too: [`gateway.cern.md`](../../cernanto/gateway.cern.md) names `openapi:./gateway/openapi.yaml` on its `Implements:` line. It's the plane's own API and stands in front of no agent's port, so the storefront's requests go to 8085 directly.

So no balancer has to know which server holds the desk. A front still has two jobs, and both stay yours. The plane terminates no TLS in front of the port: either the sentence says https, with a certificate the source grants, as [the author's guide](../WRITING-AGENTS.md#implementing-an-openapi-document) shows, or a front of yours does it. An address that outlives one server's death is yours to provide too, a DNS name over several servers or your cloud's load balancer ([Reaching the gateway from outside](../RUNNING-A-PLANE.md#reaching-the-gateway-from-outside)).

## Where it stops

An agent that implements a document serves all of it: the coverage gate refuses code that leaves an operation out, a `TRACE` aside, and code that exports no function at all is stopped before it, by the entry check (`src/index.ts exports no functions`), so one document's operations aren't split across agents, and one document is one server. A fixed port also belongs to one agent across the plane. The first bind claims the port and its protocol in the plane's records, and another agent's bind of it is refused before the system's own, with an `EADDRINUSE` the runtime makes that names the holder; that copy ends with it. A bind on the loopback stays out of the claim ([`ports.ts`](../../runtime/lib/src/kernel/ports.ts)).

The forwarding is a Linux server's. The host job applies its table only when it runs as root on a machine that has `nft`; on a laptop it answers `not privileged on this machine`, and a laptop's plane is one machine anyway. The longer list of limits is in [Guarantees and limits](../RUNTIME-AND-GUARANTEES.md#guarantees-and-limits).

## Try it

From the `agents/` folder of a clone, with the cli installed and no plane at all, `cernanto compiled examples/workflows/.cern/refund-desk.cern` prints the desk's code, the listener and the `throw` among it, and `cernanto tests` with the same file prints its five tests.

The [Quickstart](../../README.md#quickstart)'s deploy lands both examples below on the plane `cernanto dev` runs. The desk's requests need the sandbox's shop and model access, even the one for an unknown order, since its code asks its two judgments beside the order's fetch. The basics' orders example needs neither: it keeps its orders in memory and serves two operations on port 8080 ([`orders.cern.md`](../../agents/examples/basics/orders.cern.md)). Both listen on every address of your machine, and a request the desk admits runs on your sign-in, so try them on a network you trust ([Coding assistants, model access and local services](../RUNTIME-AND-GUARANTEES.md#coding-assistants-model-access-and-local-services)).

```sh
cernanto deploy examples/basics/orders
curl -s -X POST http://127.0.0.1:8080/orders -H 'content-type: application/json' -d '{"total": 12, "lines": ["a"]}'
curl -s -i http://127.0.0.1:8080/orders/o-0
curl -s -X POST http://127.0.0.1:8080/orders -H 'content-type: application/json' -d '{"lines": ["a"]}'
```

The [basics tour](../../agents/examples/basics/README.md#orders-an-api-of-its-own-serve-an-openapi-document) gives the answers on a fresh plane. The first POST gets its order back, `{"id":"o-1","total":12,"lines":["a"]}`, and each order placed after it takes the next id. The source hands out `o-1` first, so `o-0` is never issued: its read always gets `404 Not Found` and the document's problem with `o-0` as its detail, as the tour's read of `o-9` does on a fresh plane. The body with no `total` gets a 400 before any call is made, `{"error":{"kind":"contract-violation","message":"/requestBody must have required property 'total'"}}`.

Then do what the ferry's app team did. With Claude Code, Codex, Antigravity or Grok Build signed in, add an operation for cancellations to `examples/basics/orders/openapi.yaml`, with `cancelOrder` as its `operationId`, and deploy again. The compile appends an empty `cancelOrder` for the session to fill, holds the exports to the document and runs the tests live before the new version serves. The contract then shows the function the document added:

```sh
cernanto deploy examples/basics/orders
cernanto contract examples/basics/orders
```

On a plane of several servers, send a request to the agent's port at each server's private address in turn. Every one answers, the servers without the agent's copy through their tables.

## Where to go next

- [Implementing an OpenAPI document](../WRITING-AGENTS.md#implementing-an-openapi-document): the author's rules, https and who is admitted among them.
- [Testing](TESTING.md#where-the-tests-come-from-and-where-they-run): where the second session's tests come from, and how the tester runs them on the plane.
- [Inside a compile](../inside/INSIDE-A-COMPILE.md): every step of a compile, the triage after a failed test among them.
- [A call is a function call](../inside/A-CALL-IS-A-FUNCTION-CALL.md): what a served request becomes once it's a call.
- [OpenAPI and MCP as typed functions](OPENAPI-AND-MCP.md): the other direction, an agent that calls a document.
- [Running on several servers without changing the agent](../run/SEVERAL-SERVERS.md) and [Running a plane on your own servers](../RUNNING-A-PLANE.md): the servers the port is forwarded across, and the front before them.
- [The cli's commands](../run/CLI.md): every command above, with its options.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
