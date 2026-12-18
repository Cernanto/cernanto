# Order status: a handler answers words, never a channel

"Where is my order?" arrives by mail and in chat. This agent answers the words to send back, and sends nothing itself. The mail router and the chat router both use it, so one handler serves both. It runs on the sandbox's shop, so it needs no account. It asks a model, so it needs a coding assistant connected in [Settings](#/settings/assistant).

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

Installing it brings the sandbox's shop with its orders.

```
$ cernanto deploy examples/workflows/order-status
```

## 2. Read its source

One sentence keeps it reusable: "Send nothing: whoever asked you sends the words, by mail or in chat."

```
$ cernanto source examples/workflows/order-status
```

## 3. Ask as three customers

Lena names her order, and is known by her email address: the answer is that order's status. Erik names none, and is known by his chat handle, so he gets his latest order. The third is a stranger to the shop, and the answer says so, with `"foundOrder":false`.

```
$ cernanto call examples/workflows/order-status orderStatus email=lena.fischer@example.com message="Where is my order A-1003?"
$ cernanto call examples/workflows/order-status orderStatus chatHandle=erik message="any news on my order?"
$ cernanto call examples/workflows/order-status orderStatus email=nobody@example.net message="where is my order?"
```

Compare `foundOrder` on Lena’s reply and the stranger’s. If you were writing a router, which field would you check before sending the reply? Open [the contract](#/agents/examples/workflows/order-status?tab=contract) and find the boolean that lets either router make that choice without interpreting the wording. [How a caller uses a contract](https://cernanto.com/docs/contracts#the-contract-derived-from-the-code)

## What this shows

- **A handler knows no channel.** It takes who asks and what they wrote, and answers words. The same function sits behind mail and chat.
- **The model reads the message.** Whether it names an order, and which one. The status and the dates come from the shop and are never judged.
- **It answers a second value for its caller.** `foundOrder` tells a router whether the question was settled or needs a person.

## Where to go next

- [Chat router](chat-router.md) and [Mail router](mail-router.md) are the two that call this handler.
- [The handler's own screen](#/agents/examples/workflows/order-status?tab=trace) shows each question with the shop's answer and the judgments.
- [Examples](index.md) is the list of every example, with what each one shows.
