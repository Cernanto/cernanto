# Welcome

Cernanto runs agents that are written in plain English. Try one in five short steps, then explore individual examples or a whole company workflow.

Press `Shift Enter` to run each command and move down the page. The first five steps need no model or key.

## 1. Install an example

The counter is the smallest example: it hands out queue numbers, the next one at each call. This fetches it from Cernanto's public registry, ready to run. The line under the cell will say `installed from the registry`, or `runs already` if you had it.

```
$ cernanto deploy examples/basics/counter
```

## 2. Read its source

This is the counter's source. Three sentences of English are the whole agent: nobody wrote code for it.

```
$ cernanto source examples/basics/counter
```

## 3. Call it

The counter has one function, `next`. A fresh counter answers `1`. Select the cell and press `Shift Enter` again. Each call advances the same count, even if you leave this page and come back.

```
$ cernanto call examples/basics/counter next
```

## 4. See its compiled code

This is the code that runs when you call it: about twenty lines of TypeScript. A coding assistant wrote it from the three sentences, and Cernanto checked it before keeping it.

```
$ cernanto compiled examples/basics/counter
```

## 5. See its tests

The tests were written from the same three sentences. One calls the counter three times in a row, and the other calls it five times at once. They ran against the running agent before it was published.

```
$ cernanto tests examples/basics/counter
```

Can the counter remember your number after its process dies? [See what happens when an agent crashes](counter.md#crash-the-counter). You can also [deliver an invoice to a waiting mailbox](sandbox.md). Both exercises work without a model.

### Change one sentence

For an optional first edit, connect a [coding assistant](#/settings/assistant). Open [the counter’s source](#/agents/examples/basics/counter?tab=source) and choose **Duplicate** from the agent’s menu. In the new draft, change `1, then 2, then 3` to `100, then 101, then 102`.

Press **Deploy** in the editor. The assistant compiles the copy and writes its tests. Once it is ready, call it from **Trace**. Does the copy start at `100`? Return here and run step 3 again. The original still has its own count. [How a source becomes a package](https://cernanto.com/docs/how-it-works#from-source-to-package)

## 6. Get the other examples

The optional Examples collection has a notebook for each lesson, from a call that waits for a person to a desk that approves invoices. The clone deploys the agents and starts their workers.

When the public `examples` branch is available, run this cell yourself. It creates the `examples` namespace if needed. Choose a fresh name if that namespace already holds your work.

```
$ cernanto git clone https://github.com/Cernanto/cernanto --branch examples --follow -n examples
```

Press **Open the namespace examples** under the cell. The **Examples** index lists the lessons by what they need. With `--follow` the namespace never writes to the repository. You choose when to pull updates or enable [automatic sync](https://cernanto.com/docs/git#production-that-follows-a-branch).

## 7. Try the solutions

Mira returned her shoes. The reader picks the jacket. Can you stop the wrong refund, then recover the right one when the payment receipt goes missing?

Or compare two rules on 1,000 advertising campaigns. Both raise 200 budgets. Which campaigns change places? Open **11 · Advertising campaigns** and try your own limit.

This optional cell brings the solutions, their notebooks and simulated systems into a separate namespace. Use a new name if you already have a namespace called `solutions`. The demos need no company logins or model key.

The cell needs the public `solutions` branch. Until it is available, use the local setup in `agents/solutions/README.md` from a checkout.

```
$ cernanto git clone https://github.com/Cernanto/cernanto --branch solutions --follow -n solutions
```

Choose `solutions` at the top of the window. Open **Notebooks → Solutions** and start with **The refund that went through in silence**. You play the buyer. The simulated payment provider keeps the receipts you can check.

## Where to go next

- [The Agents screen](#/agents) lists the agents in this namespace.
- [The Map](#/map?agent=examples/basics/counter) draws every agent as a block and every use of one by another as a line.

## Write your own agent

For your own agent you write the sentences, and Cernanto writes the code and the tests and runs them. A coding assistant does that work, such as Claude Code, so connect one first in [Settings](#/settings/assistant). Then press the plus on the Agents screen and choose **New agent**.
