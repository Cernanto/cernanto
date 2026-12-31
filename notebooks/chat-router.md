# Chat router · Who gets the next message?

Lena and Zed both ask where their orders are. One gets an answer and the other needs a person. Find the detail that changes where their messages go.

Use a fresh sandbox with simulated chat. Installing the worker starts it. The router uses your [connected assistant](#/settings/assistant). Press **Shift+Enter** to step through.

## 1. Start Chat router

The worker listens in `#help`. It passes each new message to the router, which chooses a desk.

```
$ cernanto deploy examples/sandbox/chat examples/workflows/chat-router/desk
```

## 2. Read the two sources

The router decides where each kind of message goes. The desk is the worker that watches the channel and keeps track of each conversation.

```
$ cernanto source examples/workflows/chat-router
$ cernanto source examples/workflows/chat-router/desk
```

The router chooses who handles the thread. The worker remembers that choice when the next message arrives.

```ts
return { routedTo: 'refund-desk', follows: 'refund-desk', done: false };
```

[See the surrounding TypeScript](#/agents/examples/workflows/chat-router?tab=code&file=code/index.ts&line=135)

---

## 3. Ask about an order

Lena, a customer of the shop, posts in the channel. After you post her message, run Transcript. It waits up to a minute for her message and the reply. If the model needs longer, run Transcript again without reposting the message.

```
$ cernanto call examples/sandbox/chat post from=lena chat="#help" text="@acme where is my order A-1003?"
$ cernanto call examples/sandbox/chat transcript chat="#help" minMessages:=2
```

## 4. Try a return, a handbook question and a stranger

Lena’s refund request goes to the refund desk. The handbook answers Noa’s question about leave. The shop doesn’t recognize Zed, so a person needs to handle his order question. Open the transcripts and expand any messages marked “more”. Look for four questions and four replies in `#help` and Zed’s question in `#triage`.

```
$ cernanto call examples/sandbox/chat post from=lena chat="#help" text="@acme I'd like to return order A-1001, it is unused"
$ cernanto call examples/sandbox/chat post from=noa chat="#help" text="@acme how many days of leave do I get a year?"
$ cernanto call examples/sandbox/chat post from=zed chat="#help" text="@acme where is my order?"
$ cernanto call examples/sandbox/chat transcript chat="#help" minMessages:=8
$ cernanto call examples/sandbox/chat transcript chat="#triage" minMessages:=1
```

---

## 5. See the last routing

Follow the latest message from the routing decision to the posted reply.

```
$ cernanto trace examples/workflows/chat-router
```

The last call only tells you about one message. Open [Calls](#/agents/examples/workflows/chat-router?tab=calls) and compare Lena’s order question with Zed’s. Find `foundOrder` in the order handler’s answer. Which conversation needed a person? [Follow the selected call on the Map](https://cernanto.com/docs/the-map#watch-it-run).

> A reply on a refund thread should stay with the refund desk. Start a different thread to ask about leave. The worker tracks the conversation while the router handles one message at a time.

---

**[Route the same kinds of requests by email](mail-router.md)** · [All examples](index.md)
