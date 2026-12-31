# 11 · Follow a ticket

Ada walks into the bakery. Greet her by name and hand her the next ticket from the original counter.

## 1. Greet Ada twice

Welcome can ask either greeter to say hello. Read **Usher** and look under **Uses**. Which agent supplies the number?

```
$ cernanto deploy examples/basics/usher examples/basics/welcome
$ cernanto source examples/basics/usher
```

Only the `greeterId` changes. Compare the final greetings.

```
$ cernanto call examples/basics/welcome welcome name=Ada greeterId=examples/basics/formal
$ cernanto call examples/basics/welcome welcome name=Ada greeterId=examples/basics/usher
```

**Formal** says hello. **Usher** adds a ticket. Remember Ada’s number.

## 2. Take your own ticket

Run the Map. Follow **welcome** to **greeting**. The interface offers one function, `greet`, and two agents implement it. Select **usher**, then choose **Expand** to find the connection to **counter**.

```
$ cernanto map examples/basics/greeting
```

Replace the name in the call below with yours. Which path will the call take?

```
$ cernanto call examples/basics/usher greet name=Sam
$ cernanto trace examples/basics/counter
```

The Map shows the possible connections. The trace is the record of the call. Find **Usher** as the caller and check that the number matches yours.

What comes next if you ask Counter directly?

```
$ cernanto call examples/basics/counter next
```

> With no other callers, your ticket and this direct call each advanced the count by one.

# 3. Call the counter from an app

The same `next` you just ran is an HTTP endpoint and an MCP tool. You don’t have to write a server.

```
$ cernanto contract examples/basics/counter
```

Open [Counter in Agents](#/agents/examples/basics/counter?tab=trace) in a new tab. Under **Agent info → Address**, find the OpenAPI document at `/api/` and the tool server at `/mcp/`. Choose **Connect to…** for client instructions.

**Optional terminal exercise.** Keep these examples on your local machine. Compare your namespace and port with the addresses below. If either differs, update the addresses before you paste the commands.

```text
API=http://127.0.0.1:7434/api/default/examples/basics/counter
MCP=http://127.0.0.1:7434/mcp/default/examples/basics/counter
curl -sS "$API"
```

Find `/next` in the document. Reading it didn’t issue a ticket. This is the request a web app would make to get one. Run it once.

```text
curl -sS -X POST "$API/next" -H 'Content-Type: application/json' -d '{}'
```

## Call the MCP tool

In the same terminal, send one tool request. Read it from the inside out. The tool’s name is `next` and it takes no arguments (`{}`). The rest is the message an MCP client sends for you.

```text
curl -sS "$MCP" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"next","arguments":{}}}'
```

Look for `text` inside `result.content`. That’s your ticket. The `id` labels the request.

## Did they share one count?

[Find your latest calls](#/agents/examples/basics/counter?tab=calls). HTTP should give you the number after your last ticket. MCP should give you the next one. For example, if your last ticket was 4, expect 5 and 6.

> **Try your assistant.** After [connecting a client](https://cernanto.com/docs/mcp-and-api), start a new session and ask “Use the counter’s next tool once. What number did you get?” Check **Calls**.

---

What if a call needs an answer from a person who’s away?

**[Continue to 12 · Wait for a person](sandbox.md)**
