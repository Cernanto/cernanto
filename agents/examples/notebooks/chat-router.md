# Chat router: the front desk of the team's chat

People ask everything in one channel. A worker follows the channel and hands each message to the router, which sends it where it belongs: an order question is answered at once, a refund goes to the refund desk, a question about the company goes to the helpdesk, and anything else goes to a person. It runs on the sandbox, so it needs no account. It asks a model, so it needs a coding assistant connected in [Settings](#/settings/assistant).

It brings the refund desk, which listens on port 8085 of the machine the plane runs on, so one namespace of a plane runs it at a time.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

Installing the worker brings the router, its three handlers and the sandbox's shop and chat, and starts the worker on the channel `#help`.

```
$ cernanto deploy examples/workflows/chat-router/desk
```

## 2. Read the two sources

The router is the rules: where each kind of message goes. The desk is the worker that follows the channel and keeps track of each conversation.

```
$ cernanto source examples/workflows/chat-router
$ cernanto source examples/workflows/chat-router/desk
```

## 3. Ask about an order

Lena, a customer of the shop, posts in the channel. The answer comes under her message within seconds. Run the second cell to read the channel, and again if the answer is not there yet.

```
$ cernanto call examples/sandbox/chat post from=lena chat="#help" text="@acme where is my order A-1003?"
$ cernanto call examples/sandbox/chat read chat="#help"
```

## 4. Three more messages, three other roads

Lena asks for a refund, which goes to the refund desk. Noa asks about leave, which the handbook answers. Zed, whom the shop does not know, asks about an order: no handler has an answer, so it goes to a person. Give them half a minute, then read the channel and the triage channel.

```
$ cernanto call examples/sandbox/chat post from=lena chat="#help" text="@acme I'd like to return order A-1001, it is unused"
$ cernanto call examples/sandbox/chat post from=noa chat="#help" text="@acme how many days of leave do I get a year?"
$ cernanto call examples/sandbox/chat post from=zed chat="#help" text="@acme where is my order?"
$ cernanto call examples/sandbox/chat read chat="#help"
$ cernanto call examples/sandbox/chat read chat="#triage"
```

## 5. See the last routing

The trace shows one message's road: the message, the conversation so far, one judgment, the handler's answer, the post.

```
$ cernanto trace examples/workflows/chat-router
```

The last call only tells you about one message. Open [Calls](#/agents/examples/workflows/chat-router?tab=calls) and compare Lena’s order question with Zed’s. Find `foundOrder` in the order handler’s answer. Which conversation needed a person? [Follow the selected call on the Map](https://cernanto.com/docs/the-map#watch-it-run).

## What this shows

- **One judgment for a conversation.** The router judges the first message. After that the thread follows its handler: Lena's next line under her refund request goes to the refund desk with no new judgment.
- **A handler can pass.** When a handler has nothing for a message, it is judged again without that handler, and then goes to a person.
- **A teammate ends the router's part.** When a person of the team answers in a thread, the router posts nothing more there.
- **The handlers know no channel.** The same three sit behind the mail router.

## Where to go next

- [The router's own screen](#/agents/examples/workflows/chat-router?tab=calls) lists every message it routed.
- [The Map](#/map?agent=examples/workflows/chat-router) draws the desk, the router and its handlers.
- [Mail router](mail-router.md) does the same for a shared mailbox.
- [Examples](index.md) is the list of every example, with what each one shows.
