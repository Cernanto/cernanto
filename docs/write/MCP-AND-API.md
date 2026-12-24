# Agents as MCP servers and APIs: every agent you deploy is both, with no server to write

[Documentation](../README.md) · [Project README](../../README.md)

Suppose your team runs a helpdesk agent that answers questions from the company handbook. People ask it in the chat. Now the people who work in Claude Code want to ask it there, and the intranet's search page should ask it too. Written by hand, that's two more servers: an MCP server that wraps the agent's functions as tools, and an HTTP API with a document that says what it takes. Each carries its own copy of the functions' arguments, and each is one more thing to host, to protect and to change when the agent changes.

The first pair is an afternoon's work. After it, every new agent needs both again, and a change to one function's arguments has to be made in three places.

In Cernanto, a new programming language, a source is plain English, and a deploy compiles it into a TypeScript agent and runs it on the plane, Cernanto's runtime on your laptop or on your servers. Every agent has a contract, the typed functions it exports, which the compile writes. From that contract the plane makes every deployed agent an MCP server and an HTTP API with an OpenAPI document, at one address, with no line about either in the agent's source. This is the helpdesk of the examples, all of its source but its tests and its license ([`helpdesk.cern.md`](../../agents/examples/workflows/helpdesk.cern.md)). Nothing in it mentions MCP or HTTP:

```md
# Helpdesk

Uses:

- file:helpdesk/docs/
- cernanto/decision
- cernanto/llm

Given a question, choose the handbook pages that answer it
and, among them, the one page the answer comes from; write
the answer from those pages and name that page. When the
handbook does not answer it, say so instead of guessing.
```

On 19 December 2026 we asked it from a terminal, on our development plane, as an application would:

```text
$ curl -s -X POST http://127.0.0.1:7434/api/default/examples/workflows/helpdesk/ask \
    -H 'content-type: application/json' \
    -d '{"question":"Who approves expenses over 5000 euros?"}'
{"answered":true,"answer":"Dana Swope approves expenses over 5,000 euros. Anything above five thousand euros needs her approval before the purchase, not after.","page":"expenses.md"}
```

## What every deployed agent gets

- **An MCP server.** Each function is a tool, with the description and the argument types the compile wrote from your English. Claude Code and Codex connect by the address alone. See [An MCP server for a coding assistant](#an-mcp-server-for-a-coding-assistant).
- **An HTTP API with its OpenAPI document.** `POST` a function's arguments as JSON and get its answer. A `GET` of the address answers the agent's OpenAPI document, ready for a client generator. An agent that names a document of your own is served by that one. See [Calling a function](#calling-a-function) and [The document](#the-document).
- **Code behind every tool.** A coding assistant's model picks the tool. Behind the tool no second model decides what happens: it's the compiled function, tested before it shipped, and its arguments are checked against its types before anything runs.
- **One agent, a folder or a namespace.** An address that ends in a slash is every agent below it, so each client sees only what you give it. See [One address, three uses](#one-address-three-uses).
- **A call that can take a day.** A tool answers within twenty seconds, or says the call is still running and gives its id. One more tool waits for the answer, however long a person takes. See [A call that waits for a person](#a-call-that-waits-for-a-person).
- **One rule for who may ask.** A request made on the plane's own machine needs no token. From anywhere else it carries one of the plane's tokens, and a token gives full access to the plane. See [Who may ask](#who-may-ask) and [Where it stops](#where-it-stops).

To try it on your own machine first, go to [Try it](#try-it).

## One address, three uses

An agent's address is its namespace and its id. The helpdesk's id is `examples/workflows/helpdesk`, the path of its source in the workspace, and a command acts in the namespace `default` unless you name another, so its address is `default/examples/workflows/helpdesk`. What stands before the address says what you want of the agent:

| Address                                       | What it is                     |
| --------------------------------------------- | ------------------------------ |
| `POST /api/<namespace>/<agent id>/<function>` | a call of one of its functions |
| `GET /api/<namespace>/<agent id>`             | its OpenAPI document           |
| `/mcp/<namespace>/<agent id>`                 | the agent as an MCP server     |

A slash at the end means everything below. `/mcp/default/examples/workflows/` is an MCP server over every agent under that folder, and `GET /api/default/examples/workflows/` answers one document for them. `/mcp/default/` and `/api/default/` are the whole namespace, and `/mcp` and `/api` alone are short for those two. A platform agent's address leaves out the `cernanto/` its id begins with, since its namespace says it already: the plane's own API, the agent `cernanto/api`, answers at `/api/cernanto/api`.

You don't have to put an address together by hand. `cernanto contract <agent>` prints an agent's two addresses on its `api` and `mcp` lines, and a deploy ends with the same lines. In the web UI, the **Agent info** panel shows them under **Address**, each with a copy button, and the Map's **Namespace** panel shows the two of the whole namespace.

Choose **Connect to…** in either panel for [setup steps for your MCP client](CONNECT-MCP.md). In a terminal, `cernanto mcp examples/workflows/helpdesk` shows the client choices and `cernanto mcp examples/workflows/helpdesk --client codex` prints the command for Codex on a local plane.

All of it is on the plane's one port, 7434 unless a setting names another, on every server of the plane. The agent that holds the port is the router ([`router.cern.md`](../../cernanto/router.cern.md)). It lets a request in, finds the agent the address names and either passes the request on or makes the call.

## Calling a function

A function's arguments are one JSON object keyed by its parameters' names, and an empty body is the empty object. They're checked against the function's types before anything is called, so a wrong argument never reaches your code. The helpdesk's `ask` takes a `question`, and a request that sends another name is refused 400, with the kind `contract-violation`, in words that name what doesn't fit and end with the function's parameters.

The answer is the function's value as JSON, with a 200, and the call's id in the header `x-cernanto-call`. A failure is `{"error": {"kind", "message"}}` in the status of its kind: 400 for a refusal the code made, 422 for a judgment that couldn't be made, 503 for something that may work if asked again. The request waits as long as the call runs. If the client goes away, the call goes on, and `cernanto trace <the call's id>` shows it.

The call is an ordinary call of the agent, journaled and traced like one the cli makes. If the agent is deployed again in that moment, the arguments are checked again, against the new contract, before the call is made.

What's offered depends on the agent's [type](AGENT-TYPES.md):

- A task, a service and a job: every function of their contract.
- A module: its functions too. With `?in=<an agent's id>` a function runs inside an agent that links the module, and with none the module runs by itself.
- A worker: one function, `run`, which starts its program again from the top.
- An interface offers nothing by itself. Its implementors do.

Two kinds of function are left out: one whose contract carries a secret, and one that answers a stream.

## The document

A `GET` of an agent's address answers an OpenAPI 3.1 document, made from the contract at the moment you ask: one `POST` operation for each function, with its description and the types of its arguments and its answer as JSON Schema. Its server is the address you asked at, so a tool that makes a client from a document needs nothing more. This is the helpdesk's, cut to its request:

```json
{
  "servers": [{ "url": "http://127.0.0.1:7434/api/default/examples/workflows/helpdesk" }],
  "paths": {
    "/ask": {
      "post": {
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "question": {
                    "type": "string",
                    "description": "The question to answer from the company handbook."
                  }
                },
                "required": ["question"],
                "additionalProperties": false
              }
            }
          }
        }
      }
    }
  }
}
```

The description is the comment the compile wrote on the parameter, from your source's words. A folder's document holds its agents' operations together, each path beginning with the agent's own. An operation is named as its tool is, `ask` in the helpdesk's own document and `helpdesk_ask` in its folder's, so a client made from the document by a generator has one function for each of your agent's functions, under that name and with the contract's types and comments.

An agent that names a document of its own, on an `Implements: openapi:` line, is served by that document in place of one made from its contract: its paths, its methods, its statuses and its answers, at the same address. [Serving an API](SERVING-AN-API.md) follows one from its source to a request.

## An MCP server for a coding assistant

MCP is how a coding assistant or a chat client takes tools from a server. The address of an agent, a folder or a namespace under `/mcp` is such a server, by the transport MCP calls Streamable HTTP. For Claude Code, on the plane's own machine:

```sh
claude mcp add --transport http helpdesk http://127.0.0.1:7434/mcp/default/examples/workflows/helpdesk
```

Then ask for the helpdesk by its name. This is one run, recorded on 19 December 2026 with Claude Code 2.1.353 on its smallest model: the request, the tool it called with its arguments, what the tool answered, and what Claude Code said.

```text
> Ask the helpdesk who approves expenses over 5000 euros.

tool    ask {"question":"Who approves expenses over 5000 euros?"}
answer  {"answered":true,"answer":"Dana Swope approves expenses over 5,000 euros, and the approval must come before the purchase, not after (expenses.md).","page":"expenses.md"}

Dana Swope approves expenses over 5,000 euros, and the approval must be obtained before the purchase, not after. The source is the handbook page `expenses.md`.
```

Name the agent in the request. Asked only "Who approves expenses over 5000 euros?", the same small model searched its own folder and never called the tool. A larger model called it without being told.

Each function is a tool. Its name is the agent's path below what the address chose, then the function, joined by `_`: `ask` at the helpdesk's own address, `helpdesk_ask` at the folder's. Its description is the function's own, with what it returns and what it refuses, and its input schema is the one the API's document carries. A tool whose function answers an object declares that as its output, so a client that reads structured results gets them typed.

Codex takes the same address as a server's `url` in its `config.toml`:

```toml
[mcp_servers.helpdesk]
url = "http://127.0.0.1:7434/mcp/default/examples/workflows/helpdesk"
```

On 18 December 2026 we gave Claude Code 2.1.352 and Codex 0.178.0 the folder of the basics on our development plane, `/mcp/default/examples/basics/`, and asked each for the next number of the counter. Both called the tool `counter_next` and said the number it answered.

Choose the narrowest address that holds what the client needs. Claude Code searches its tools, so a whole namespace is fine there: the 139 tools of the examples listed in 384 ms the first time and in 86 ms after. A client that loads every tool into the model's context at once picks worse past thirty to fifty of them, and a folder's address keeps it under that.

## A call that waits for a person

A model can't know which call will be long, so every call is treated the same. A tool answers within twenty seconds, or it answers that the call is still running and gives its id. One more tool on every server, `wait_for_call`, takes that id and waits for the answer, twenty seconds at a time, saying meanwhile what the call is doing: the last steps of its trace. The call itself runs for as long as it needs, a day if it waits for a person that long. An answer tells the model to call a tool again only where nothing was called at all, so a model that follows the answers never starts a long call twice.

The approval of the basics shows it: its `requestApproval` waits for a person. On 19 December 2026 we gave it to Claude Code 2.1.353, on its smallest model, and approved the request from another terminal fifty seconds later. This is the run: each tool Claude Code called, what the tool answered, and the first line of what Claude Code said.

```text
> Request an approval named deploy-42 with a time limit of 5 minutes, and tell me how it was decided.

tool    requestApproval {"name":"deploy-42","timeLimitMinutes":5}
answer  This is a long call and it is still running; nothing failed. Its id is default/examples/basics/approval::k-mxu4agu1-53b58bf8. Call the tool wait_for_call with this id to wait for it and get its answer. Do not call requestApproval again for this: that would start a second call. To stop it, a person can run: cernanto cancel default/examples/basics/approval::k-mxu4agu1-53b58bf8

tool    wait_for_call {"id":"default/examples/basics/approval::k-mxu4agu1-53b58bf8"}
answer  The call is still running, 41 seconds so far. Call wait_for_call again with the same id.

tool    wait_for_call {"id":"default/examples/basics/approval::k-mxu4agu1-53b58bf8"}
answer  "approved"

The approval `deploy-42` was **approved**, well inside its 5-minute limit.
```

Claude Code called `requestApproval` once. The person's approval was itself a request to the agent's address, from a terminal as an application would send it:

```sh
curl -s -X POST http://127.0.0.1:7434/api/default/examples/basics/approval/approve \
  -H 'content-type: application/json' -d '{"name":"deploy-42"}'
```

## Who may ask

The same rule holds at every address, the plane's API, an agent's own and an MCP server alike. A request made on the plane's own machine needs no token, which is how a laptop's plane works out of the box. Every other request carries one of the plane's tokens as a bearer:

```sh
cernanto token create intranet-search
curl -s -X POST https://plane.example.com/api/default/examples/workflows/helpdesk/ask \
    -H 'authorization: Bearer <the token>' -H 'content-type: application/json' \
    -d '{"question":"How do I book leave?"}'
```

An MCP client sends the same header. [The client guide](CONNECT-MCP.md#connect-to-a-remote-plane) shows how to supply it without putting a token in a command. Claude's web connector runs in Anthropic's cloud even in the desktop app. Claude Desktop can also run a local bridge, and its local Code tab can use Claude Code's settings.

A token gives full access to the plane, every agent of every namespace and the plane's own API, so give one only to a tool you trust, and revoke it by its name when the tool goes (`cernanto token revoke intranet-search`). The token ends at the router: no agent ever sees one. TLS is the front's you put before the plane ([Reaching the plane from outside](../RUNNING-A-PLANE.md#reaching-the-plane-from-outside)).

## Where it stops

- **A token is all or nothing.** There's no token limited to one agent or one namespace, no login of an agent's own, and no agent open to everyone. An API others already use with a login of theirs can't be put behind this as it is.
- **A long call's answer is kept by its trace.** `wait_for_call` reads the answer from the call's trace, so it can't give one for an agent whose traces are off, and a long call's answer past the size a trace record keeps is not handed over later: the tool says the call ended and that its answer was not kept, and never passes a cut answer as a whole one. A call that answers within the twenty seconds is not bound by either.
- **A request is one answer.** A function that answers a stream is not offered, and an MCP answer is one message. There are no MCP sessions, no progress notifications and no list-changed notifications: a client sees a new agent the next time it asks for the list.
- **A deeper agent takes the address below it.** An address belongs to the longest id that fits it, so an agent `shop/orders` deployed beside an agent `shop` takes the requests under `/api/<namespace>/shop/orders/`.
- **A page of another site is refused at an MCP server**, and an agent's answers go back sandboxed, so a page an agent serves can't act in the web UI's place.

## Try it

With the [Quickstart](../../README.md#quickstart)'s plane running and the examples deployed, ask for the document of an agent that needs no model and no account, then call it:

```sh
curl -s http://127.0.0.1:7434/api/default/examples/basics/counter
curl -s -X POST http://127.0.0.1:7434/api/default/examples/basics/counter/next
```

Then give your coding assistant the basics as tools, and ask it for the counter's next number:

```sh
claude mcp add --transport http basics http://127.0.0.1:7434/mcp/default/examples/basics/
```

## Where to go next

- [Serving an API](SERVING-AN-API.md): an agent that implements an OpenAPI document of its own, at the same address.
- [OpenAPI and MCP as typed functions](OPENAPI-AND-MCP.md): the other direction, an agent that calls a document or an MCP server.
- [Contracts](../inside/CONTRACTS.md): the contract the tools and the document are made from, and what a call prepared against one is held to.
- [From your laptop to your servers](../run/FROM-LAPTOP-TO-SERVERS.md): the tokens, and the front before the plane.
- [Watching and debugging](../run/WATCHING-AND-DEBUGGING.md): the trace of a call made from outside.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
