# Greeting · Does Ada need a ticket?

Greet Ada at the door, then switch greeters. Which one gives her a queue number? Follow that number back to the agent that issued it.

No model or account is needed. Press **Shift+Enter** to step through.

## 1. Start the greeters

Formal supplies the words. Usher adds a ticket. The small program named `welcome` lets you choose either through the same `greeting` interface.

```
$ cernanto deploy examples/basics/usher examples/basics/welcome
```

## 2. What must both greeters return?

Read the sentence, then look for the function `greet` in the contract. What does every greeter have to return?

```
$ cernanto source examples/basics/greeting
$ cernanto contract examples/basics/greeting
```

---

## 3. Read the two that implement it

Each greeter declares the interface on its `Implements:` line. The `formal` module runs inside the agent that uses it. The `usher` agent calls two others, `formal` for the greeting and the counter for a queue number.

```
$ cernanto source examples/basics/formal
$ cernanto source examples/basics/usher
```

## 4. Greet through the usher

Who supplies the words, and who supplies the number? Find the two calls under Ada’s greeting, then look for `Promise.all` in the code.

```
$ cernanto call examples/basics/usher greet name=Ada
$ cernanto compiled examples/basics/usher
```

Usher asks for both at once. Formal runs inside Usher’s process. Counter runs in its own process and shares one count across callers. Both look like ordinary function calls in the code. [How the runtime makes those calls](https://cernanto.com/docs/a-call-is-a-function-call#try-it)

The usher asks for the greeting and the queue number together.

```ts
const [formal, number] = await Promise.all([greetFormally(who), next()]);
```

[See the surrounding TypeScript](#/agents/examples/basics/usher?tab=code&file=code/index.ts&line=30)

---

## 5. Choose the greeter when you call

The `welcome` agent grants the greeting interface. Change only `greeterId` to switch which provider answers.

```
$ cernanto call examples/basics/welcome welcome name=Ada greeterId=examples/basics/formal
"Good day, Ada."
$ cernanto call examples/basics/welcome welcome name=Ada greeterId=examples/basics/usher
```

Only `greeterId` changed. Which greeting used another queue number? Follow **welcome** to **greeting**, then find the two agents that implement it. Expand **usher** to find **counter**.

```
$ cernanto map examples/basics/greeting
```

> Formal runs in its caller. Counter runs in a separate process and shares its count across callers.

---

**[Start work without a caller](clock.md)** · [All examples](index.md)
