# Greeting: one job, several agents that do it

An interface says what a job answers and holds no code. Other agents implement it, and whoever needs the job uses the interface without naming who does it. Here the job is greeting a visitor. This notebook needs nothing else: no model and no account.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install the greeters

`welcome` is the top of the chain, so installing it brings the others: the interface `greeting`, its two implementors `formal` and `usher`, and the counter that `usher` uses. The cell lists each one it installed.

```
$ cernanto deploy examples/basics/welcome
```

## 2. Read the interface

Read the sentence, then look for the function `greet` in the contract. What does every greeter have to return?

```
$ cernanto source examples/basics/greeting
$ cernanto contract examples/basics/greeting
```

## 3. Read the two that implement it

Each says so on its `Implements:` line. `formal` is a module, a line of code linked into whoever uses it. `usher` is an agent of its own, because it calls two others: `formal` for the words and the counter for a queue number.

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

## 5. Choose the greeter when you call

`welcome` uses the interface and names no implementor. The greeter's id arrives as an argument, and the same call greets two ways.

```
$ cernanto call examples/basics/welcome welcome name=Ada greeterId=examples/basics/formal
"Good day, Ada."
$ cernanto call examples/basics/welcome welcome name=Ada greeterId=examples/basics/usher
```

Only `greeterId` changed. Which greeting used another queue number? Open [the Map](#/map?agent=examples/basics/welcome) and follow Welcome’s line to Greeting, then the two lines to its providers. [How the caller selects a provider](https://cernanto.com/docs/interfaces#how-a-bind-finds-its-implementor)

## What this shows

- **An interface is a contract that nothing runs.** Whoever uses it is checked against it, and so is whoever implements it.
- **The implementor is chosen late.** Here an argument chooses it. More often a setting of the plane does, so a workflow moves from a sandbox mailbox to real mail without a change of its source.
- **A module runs in its caller.** Here both Usher and Welcome can use Formal.

## Where to go next

- [The usher's own screen](#/agents/examples/basics/usher?tab=trace) shows its call to the counter inside each greeting.
- [Counter](counter.md) shows how the queue survives a crash.
- [Examples](index.md) is the list of every example, with what each one shows.
